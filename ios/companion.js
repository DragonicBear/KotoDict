function startCompanion({characters,words,find,map,kana,boardInputs,deckInputs,refresh,themes}) {
    const root=document.createElement('div');
    root.id='companion';
    document.getElementById('mainContent').before(root);
    const $=s=>root.querySelector(s);
    const all=s=>Array.from(root.querySelectorAll(s));
    const saved=key=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}};
    const state=Object.assign({
        board:Array(7).fill(''),tiles:Array(7).fill(''),played:[],hand:Array(4).fill(''),
        rank:'overall',weakness:'',owned:[],presets:[],squad:[],lang:'en',auto:false,haptic:true,disabled:{},blessed:[]
    },saved('kd-battle-1')||{});
    const save=()=>{
        try { localStorage.setItem('kd-battle-1',JSON.stringify(state)); }
        catch { $('#storage').hidden=false; }
    };
    const jp=state.lang==='ja';
    const t=(en,ja)=>jp?ja:en;
    const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    const option=(v,label,sel)=>'<option value="'+esc(v)+'" '+(v===sel?'selected':'')+'>'+esc(label)+'</option>';
    const options=(object,sel)=>Object.entries(object).map(([v,l])=>option(v,l,sel)).join('');
    const units=window.KotoCatalog.slice();
    const pairs=new Set(units.map(u=>u.name+'|'+u.hiragana));
    for(const c of characters) if(!pairs.has(c.name+'|'+c.hiragana))
        units.push({...c,id:'local-'+c.name+'-'+c.hiragana,gimmick_en:[],gimmick_jp:[]});
    const byId=new Map(units.map(u=>[u.id,u]));
    const letters=new Set(units.flatMap(u=>[...u.hiragana]));
    const skills=u=>u?.conditions?.join(' / ')||t('Unverified','未確認');
    const available=u=>[...u.hiragana].filter(c=>!state.disabled[u.id]?.includes(c)).join('');
    const roster=()=>state.squad.map(id=>byId.get(id)).filter(Boolean).map(u=>({...u,hiragana:available(u)}));
    const gimmicks={};
    for(const u of units) for(const [i,g] of u.gimmick_en.entries()) gimmicks[g]=jp?u.gimmick_jp[i]||g:g.replace(/_/g,' ');
    const types=Object.keys(gimmicks).sort().reduce((o,g)=>({...o,[g]:gimmicks[g]}),{});
    const go=(id,fn)=>{$('#'+id).onclick=fn};
    let current='solver',target=-1,revision=0,similar=null;
    const pages={solver:t('Solver','検索'),battle:t('Battle','バトル'),units:t('Units','図鑑'),more:t('More','設定')};
    root.innerHTML='<nav>'+Object.entries(pages).map(([id,label])=>`<button data-page="${id}">${label}</button>`).join('')+
        '</nav><p id="storage" hidden>Storage unavailable · 保存できません</p><div id="content"></div>';
    const content=$('#content');
    function page(name) {
        revision++; current=name;
        all('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.page===name));
        document.body.classList.toggle('alt-page',name!=='solver');
        content.replaceChildren();
        if(name==='battle') battle();
        if(name==='units') library();
        if(name==='more') more();
        window.scrollTo(0,0);
    }
    all('nav button').forEach(b=>b.onclick=()=>{target=-1;similar=null;page(b.dataset.page)});
    document.addEventListener('click',e=>{
        if(state.haptic&&e.target.closest('button,summary,.pos-clear'))
            window.webkit?.messageHandlers?.feedback?.postMessage('tap').catch(()=>{});
    });
    function battle(){
        const ranks={overall:t('Balanced','総合'),combo:t('Combos','コンボ'),sugo:'すごわざ',weak:t('Weakness','弱点'),longest:t('Longest word','文字数'),hit:t('Gimmick coverage','ギミック対応')};
        content.innerHTML=`<section class="panel">
        <div class="row spread"><h2>${t('Quick battle','クイックバトル')}</h2><button id="resetBoard">${t('Clear','クリア')}</button></div>
        <p class="hint">${t('Enter fixed kana. Leave 1–4 tiles empty for your hand.','固定文字を入力し、手札用に1〜4マス空けます。')}</p>
        <div class="seven" id="quickBoard">${state.board.map((v,i)=>`<input aria-label="${t('Tile','マス')} ${i+1}" placeholder="·" value="${esc(v)}" autocomplete="off" autocapitalize="none">`).join('')}</div>
        <div class="row"><button id="fromBoard">${t('Use solver board','盤面を読込')}</button><button id="scan">${t('Scan screenshot','画像を読取')}</button></div>
        <div id="scanner"></div>
        <details id="rules"><summary>${t('Quest & multiplayer','クエスト・マルチ')}</summary>
        <p class="hint">${t('Require a listed guard or breaker on empty tiles. Mark teammates’ letters to include their words.','空きマスに必要な耐性を指定。仲間の文字を選ぶとコンボに含めます。')}</p>
        ${state.board.map((v,i)=>`<div class="strip">${i+1}<select data-cell="${i}" aria-label="Gimmick ${i+1}">${options({'':t('Any unit','制限なし'),...types},state.tiles[i])}</select><label class="row"><input type="checkbox" data-play="${i}" ${state.played.includes(i)?'checked':''}>${t('Ally','仲間')}</label></div>`).join('')}
        <label>${t('Weakness theme','弱点テーマ')}<select id="weakness">${option('',t('None','なし'),state.weakness)+themes.map(v=>option(v,v,state.weakness)).join('')}</select></label>
        <p class="hint">${t('Checks listed traits only. Confirm unlocks and transformed letters in game.','掲載特性のみ判定。解放状況・変換後の文字はゲームで確認。')}</p>
        <div class="row"><input class="grow" maxlength="48" id="questName" placeholder="${t('Quest name','クエスト名')}"><button id="saveQuest">${t('Save preset','保存')}</button></div>
        <div id="quests"></div></details></section>
        <section class="panel"><div class="row spread"><h2>${t('Current hand','手札')}</h2><button id="clearHand">${t('Clear','クリア')}</button></div>
        <div class="hand">${state.hand.map((id,i)=>{const u=byId.get(id);return `<button data-slot="${i}"><small>${'ABCD'[i]}　${u?esc(available(u)):''}</small>${esc(u?.name||t('+ Pick unit','＋ 選択'))}</button>`}).join('')}</div>
        <div class="row"><select aria-label="Rank" class="grow" id="rank">${options(ranks,state.rank)}</select><button class="cta" id="solve">${t('Find moves','候補を検索')}</button></div>
        <p id="ruleSummary" class="hint"></p></section>
        <div class="moves-summary" id="moves" aria-live="polite"></div>`;
        function change() {
            revision++;save();$('#moves').replaceChildren();
            $('#solve').disabled=false;
            $('#ruleSummary').textContent=[state.weakness,...state.tiles.map((g,i)=>g?(i+1)+' · '+types[g]:''),...state.played.map(i=>t('Ally ','仲間 ')+(i+1))].filter(Boolean).join(' / ');
        }
        const cells=all('#quickBoard input');
        const update=(i,value)=>{
            const chars=[...kana(value.trim())].filter(c=>/^[ぁ-ゖー]$/.test(c));
            state.board[i]=chars[0]||'';cells[i].value=state.board[i];change();
        };
        cells.forEach((cell,i)=>{
            cell.onfocus=()=>cell.select();
            cell.oninput=e=>{if(!e.isComposing&&!/[a-zA-Z]/.test(cell.value))update(i,cell.value)};
            cell.onchange=()=>update(i,cell.value);
            cell.oncompositionend=()=>update(i,cell.value);
            cell.onpaste=e=>{
                const text=kana(e.clipboardData.getData('text').trim());
                if(/^[ぁ-ゖー.·?\s]{2,7}$/.test(text)){
                    e.preventDefault();[...text].slice(0,7-i).forEach((c,j)=>update(i+j,c));
                }
            };
        });
        go('fromBoard',()=>boardInputs.forEach((x,i)=>update(i,x.value)));
        go('resetBoard',()=>{state.tiles.fill('');state.played=[];state.board.fill('');state.weakness='';save();battle()});
        go('scan',()=>openScanner($('#scanner'),update,t));
        all('[data-cell]').forEach(s=>s.onchange=()=>{state.tiles[+s.dataset.cell]=s.value;change()});
        all('[data-play]').forEach(c=>c.onchange=()=>{state.played=all('[data-play]:checked').map(x=>+x.dataset.play);change()});
        for(const k of ['rank','weakness']) $('#'+k).onchange=e=>{state[k]=e.target.value;change()};
        function quests(){
            $('#quests').innerHTML=state.presets.map((q,i)=>`<div class="row"><button class="grow" data-preset="${i}">${esc(q.name)}</button><button data-remove="${i}">${t('Delete','削除')}</button></div>`).join('');
            all('[data-preset]').forEach(b=>b.onclick=()=>{
                const {name,...snapshot}=state.presets[b.dataset.preset];
                Object.assign(state,JSON.parse(JSON.stringify(snapshot)));save();battle();
            });
            all('[data-remove]').forEach(b=>b.onclick=()=>{state.presets.splice(+b.dataset.remove,1);save();quests()});
        }
        go('saveQuest',()=>{
            const name=$('#questName').value.trim();
            if(!name) return $('#questName').focus();
            const {board,hand,tiles,played,weakness,rank,squad}=state;
            state.presets=state.presets.filter(x=>x.name!==name);
            state.presets.push(JSON.parse(JSON.stringify({name,board,hand,tiles,played,weakness,rank,squad})));
            $('#questName').value='';save();quests();
        });
        quests();
        all('[data-slot]').forEach(b=>b.onclick=()=>{target=+b.dataset.slot;similar=null;page('units')});
        go('clearHand',()=>{state.hand.fill('');save();battle()});
        go('solve',solve);
        change();
    }
    async function solve(){
        const out=$('#moves');
        const hand=state.hand.map(id=>{
            const u=byId.get(id);
            return u&&{...u,hiragana:available(u),
                conditions:u.conditions?.map(c=>state.blessed.includes(id)?c.replace(/※祝福で解放[（(]pt[:：]\d+[)）]$/,''):c)};
        });
        const count=state.board.filter(x=>!x).length;
        const hint=msg=>{out.innerHTML='<p class="panel">'+esc(msg)+'</p>'};
        if(count<1||count>4) return hint(t('Leave one to four blank tiles.','空きマスは1〜4個です。'));
        if(state.played.some(i=>!state.board[i])) return hint(t('Enter the letters placed by your teammates.','仲間の文字を入力してください。'));
        if(state.tiles.some((g,i)=>g&&state.board[i])) return hint(t('Apply gimmicks only to empty tiles.','ギミックは空きマスに設定してください。'));
        if(hand.filter(Boolean).length<count) return hint(t('Choose one hand unit for each empty tile.','空きマスの数だけ手札を選択してください。'));
        const run=++revision;
        $('#solve').disabled=true;
        hint(t('Checking placements…','計算中…'));
        const moves=await BattleEngine.solve({...state,hand,find,map,cancel:()=>revision!==run});
        if(revision!==run) return;
        $('#solve').disabled=false;
        if(out.getBoundingClientRect().top>window.innerHeight*.58)out.scrollIntoView({block:'start'});
        const suggestions=BattleEngine.missing(state.board,letters,find);
        const guide=`<details class="panel" ${moves.length?'':'open'}><summary>${t('Useful letters by tile','マス別おすすめ文字')}</summary>
            <p class="hint">${t('One-tile word extensions, ignoring hand and guards.','手札やギミックを考慮せず、1文字で作れることば。')}</p>
            ${suggestions.map(x=>`<p>${x.pos+1} · <b>${esc(x.char)}</b>　${esc(x.words.map(w=>w.word).join(' / '))}</p>`).join('')||t('Try adding another fixed tile.','固定文字を追加してください。')}</details>`;
        if(!moves.length) {
            hint(t('No matching move. Check the hand and tile requirements.','候補なし。手札とギミックを確認してください。'));
            out.insertAdjacentHTML('beforeend',guide);return;
        }
        out.innerHTML=`<p class="hint">${t('Tap a word to see its tiles. Counts use dictionary matches, before in-game bonuses. ? means check manually.','ことばをタップして位置を確認。辞書上のコンボ数でボーナスは含みません。? は要確認。')}</p>
        <div class="cards">${moves.map(({text,holes,slots,score,words,skills:triggers},n)=>`<article class="panel">
        <div class="row spread"><strong>#${n+1}　${score.combo} ${t('combo','コンボ')}</strong><b class="tags">すごわざ × ${score.sugo}</b></div>
        <div class="seven">${[...text].map((c,i)=>{
            const j=holes.indexOf(i);
            return `<span class="${j>=0?'mine':''}">${esc(c)}<small>${j>=0?'ABCD'[slots[j]]:state.played.includes(i)?'＋':'·'}</small></span>`;
        }).join('')}</div>
        ${holes.map((p,j)=>`<p><b>${'ABCD'[slots[j]]}</b>　${esc(hand[slots[j]].name)} · ${esc(text[p])}<small>${esc(triggers[j]?'✓ '+triggers[j]:triggers[j]===null?'? '+skills(hand[slots[j]]):t('No Sugowaza','発動なし'))}</small></p>`).join('')}
        <small>${t('Longest','最長')} ${score.longest}　${t('Weakness','弱点')} ${score.weak}　${t('Guard hits','対応マス')} ${score.hit}</small>
        <div class="row">${words.map(w=>`<button data-range="${w.start},${w.end}" aria-pressed="false">${state.weakness&&map.get(w.word)?.includes(state.weakness)?'★ ':''}${esc(w.word)}</button>`).join('')}</div>
        <small class="word-info"></small></article>`).join('')}</div>${guide}`;
        all('[data-range]').forEach(b=>b.onclick=()=>{
            const article=b.closest('article'),[l,r]=b.dataset.range.split(',').map(Number);
            article.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b));
            article.querySelectorAll('.seven span').forEach((x,i)=>x.classList.toggle('lit',i>=l&&i<=r));
            article.querySelector('.word-info').textContent=(map.get(b.textContent.replace('★ ',''))||[]).join(' · ');
        });
    }

    function library(){
        const choosing=target>=0;
        const title=choosing?t('Pick for ','選択 ')+ 'ABCD'[target]:t('Encyclopedia','キャラ図鑑');
        const selected=byId.get(state.hand[target]);
        const choices=state.squad.length&&choosing?'squad':'all';
        content.innerHTML=`<section class="panel">
        <div class="row spread"><h2>${title}</h2>${choosing?`<button id="back">${t('Back','戻る')}</button>`:`<small>${units.length} ${t('units','体')}</small>`}</div>
        ${selected?`<div class="row spread">${esc(selected.name)}<button id="drop">${t('Remove','外す')}</button></div>`:''}
        <input type="search" id="unitQuery" aria-label="Unit search" placeholder="${t('Name, romaji, kana or skill','名前・読み・文字・すごわざ')}">
        <div class="row"><select id="scope" class="grow" aria-label="Collection">${options({all:t('All units','すべて'),owned:t('Owned','所持'),squad:t('Battle deck','デッキ')},choices)}</select>
        <select id="trait" class="grow" aria-label="Ability">${options({'':t('Any ability','全特性'),...types})}</select></div>
        <div class="row"><select id="element" class="grow" aria-label="Element">${option('',t('Element','属性'))+[...new Set(units.map(u=>u.attribute).filter(Boolean))].sort().map(v=>option(v,v)).join('')}</select>
        <select id="race" class="grow" aria-label="Species">${option('',t('Race','種族'))+[...new Set(units.map(u=>u.race).filter(Boolean))].sort().map(v=>option(v,v)).join('')}</select></div>
        <details id="analysis"><summary id="deckSummary"></summary><div id="report"></div></details>
        <div id="alike"></div><small id="matchCount"></small></section>
        <div id="catalog" class="cards"></div><button class="wide" id="next">${t('Show more','もっと見る')}</button>
        <p class="hint">Kotodaman DB · ${t('Images load online. Verify unlocks in game.','画像はオンライン時のみ。解放状況はゲームでご確認ください。')}</p>`;
        if(choosing) go('back',()=>page('battle'));
        if(selected) go('drop',()=>{state.hand[target]='';save();page('battle')});
        function report(){
            const team=roster();
            $('#deckSummary').textContent=t('Battle deck','デッキ')+' · '+team.length+'/12';
            const {letters:ls,traits}=BattleEngine.coverage(team.map(u=>({...u,
                hiragana:[...u.hiragana].filter(c=>BattleEngine.allowed(u,c,'')).join('')})));
            const repeats=[...ls].filter(c=>team.filter(u=>u.hiragana.includes(c)).length>1);
            const puzzles=BattleEngine.missing(state.board,letters,find);
            const score=puzzles.length?Math.round(100*puzzles.filter(p=>ls.has(p.char)).length/puzzles.length):null;
            const gaps=[...new Set(puzzles.map(p=>p.char).filter(c=>!ls.has(c)))];
            $('#report').innerHTML=`<p class="report">${ls.size} ${t('distinct kana','文字')} · ${traits.size} ${t('abilities','特性')}</p>
            <p>${t('Abilities','特性')} · ${esc([...traits].map(x=>types[x]).join(' / ')||'—')}</p>
            <p>${t('Repeated' ,'重複')} · ${esc(repeats.join(' ')||'—')}</p>
            <p>${t('Coverage of top single-tile options on this board','現在の盤面・1マス候補のカバー率')} · ${score===null?'—':score+'%'}</p>
            <p>${t('Missing','不足')} · ${esc(gaps.join(' ')||'—')}</p>
            <p class="hint">${t('Use the deck filter to pick your hand. Sending kana replaces the solver deck.','デッキで絞り込み手札を選択。転送すると検索用デッキを上書きします。')}</p>
            <button id="exportDeck" ${team.length?'':'disabled'}>${t('Send kana to solver','検索に転送')}</button>`;
            go('exportDeck',()=>{
                deckInputs.forEach((el,i)=>{
                    el.value=team[i]?[...team[i].hiragana].filter(c=>BattleEngine.allowed(team[i],c,'')).join(''):'';
                    el.classList.toggle('filled',!!el.value);
                });
                refresh();$('#exportDeck').textContent=t('Sent','転送済み');
            });
        }
        let limit=16;
        function render(){
            const q=$('#unitQuery').value.trim(),reading=kana(q);
            const scope=$('#scope').value,trait=$('#trait').value;
            const el=$('#element').value,race=$('#race').value;
            const matches=units.filter(u=>{
                if(scope==='owned'&&!state.owned.includes(u.id)||scope==='squad'&&!state.squad.includes(u.id))return false;
                if(!BattleEngine.guards(u,trait)||el&&u.attribute!==el||race&&u.race!==race||similar===u)return false;
                return !q||u.name.includes(q)||kana(u.name).includes(reading)||u.name_ruby?.includes(reading)||u.hiragana.includes(reading)||u.skill?.includes(q)||u.conditions?.some(s=>s.includes(q));
            });
            $('#alike').replaceChildren();
            if(similar){
                const score=u=>[...available(similar)].filter(c=>available(u).includes(c)).length*3+similar.gimmick_en.filter(g=>BattleEngine.guards(u,g)).length*2;
                matches.sort((a,b)=>score(b)-score(a));
                $('#alike').innerHTML=`<button id="unsort">${t('Similar to','類似')} ${esc(similar.name)} ×</button>`;
                go('unsort',()=>{similar=null;render()});
            } else if(q) matches.sort((a,b)=>Number(b.name===q||b.name_ruby===reading)-Number(a.name===q||a.name_ruby===reading));
            $('#matchCount').textContent=matches.length+' '+t('matches','件')+' · '+state.owned.length+' '+t('owned','所持');
            $('#next').hidden=matches.length<=limit;
            const cards=$('#catalog');
            cards.replaceChildren();
            for(const u of matches.slice(0,limit)){
                const card=document.createElement('article');
                card.className='unit-card';
                const owned=state.owned.includes(u.id),member=state.squad.includes(u.id);
                const portrait=/^https:\/\/www\.kotodaman-db\.com\/wp-content\/uploads\//.test(u.thumb_url);
                const tooMany=!member&&state.squad.length>=12;
                card.innerHTML=`<details><summary>
                <span class="portrait letter-avatar" aria-hidden="true">${esc(u.hiragana[0])}</span>
                ${portrait&&navigator.onLine?`<img class="portrait" alt="" referrerpolicy="no-referrer" src="${esc(u.thumb_url)}">`:''}
                <div class="grow">${esc(u.name)}<small>${esc(u.attribute)} ${esc(u.race)}　${esc(u.hiragana)}</small></div></summary>
                <p>★${esc(u.rar||'—')} · HP ${esc(u.hp99||'—')} · ATK ${esc(u.atk99||'—')} (Lv.99)</p>
                <p class="tags">${esc(u.gimmick_jp.join(' · '))}</p>
                <h3>すごわざ · ${esc(u.skill||'—')}</h3>
                <p class="rule">${esc(skills(u))}</p>
                ${u.conditions?.some(c=>c.includes('※祝福'))?`<label class="row"><input type="checkbox" class="blessed" ${state.blessed.includes(u.id)?'checked':''}>${t('Blessing trigger unlocked','祝福条件を解放済み')}</label>`:''}
                ${(u.effects||[]).map(s=>'<p>'+esc(s)+'</p>').join('')}
                <h3>${t('Leader summary','リーダーとくせい概要')}</h3><p>${esc(u.leader||('HP '+(u.ls_hp??'—')+'% · ATK '+(u.ls_atk??'—')+'%'))}</p>
                <p class="hint">${t('Playable letters · deselect locked kana','使える文字・未解放はオフ')}</p>
                <div class="row">${[...u.hiragana].map(c=>`<button data-kana="${esc(c)}" aria-pressed="${available(u).includes(c)}">${esc(c)}${u.chars?.some(x=>x.val===c&&x.unlock!=='def')?' *':''}</button>`).join('')}</div>
                <small>* ${t('Check unlock requirements','解放条件を確認')}</small>
                ${[...u.hiragana].filter(c=>!BattleEngine.allowed(u,c,'')).map(c=>`<small>${esc(c)} · ${['change','copy'].filter(g=>BattleEngine.allowed(u,c,g)).map(g=>types[g]).join(' / ')} ${t('tiles only','マスのみ')}</small>`).join('')}
                <button class="replace">${t('Find replacements','代替候補')}</button></details>
                <div class="row">
                ${choosing?`<button class="cta pick">${t('Pick','選択')} ${'ABCD'[target]}</button>`:''}
                <button class="own" aria-pressed="${owned}">${owned?'✓ ':'＋ '}${t('Owned','所持')}</button>
                <button class="team" aria-pressed="${member}" ${tooMany?'disabled':''}>${member?'✓ ':'＋ '}${t('Deck','デッキ')}</button></div>`;
                const img=card.querySelector('img');
                if(img){
                    const avatar=card.querySelector('.letter-avatar');
                    img.hidden=true;
                    img.onload=()=>{img.hidden=false;avatar.hidden=true};
                    img.onerror=()=>{img.hidden=true;avatar.hidden=false};
                }
                for(const [cls,key] of [['own','owned'],['team','squad']]) {
                    card.querySelector('.'+cls).onclick=()=>{
                        state[key]=state[key].includes(u.id)?state[key].filter(x=>x!==u.id):state[key].concat(u.id);
                        save();report();render();
                    };
                }
                card.querySelectorAll('[data-kana]').forEach(btn=>btn.onclick=()=>{
                    const c=btn.dataset.kana;
                    if(available(u)===c)return;
                    state.disabled[u.id]=available(u).includes(c)?(state.disabled[u.id]||'')+c:state.disabled[u.id].replace(c,'');
                    btn.setAttribute('aria-pressed',available(u).includes(c));
                    save();report();
                });
                const blessing=card.querySelector('.blessed');
                if(blessing)blessing.onchange=()=>{
                    state.blessed=blessing.checked?state.blessed.concat(u.id):state.blessed.filter(id=>id!==u.id);
                    save();
                };
                card.querySelector('.replace').onclick=()=>{
                    similar=u;$('#unitQuery').value='';$('#scope').value=scope==='owned'?'owned':'all';limit=16;render();root.scrollIntoView();
                };
                if(choosing)card.querySelector('.pick').onclick=()=>{
                    state.hand[target]=u.id;save();page('battle');
                };
                cards.append(card);
            }
        }
        for(const el of all('#unitQuery,#trait,#scope,#element,#race')) el.oninput=()=>{limit=16;render()};
        go('next',()=>{limit+=16;render()});
        report();render();
    }

    const media=matchMedia('(prefers-color-scheme: dark)');
    const syncTheme=()=>{
        const wantsDark=media.matches;
        if(state.auto && wantsDark!==(document.documentElement.dataset.theme==='dark')){
            applying=true;document.getElementById('colorModeToggle').click();applying=false;
        }
    };
    let applying=false;
    media.addEventListener('change',syncTheme);
    document.getElementById('colorModeToggle').addEventListener('click',()=>{
        if(!applying){state.auto=false;save();if($('#auto'))$('#auto').checked=false}
        document.getElementById('colorModeToggle').setAttribute('aria-label',t('Dark mode','ダークモード'));
    });
    syncTheme();
    function more(){
        const status=saved('kd-sync');
        content.innerHTML=`<section class="panel"><h2>${t('Preferences','設定')}</h2>
        <div class="row"><button id="en" aria-pressed="${!jp}">English</button><button id="ja" aria-pressed="${jp}">日本語</button></div>
        <label class="row"><input type="checkbox" id="auto" ${state.auto?'checked':''}>${t('Follow device appearance','端末の外観に合わせる')}</label>
        <label class="row"><input type="checkbox" id="haptic" ${state.haptic?'checked':''}>${t('Haptic feedback','触覚フィードバック')}</label></section>
        <section class="panel"><h2>${t('Offline data','オフラインデータ')}</h2>
        <p>${words.length.toLocaleString()} ${t('words','語')} · ${characters.length} ${t('dictionary units','辞書キャラ')}</p>
        <p>${units.filter(u=>u.conditions?.length).length} / ${units.length} ${t('units with Sugowaza rules','すごわざ条件収録')}</p>
        <p class="hint">${t('Last successful check','最終確認')} · ${status?new Date(status).toLocaleString():t('Not checked yet','未確認')}</p>
        <button id="checkSync">${t('Check for updates','更新を確認')}</button><p class="hint" id="syncResult"></p></section>
        <section class="panel"><h2>${t('How moves are ranked','候補の計算方法')}</h2>
        <p>${t('Balanced = combos + twice the number of Sugowaza and weakness matches + covered gimmick tiles. This is a planning score, not damage.','総合点＝コンボ数＋（すごわざ数＋弱点語数）×2＋ギミック対応マス数。ダメージ予測ではありません。')}</p>
        <p>${t('Only words touching a played tile count. Listed traits may require unlocks. Enemy effects, bonus combos and turn order are not simulated.','配置文字を含むことばのみ集計。特性の解放状況、敵の効果、追加コンボや手番は未判定です。')}</p>
        <small>KotoDict · Kotodaman DB (kotodaman-db.com)</small></section>`;
        for(const lang of ['en','ja'])go(lang,()=>{state.lang=lang;save();location.reload()});
        for(const key of ['auto','haptic'])$('#'+key).onchange=e=>{state[key]=e.target.checked;save();syncTheme()};
        go('checkSync',async()=>{
            const btn=$('#checkSync'),result=$('#syncResult');btn.disabled=true;
            const ok=await KotoSync.check();btn.disabled=false;
            result.textContent=ok?t('Checked just now. Saved data is available offline.','更新を確認しました。'):t('Check unavailable. Using local copies.','更新できません。保存済みデータを使用します。');
        });
    }
    if(jp) translateSolver();
    page('solver');
}
