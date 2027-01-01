function startCompanion({updateWordDeck,characters,words,find,map,kana,themes}) {
    const root=document.createElement('div');
    root.id='companion';
    document.getElementById('mainContent').before(root);
    const $=s=>root.querySelector(s);
    const all=s=>Array.from(root.querySelectorAll(s));
    const saved=key=>{try{return JSON.parse(localStorage.getItem(key))}catch{return null}};
    const state=Object.assign({
        board:Array(7).fill(''),tiles:Array(7).fill(''),quest:0,fullDeck:false,hand:Array(4).fill(''),
        rank:'overall',weakness:'',owned:[],presets:[],squad:[],decks:[],activeDeck:-1,lang:'en',auto:false,haptic:true,disabled:{},blessed:[],comboBlessed:[],forms:{},manualCombo:{},passiveModes:{},raid:false,exUsed:false,exTurn:'',exSpent:[],exOff:[],searchPick:''
    },saved('kd-battle-1')||{});
    delete state.played;
    state.presets=QuestBoards.migrate(state.presets);
    Object.assign(state,QuestBoards.snapshot(state));
    if(!state.presets[state.quest])state.quest=0;
    const save=()=>{
        // Passive settings belong to the current roster, unlike account unlocks.
        for(const id of Object.keys(state.passiveModes)){
            if(!state.squad.includes(id))delete state.passiveModes[id];
        }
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
    const portraits=createPortraits(units,t);
    const byId=new Map(units.map(u=>[u.id,u]));
    // The DB reassigned two Christmas cards in December 2026.
    const replacement=id=>({'5920':'5928','5921':'5929'})[id]||id;
    for(const key of ['squad','hand','owned','blessed','comboBlessed'])
        state[key]=state[key].map(replacement);
    for(const deck of state.decks)deck.ids=deck.ids.map(replacement);
    state.searchPick=replacement(state.searchPick);
    for(const settings of [state.disabled,state.manualCombo]){
        for(const id of ['5920','5921'])if(id in settings){
            settings[replacement(id)]??=settings[id];
            delete settings[id];
        }
    }
    const forms=formIndex(units);
    const baseId=id=>forms.get(id)?.[0].id||id;
    const families=[...new Set(forms.values())];
    const activeId=id=>forms.get(id)?.find(u=>u.id===state.forms[baseId(id)])?.id||baseId(id);
    const visibleUnits=()=>families.map(([u])=>byId.get(activeId(u.id)));
    function reconcileForms(){
        const distinct=ids=>[...new Set(ids.map(activeId))];
        state.squad=distinct(state.squad);
        state.owned=distinct(state.owned);
        state.hand=state.hand.map(activeId).map((id,i,row)=>row.indexOf(id)===i?id:'');
        state.searchPick=activeId(state.searchPick);
    }
    function loadForms(ids){
        for(const id of ids.slice().reverse())if(forms.get(id)?.length>1)state.forms[baseId(id)]=id;
        reconcileForms();
    }
    loadForms([...state.squad,...state.hand,...state.owned]);
    state.comboBlessed=[...new Set(state.comboBlessed.map(baseId))];
    for(const [id,n] of Object.entries(state.manualCombo))state.manualCombo[baseId(id)]??=n;
    const normalizeEX=key=>key.replace(/^([0-9]+)(?=-)/,id=>baseId(replacement(id)));
    for(const key of ['exOff','exSpent'])state[key]=[...new Set(state[key].map(normalizeEX))];
    state.exTurn=normalizeEX(state.exTurn);
    const collab=t('Collab','コラボ');
    const tiers={none:t('Standard','通常'),special:t('Special','スペシャル'),legend:t('Legend','レジェンド'),grand:t('Grand','グランド'),collab,dream:t('Dream','ドリーム'),miracle:t('Miracle','ミラクル')};
    const elementLabel=u=>u.attribute?`<b class="element-label" data-element="${esc(u.attribute)}">${esc(u.attribute)}</b>`:'';
    function tierLabel(u){
        const keys=u.collab?['collab']:[];
        if(tiers[u.rar_d]&&(!u.collab||u.rar_d!=='none'))keys.push(u.rar_d);
        return keys.map(key=>`<b data-tier="${esc(key)}">${esc(tiers[key])}</b>`).join(' · ');
    }
    const displayName=u=>forms.get(u.id)?.some(v=>v.id!==u.id&&v.name===u.name)?u.fullName:u.name;
    function switchControl(u){
        const group=forms.get(u.id);
        if(group.length<2)return u.shiftNames?.length?'<small>'+t('Form unavailable','未収録')+' · '+esc(u.shiftNames.join(' / '))+'</small>':'';
        return `<button class="switch-form wide">⇄ ${t('Switch form','モードシフト')} · ${group.findIndex(v=>v.id===u.id)+1}/${group.length}</button>`;
    }
    function bindSwitch(box,u,refresh){
        const button=box.querySelector('.switch-form');
        if(!button)return;
        button.onclick=()=>{
            const group=forms.get(u.id);
            state.forms[baseId(u.id)]=group[(group.findIndex(v=>v.id===u.id)+1)%group.length].id;
            reconcileForms();save();refresh();
        };
    }
    const letters=new Set(units.flatMap(u=>[...u.hiragana]));
    const skills=u=>u?.conditions?.join(' / ')||t('Unverified','未確認');
    const available=u=>[...u.hiragana].filter(c=>!state.disabled[u.id]?.includes(c)).join('');
    const roster=()=>state.squad.map(id=>byId.get(id)).filter(Boolean).map(u=>({...u,hiragana:available(u)}));
    const gimmicks={};
    for(const u of units) for(const [i,g] of u.gimmick_en.entries()) gimmicks[g]=jp?u.gimmick_jp[i]||DeckTools.title(g):DeckTools.title(g);
    const types=Object.keys(gimmicks).sort().reduce((o,g)=>({...o,[g]:gimmicks[g]}),{});
    const go=(id,fn)=>{$('#'+id).onclick=fn};
    let current='solver',revision=0,similar=null;
    const pages={solver:t('Words','検索'),battle:t('Battle','バトル'),deck:t('Deck','デッキ'),units:t('Units','図鑑'),more:t('More','設定')};
    const icons={
        solver:'M16 16l5 5 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
        battle:'M13 2L4 14h7l-1 8 10-13h-8z',
        deck:'M8 5h11a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2z M5 18L2 5l12-3 M12 11h5m-5 4h3',
        units:'M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14',
        more:'M4 12h.1m7.9 0h.1m7.9 0h.1'
    };
    root.innerHTML=`<nav aria-label="${t('Main navigation','メニュー')}">`+Object.entries(pages).map(([id,label])=>
        `<button data-page="${id}" aria-label="${label}"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${id==='more'?4:2}" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[id]}"/></svg><span>${label}</span></button>`).join('')+
        '</nav><p id="storage" hidden>Storage unavailable · 保存できません</p><div id="content"></div>';
    const content=$('#content');
    const nav=$('nav');
    let anchor=0;
    function expandTabs(){
        anchor=0;
        nav.classList.remove('compact');
    }
    // Clamp rubber-band overscroll. Track the last turning point so tiny
    // reversals during a swipe don't repeatedly resize the tab bar.
    window.addEventListener('scroll',()=>{
        const limit=document.documentElement.scrollHeight-window.innerHeight;
        const y=Math.max(0,Math.min(window.scrollY,limit));
        if(y<=12){expandTabs();return}
        if(nav.classList.contains('compact')){
            anchor=Math.max(anchor,y);
            if(anchor-y>=16){nav.classList.remove('compact');anchor=y}
        }else{
            anchor=Math.min(anchor,y);
            if(y>=64&&y-anchor>=32){nav.classList.add('compact');anchor=y}
        }
    },{passive:true});
    nav.addEventListener('focusin',e=>{
        if(CSS.supports('selector(:focus-visible)')&&e.target.matches(':focus-visible')){
            nav.classList.remove('compact');
            anchor=window.scrollY;
        }
    });
    function page(name) {
        expandTabs();
        portraits.disconnect();
        revision++; current=name;
        all('nav button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.page===name));
        document.body.classList.toggle('alt-page',name!=='solver');
        content.replaceChildren();
        if(name==='solver') updateWordDeck(roster(),t);
        if(name==='battle') battle();
        if(name==='deck') deckPage();
        if(name==='units') library();
        if(name==='more') more();
        window.scrollTo(0,0);
    }
    all('nav button').forEach(b=>b.onclick=()=>{similar=null;page(b.dataset.page)});
    document.addEventListener('click',e=>{
        if(state.haptic&&e.target.closest('button,summary,.pos-clear'))
            window.webkit?.messageHandlers?.feedback?.postMessage('tap').catch(()=>{});
    });
    const tileNames=jp?{shield:'シールド',wall:'ウォール',healing:'ヒール',freezing:'フリーズ',smash:'スマッシュ',needle:'トゲ',shock:'ビリビリ',change:'チェンジ',copy:'コピー',weakening:'弱体',balloon:'バルーン',landmine:'地雷',laserLeft:'レーザー ←',laserRight:'レーザー →',laserBoth:'レーザー ↔'}:
        {...types,healing:'Heal',laserLeft:'Laser ←',laserRight:'Laser →',laserBoth:'Laser ↔'};
    function exProviders(extra=[]){
        const kinds={'全文字付与':'letters','全ギミック対応':'guard','全ギミック付与':'guard','サーチ':'search'};
        return [...new Set([...state.squad,...state.hand,...extra])].flatMap(id=>{
            const u=byId.get(id);
            return (u?.ex||[]).map((skill,i)=>({key:baseId(id)+'-'+i,unit:u,skill,kind:kinds[skill.kind]}));
        });
    }
    function enabledEX(extra){
        const ex={};
        if(!state.exUsed)for(const provider of exProviders(extra)){
            if(provider.kind&&!state.exSpent.includes(provider.key)&&!state.exOff.includes(provider.key)&&!ex[provider.kind])ex[provider.kind]=provider;
        }
        return ex;
    }
    const mustInclude=new Set();
    function battle(){
        const ranks={overall:t('Balanced','総合'),combo:t('Combos','コンボ'),sugo:'すごわざ',weak:t('Weakness','弱点'),longest:t('Longest word','文字数'),hit:t('Gimmick hits','ギミック対応')};
        content.innerHTML=`<section class="panel">
        <div class="row spread battleHead"><h2>${t('Battle','バトル')}</h2><button id="scan">${t('Scan screenshot','画像を読取')}</button><button id="resetBoard">${t('Clear','クリア')}</button></div>
        <div id="scanner"></div>
        <div class="boardModes">${[t('Letters','文字'),t('Gimmicks','ギミック'),t('Play','配置')].map((label,i)=>`<button data-mode="${i}">${label}</button>`).join('')}</div>
        <div class="seven" id="quickBoard">${state.board.map((v,i)=>`<div class="boardCell">
            <input aria-label="${t('Tile','マス')} ${i+1}" placeholder="·" value="${esc(v)}" autocomplete="off" autocapitalize="none">
            <button class="boardFace" hidden></button><small></small></div>`).join('')}</div>
        <small id="boardHelp"></small>
        <div id="tilePicker"></div>
        <small id="ruleSummary"></small>
        <div id="trial" hidden></div>
        <details id="rules"><summary>${t('Quest boards','クエスト盤面')}</summary>
        <label>${t('Weakness theme','弱点テーマ')}<select id="weakness">${option('',t('None','なし'),state.weakness)+themes.map(v=>option(v,v,state.weakness)).join('')}</select></label>
        <div id="quests"></div>
        <div class="row"><input class="grow" maxlength="48" id="questName" placeholder="${t('New quest name','新しいクエスト名')}"><button id="saveQuest">${t('Create','作成')}</button></div>
        <small id="questInfo" role="status"></small></details></section>
        <section class="panel"><div class="row spread"><h2>${t('Current hand','手札')}</h2><button id="clearHand">${t('Clear','クリア')}</button></div>
        <small id="handHelp">${t('Check a unit to require it. Tap its name to change it.','チェックで必須に設定。名前をタップで変更。')}</small>
        <div class="hand"></div><div id="handPicker"></div>
        <div class="row"><button class="grow" id="handOnly">A–D</button><button class="grow" id="deckMode">${t('Full deck','全デッキ')} · ${roster().length}</button></div>
        <details id="requiredPanel"><summary id="requiredSummary"></summary>
            <small id="sourceNote"></small>
            <small id="requiredHint"></small>
            <div id="requiredUnits"></div>
            <button class="wide" id="clearRequired">${t('Clear selection','選択を解除')}</button>
        </details>
        <div id="turnEX"></div>
        <label class="row" hidden id="raidRow"><input type="checkbox" id="raid" ${state.raid?'checked':''}>
        ${t('Apply raid bonuses (大討伐)','大討伐の追加コンボを適用')}</label>
        <div class="row"><select aria-label="Rank" class="grow" id="rank">${options(ranks,state.rank)}</select><button class="cta" id="solve">${t('Find moves','候補を検索')}</button></div></section>

        <div class="moves-summary" id="moves" aria-live="polite"></div>`;
        const canPlay=()=>[1,2,3,4].includes(state.board.filter(c=>!c).length);
        let boardMode=canPlay()?2:0;
        let editing=-1,selected=-1,timer,preferred='';
        let pins=[],history=[],boardKey='';
        function resetTrial(){
            pins=[];history=[];selected=-1;
        }
        function drawRequired({hand,tag}){
            const entries=hand.flatMap((u,i)=>u?[{u,i}]:[])
                .sort((a,b)=>(a.u.handSlot<0?4:a.u.handSlot)-(b.u.handSlot<0?4:b.u.handSlot));
            const availableIds=new Set(entries.map(({u})=>u.id));
            for(const id of mustInclude)if(!availableIds.has(id))mustInclude.delete(id);
            const placed=new Set(pins.filter(Boolean).map(pin=>pin.id));
            const occupied=new Set([...placed,...mustInclude]);
            const count=state.board.filter(c=>!c).length;
            const labels=entries.filter(({u})=>mustInclude.has(u.id)).map(({i})=>tag(i));
            $('#requiredSummary').textContent=t('Must Include','必須キャラ')+(labels.length?' · '+labels.join(', '):'');
            $('#clearRequired').hidden=!mustInclude.size;
            const list=$('#requiredUnits');
            list.innerHTML=entries.map(({u,i})=>{
                const checked=mustInclude.has(u.id);
                const disabled=!occupied.has(u.id)&&occupied.size>=Math.min(count,4);
                return `<label><input type="checkbox" data-required="${esc(u.id)}" ${checked?'checked':''} ${disabled?'disabled':''}>
                    <span><b>${tag(i)}</b> ${esc(displayName(u))}
                    <small>${esc(u.hiragana)}${placed.has(u.id)?t(' · Placed',' · 配置済み'):''}</small></span></label>`;
            }).join('');
            $('#requiredHint').textContent=!entries.length?t('Pick units in A–D or choose Full deck.','手札を選ぶか全デッキに切り替えてください。'):
                occupied.size>count?t('Too many units for the board. Clear a selection or undo a placement.','必須キャラが空きマスより多いため、選択か配置を解除してください。'):
                t('Every move must play all checked units. Placed units already count.','選んだキャラを全員使う候補を検索します。配置済みのキャラも含みます。');
        }
        $('.hand').onchange=$('#requiredUnits').onchange=e=>{
            const {checked,dataset}=e.target,id=dataset.required||dataset.handRequired;
            if(checked)mustInclude.add(id);else mustInclude.delete(id);
            change($('#moves').hasChildNodes());
        };
        go('clearRequired',()=>{mustInclude.clear();change($('#moves').hasChildNodes())});
        function drawTrial(){
            const box=$('#trial');
            let view=battleUnits(pins);
            // Keep compatible trials when adding hand members or switching scope.
            const valid=pin=>!pin||pin.source>=0||view.hand.some(u=>u?.id===pin.id&&!!u.searchOnly===(pin.kind==='search'));
            if(!pins.every(valid)||history.some(row=>!row.every(valid))){
                pins=pins.map(pin=>valid(pin)?pin:null);
                history=[];
                view=battleUnits(pins);
            }
            const {hand,tag,ex}=view;
            drawRequired(view);
            renderHand();
            const openings=state.board.filter(c=>!c).length;
            if(boardMode===2&&!canPlay())boardMode=0;
            paintBoard(hand,tag);
            box.hidden=boardMode!==2;
            if(box.hidden){box.replaceChildren();return}
            const current=BattleEngine.partialWords(state.board,state.tiles,pins,find);
            const count=pins.filter(Boolean).length;
            const names=current.map(w=>w.word);
            box.innerHTML=`<div class="row spread" ${!count&&!history.length?'hidden':''}><b>${count}/${openings} ${t('placed','配置済み')}</b>
                <button id="undoPin" ${history.length?'':'disabled'}>${t('Undo','戻す')}</button>
                <button id="clearPins" ${count?'':'disabled'}>${t('Reset','リセット')}</button></div>
                ${count?`<p class="formed"><b>${t('Words now','成立したことば')}</b> · ${esc(names.join(' · ')||'—')}</p>`:''}
                ${pins.map((pin,i)=>pin?.observed?`<small>${i+1} · ${esc(pin.c)} · ${esc(byId.get(pin.id).name)}</small>`:'').join('')}
                <div id="drawChoices" class="row"></div><div id="trialDraw"></div>
                <div id="trialPicker"></div>`;
            if(count<openings)for(const [i,card] of handView(pins).entries()){
                if(card.parent<0||card.id)continue;
                const btn=document.createElement('button');
                btn.textContent='+ '+t('Draw for ','補充 ')+'ABCD'[i];
                btn.dataset.draw=i;
                btn.onclick=()=>pick(slot===i?-1:i,true);
                $('#drawChoices').append(btn);
            }
            go('undoPin',()=>{
                const previous=history.pop();
                selected=pins.findIndex((pin,p)=>pin&&pin.id!==previous[p]?.id);
                pins=previous;
                change(true);
            });
            go('clearPins',()=>place(null));
            if(selected<0)return;
            const p=selected,other=pins.slice();
            other[p]=null;
            const used=new Set(other.filter(Boolean).map(x=>x.id));
            const free=other.some(x=>x?.kind)?{}:ex;
            const label=state.tiles[p]?tileNames[state.tiles[p]]:'';
            const picker=$('#trialPicker');
            picker.innerHTML=`<div class="row spread"><b>${t('Tile','マス')} ${p+1} · ${esc(label||t('Choose a unit','キャラを選択'))}</b>
                ${pins[p]?`<button id="removePin">${t('Remove','外す')}</button>`:''}</div>
                <div class="trial-units"></div><div id="trialKana"></div>`;
            if(pins[p])go('removePin',()=>place(p,null));
            const grid=picker.querySelector('.trial-units');
            const alphabet=free.letters?trialLetters():[];
            const needed=[...mustInclude].filter(id=>!used.has(id));
            const requiredOnly=needed.length>=openings-used.size;
            const choices=hand.flatMap((u,i)=>{
                if(requiredOnly&&!mustInclude.has(u?.id))return [];
                if(!u||used.has(u.id))return [];
                const plays=BattleEngine.plays(u,state.tiles[p],free,alphabet);
                return plays.length?[{u,i,plays}]:[];
            }).sort((a,b)=>Number(a.u.handSlot<0)-Number(b.u.handSlot<0));
            grid.innerHTML=choices.map(({u,i,plays})=>`<button data-trial-unit="${i}" aria-pressed="false"><b>${tag(i)}${mustInclude.has(u.id)?' ✓':''}</b> ${esc(u.name)}
                <small>${esc(plays.filter(x=>x.kind!=='letters').map(x=>x.c).join(''))}${plays.some(x=>x.kind)?' ★ EX':''}</small></button>`).join('')||
                `<small>${t('No available unit. Check your hand and guards.','手札とギミックを確認してください。')}</small>`;
            const buttons=all('[data-trial-unit]');
            function showKana(index){
                buttons.forEach((b,j)=>b.setAttribute('aria-pressed',index===j));
                const {u,plays}=choices[index];
                const kanaBox=$('#trialKana');
                const button=({c,kind})=>{
                    const preview=other.slice();
                    preview[p]={c};
                    const words=BattleEngine.partialWords(state.board,state.tiles,preview,find)
                        .filter(w=>w.start<=p&&p<=w.end);
                    return `<button data-letter="${esc(c)}">${esc(c)}${kind?'★':''}
                        ${words.length?`<small>${esc(words.map(w=>w.word).join(' · '))}</small>`:''}</button>`;
                };
                const wild=plays.filter(x=>x.kind==='letters');
                kanaBox.innerHTML=`<div class="row">${plays.filter(x=>x.kind!=='letters').map(button).join('')}</div>
                    ${wild.length?`<details><summary>★ ${t('All Letters','全文字付与')}</summary><div class="row">${wild.map(button).join('')}</div></details>`:''}`;
                kanaBox.querySelectorAll('button').forEach(b=>b.onclick=()=>{
                    const play=plays.find(x=>x.c===b.dataset.letter);
                    place(p,{id:u.id,source:u.handSlot,depth:u.depth,...play});
                });
            }
            buttons.forEach((btn,j)=>btn.onclick=()=>showKana(j));
            const prev=choices.findIndex(x=>x.u.id===(preferred||pins[p]?.id));
            if(choices.length)showKana(Math.max(0,prev));
        }
        function place(p,pin){
            boardMode=2;editing=-1;$('#tilePicker').replaceChildren();
            history.push(pins);
            pins=p===null?[]:pins.slice();
            if(p!==null){
                if(pin&&pins[p]?.id===pin.id)pin.draw=pins[p].draw;
                pins[p]=pin;
            }
            selected=-1;
            if(pin){
                // Advance right and wrap, skipping fixed and occupied tiles.
                for(let offset=1;offset<7;offset++){
                    const next=(p+offset)%7;
                    if(!state.board[next]&&!pins[next]){selected=next;break}
                }
            }
            change(true);
            $('#quickBoard').scrollIntoView({block:'start'});
        }
        function runTrial(auto){
            clearTimeout(timer);
            solve({auto,pins,onPin:place});
        }
        function turnEX(){
            const active=handView(pins).map(card=>card.id);
            const extra=[...active,...pins.map(pin=>pin?.id)];
            const box=$('#turnEX'),providers=exProviders(extra);
            if(!providers.length&&!state.exUsed&&!state.exSpent.length){
                box.innerHTML=`<small>${t('EX left','EX残り')} · 0 / 0</small>`;
                return;
            }
            const opened=box.querySelector('details')?.open;
            const candidates=roster().filter(u=>!active.includes(u.id)&&!pins.some(pin=>pin?.id===u.id&&pin.kind!=='search'));
            const search=enabledEX(extra).search&&!state.fullDeck&&candidates.length&&state.hand.some(Boolean);
            const left=providers.filter(p=>!state.exSpent.includes(p.key));
            const name=p=>DeckTools.exName(p.skill.kind,jp)+' · '+p.unit.name;
            const previous=state.exUsed&&!providers.some(p=>p.key===state.exTurn);
            box.innerHTML=`<div class="row spread"><strong id="exCount" aria-live="polite">${t('EX left','EX残り')} · ${left.length} / ${providers.length}</strong>
                <button id="nextTurn">${t('Next turn','次のターン')}</button></div>
                <label for="exUsed">${t('EX used this turn','このターンに使ったEX')}</label>
                <select id="exUsed">${option('',t('None','未使用'),!state.exUsed?'':null)}
                ${previous?option('prior',t('Used · previous selection','使用済み・以前の選択'),'prior'):''}
                ${providers.filter(p=>p.key===state.exTurn||!state.exSpent.includes(p.key)).map(p=>option(p.key,name(p),state.exTurn)).join('')}</select>
                <details ${opened?'open':''}><summary>${t('Manage EX skills','EXスキル管理')}</summary>
                <small>${t('Check the skills to include in suggestions. Spent skills stay used across turns.','候補に含めるEXを選択。使用済みのEXは次のターンも使用済みです。')}</small>
                ${providers.map(p=>`<div class="row"><label class="row grow">${p.kind&&!state.exSpent.includes(p.key)?`<input type="checkbox" data-provider="${esc(p.key)}" ${state.exOff.includes(p.key)?'':'checked'}>`:''}
                <span class="grow">${esc(name(p))}
                ${p.kind?'':`<small>${t('No change to legal placements','配置への影響なし')}</small>`}</span></label>
                ${state.exSpent.includes(p.key)?`<button data-restore="${esc(p.key)}">${t('Restore','戻す')}</button>`:''}</div>`).join('')}
                <button class="wide" id="resetEX" ${state.exSpent.length||state.exUsed?'':'disabled'}>${t('Reset EX for new battle','EXをリセット')}</button>
                ${providers.some(p=>p.kind==='search')?`<small>${t('In A–D mode, choose a Search candidate shown in game. Full Deck already includes all candidates.','手札モードでゲーム内のサーチ候補を指定。全デッキでは全候補を含みます。')}</small>`:''}</details>
                ${search?`<select id="searchPick" aria-label="EX Search">${option('',t('Search · no swap','サーチ・交換なし'))+candidates.map(u=>option(u.id,u.name,state.searchPick)).join('')}</select>`:''}`;
            $('#exUsed').onchange=e=>{
                const key=e.target.value;
                state.exSpent=state.exSpent.filter(k=>k!==state.exTurn);
                if(key)state.exSpent.push(key);
                state.exTurn=key;state.exUsed=!!key;
                change();
            };
            all('[data-restore]').forEach(btn=>btn.onclick=()=>{
                const key=btn.dataset.restore;
                state.exSpent=state.exSpent.filter(k=>k!==key);
                if(state.exTurn===key){state.exTurn='';state.exUsed=false}
                change();
            });
            go('resetEX',()=>{state.exSpent=[];state.exTurn='';state.exUsed=false;resetTrial();change()});
            go('nextTurn',()=>{mustInclude.clear();resetTrial();state.exUsed=false;state.exTurn='';state.searchPick='';change()});
            all('[data-provider]').forEach(el=>el.onchange=()=>{
                const key=el.dataset.provider;
                state.exOff=state.exOff.filter(k=>k!==key);
                if(!el.checked)state.exOff.push(key);
                change();
            });
            if($('#searchPick'))$('#searchPick').onchange=e=>{state.searchPick=e.target.value;change()};
        }
        $('#raid').onchange=()=>{state.raid=$('#raid').checked;change()};
        function change(refresh=false){
            revision++;save();$('#moves').replaceChildren();
            clearTimeout(timer);
            const key=JSON.stringify([state.board,state.exUsed,state.exOff]);
            if(key!==boardKey){
                // Editing fixed letters or spending EX only invalidates hypothetical plays.
                const confirmed=pins.map((pin,i)=>pin?.observed&&!state.board[i]?pin:null);
                resetTrial();pins=confirmed;boardKey=key;
            }
            pick(-1);
            turnEX();
            drawTrial();
            preferred='';
            if(refresh||pins.some(Boolean)){
                const token=revision;
                timer=setTimeout(()=>{if(token===revision)runTrial(true)},90);
            }
            $('#raidRow').hidden=!battleUnits(pins).hand.some(u=>DeckTools.raidCombo(u));
            delete $('#solve').dataset.busy;
            $('#solve').textContent=t('Find moves','候補を検索');
            $('#ruleSummary').textContent=[state.weakness,...state.tiles.map((g,i)=>g?(i+1)+' · '+tileNames[g]:'')].filter(Boolean).join(' / ');
        }
        function setMode(mode){
            boardMode=mode;
            editing=selected=-1;
            $('#tilePicker').replaceChildren();
            pick(-1);
            drawTrial();
        }
        all('[data-mode]').forEach(btn=>btn.onclick=()=>setMode(Number(btn.dataset.mode)));
        function paintBoard(hand,tag){
            const playable=canPlay();
            all('[data-mode]').forEach((btn,i)=>{
                btn.disabled=i===2&&!playable;
                btn.setAttribute('aria-pressed',i===boardMode);
            });
            $('#boardHelp').textContent=boardMode===0?t('Enter fixed letters. Leave 1–4 tiles open.','固定文字を入力し、1〜4マス空けます。'):
                boardMode===1?t('Tap a tile, then choose its gimmick.','マスをタップしてギミックを選択。'):
                t('Tap + to place a unit or a fixed letter to set its gimmick.','＋で配置、固定文字でギミックを設定。');
            all('.boardCell').forEach((cell,i)=>{
                const input=cell.querySelector('input'),btn=cell.querySelector('button'),badge=cell.querySelector('small');
                const pin=pins[i],fixed=state.board[i],g=state.tiles[i];
                const id=pin?hand.findIndex(u=>u?.id===pin.id):-1;
                const play=boardMode===2&&!fixed;
                input.hidden=boardMode!==0;
                btn.hidden=!boardMode;
                delete btn.dataset.place;delete btn.dataset.tile;
                if(boardMode)btn.dataset[play?'place':'tile']=i;
                btn.classList.toggle('mine',!!pin);
                btn.setAttribute('aria-pressed',play?selected===i:editing===i);
                const source=id>=0?tag(id)+(pin.kind?'★':''):'';
                btn.innerHTML=esc(fixed||pin?.c||(play?'＋':'·'))+(source?`<small>${source}</small>`:'');
                btn.setAttribute('aria-label',[t('Tile','マス'),i+1,fixed||pin?.c||t('Open','空き'),source,g&&tileNames[g]].filter(Boolean).join(' '));
                badge.hidden=!g&&boardMode!==1;
                badge.textContent=g?(g.startsWith('laser')?tileNames[g].slice(-1):tileNames[g].slice(0,jp?2:4)):i+1;
                badge.classList.toggle('marked',!!g);
                btn.onclick=()=>{
                    pick(-1);
                    if(play){
                        selected=selected===i?-1:i;
                        drawTrial();
                    }else{
                        if(boardMode!==1)setMode(1);
                        chooseTile(i);
                    }
                };
            });
        }
        function chooseTile(i){
            const box=$('#tilePicker');
            editing=editing===i?-1:i;
            drawTrial();
            if(editing<0){box.replaceChildren();return}
            const letter=state.board[i];
            box.innerHTML=`<strong>${t('Tile','マス')} ${i+1} · ${esc(letter||t('Open','空き'))}</strong>
                <div class="row">${['',...BattleEngine.options(letter)].map(g=>`<button data-gimmick="${g}" aria-pressed="${(state.tiles[i]||'')===g}">${esc(g?tileNames[g]:t('None','なし'))}</button>`).join('')}</div>`;
            all('[data-gimmick]').forEach(btn=>btn.onclick=()=>{
                const refresh=$('#moves').hasChildNodes();
                const gimmick=btn.dataset.gimmick;
                if(state.tiles[i]!==gimmick){
                    state.tiles[i]=gimmick;
                    history=[];
                    const pin=pins[i];
                    if(pin&&!pin.observed){
                        const {hand,ex}=battleUnits(pins);
                        const unit=hand.find(u=>u?.id===pin.id);
                        const free=pins.some((v,p)=>p!==i&&v?.kind)?{}:ex;
                        const play=unit&&BattleEngine.plays(unit,gimmick,free,[pin.c]).find(x=>x.c===pin.c);
                        pins[i]=play?{...pin,...play}:null;
                    }
                }
                editing=-1;box.replaceChildren();
                change(refresh);
            });
        }
        const cells=all('#quickBoard input');
        const update=(i,value)=>{
            const chars=[...kana(value.trim())].filter(c=>/^[ぁ-ゖー]$/.test(c));
            cells[i].value=chars[0]||'';
            if(state.board[i]===cells[i].value)return;
            state.board[i]=cells[i].value;
            if(!BattleEngine.options(state.board[i]).includes(state.tiles[i]))state.tiles[i]='';
            editing=-1;$('#tilePicker').replaceChildren();
            change();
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
        go('resetBoard',()=>{mustInclude.clear();state.tiles.fill('');state.board.fill('');state.weakness='';change();battle()});
        go('scan',()=>openScanner($('#scanner'),t,roster(),state.hand.slice(),visibleUnits(),kana,(row,placed,tiles,ids,required=[])=>{
            resetTrial();
            if(ids){
                state.hand=ids;
                mustInclude.clear();
                for(const id of required)mustInclude.add(id);
            }
            state.searchPick='';
            editing=-1;$('#tilePicker').replaceChildren();
            if(row){
                row.forEach((c,i)=>update(i,placed[i]?'':c));
                state.tiles=tiles.slice();
                // A screenshot can include a replacement hand drawn after these plays.
                pins=placed.map((id,i)=>id?{id,c:row[i],source:state.hand.includes(id)?state.hand.indexOf(id):SCANNED,observed:true}:null);
            }
            boardMode=canPlay()?2:0;
            change();
            requestAnimationFrame(()=>$('#quickBoard')?.scrollIntoView({block:'center'}));
        },esc,tileNames));
        for(const k of ['rank','weakness']) $('#'+k).onchange=e=>{state[k]=e.target.value;change()};
        function quests(){
            const q=state.presets[state.quest];
            const box=$('#quests');
            box.innerHTML=state.presets.length?`<h3>${t('Saved quests','保存済み')}</h3>
              <select id="questList" aria-label="Quest">${state.presets.map((x,i)=>option(i,x.name,state.quest)).join('')}</select>
              ${q.boards.map((b,i)=>`<div class="stage"><button data-stage="${i}"><b>${i+1}</b>　${esc(QuestBoards.label(b))}<small>${esc([b.weakness,...b.tiles.map((g,j)=>g?(j+1)+' '+tileNames[g]:'')].filter(Boolean).join(' · '))}</small></button>
              <button data-replace="${i}">${t('Update','更新')}</button><button data-delete="${i}" aria-label="Delete board ${i+1}">×</button></div>`).join('')}
              <button class="wide" id="addStage">${t('+ Add current board','＋ 現在の盤面を追加')}</button>`:'';
            if(!q)return;
            $('#questList').onchange=e=>{state.quest=Number(e.target.value);save();quests()};
            const confirm=(btn,action)=>{
                if(btn.dataset.ready)return action();
                btn.dataset.ready='yes';btn.textContent=t('Sure?','確認');
                setTimeout(()=>{if(btn.isConnected)quests()},3500);
            };
            all('[data-stage]').forEach((btn,i)=>btn.onclick=()=>{
                Object.assign(state,QuestBoards.snapshot(q.boards[i]));
                change();battle();$('#rules').open=true;
                $('#questInfo').textContent=q.name+' · '+(i+1);
            });
            all('[data-replace]').forEach((btn,i)=>btn.onclick=()=>confirm(btn,()=>{
                q.boards[i]=QuestBoards.snapshot(state);save();quests();
            }));
            all('[data-delete]').forEach((btn,i)=>btn.onclick=()=>confirm(btn,()=>{
                q.boards.splice(i,1);
                if(!q.boards.length){state.presets.splice(state.quest,1);state.quest=0}
                save();quests();
            }));
            go('addStage',()=>{q.boards.push(QuestBoards.snapshot(state));save();quests()});
        }
        go('saveQuest',()=>{
            const name=$('#questName').value.trim();
            if(!name)return $('#questName').focus();
            if(state.presets.some(q=>q.name===name)){
                $('#questInfo').textContent=t('Choose that quest and add the current board.','既存のクエストに盤面を追加してください。');return;
            }
            state.quest=state.presets.length;
            state.presets.push({name,boards:[QuestBoards.snapshot(state)]});
            $('#questName').value='';$('#questInfo').textContent='';save();quests();
        });
        quests();
        const mainPicker=$('#handPicker');
        let slot=-1,handMarkup='';
        function renderHand(){
            const occupied=new Set([...mustInclude,...pins.filter(Boolean).map(pin=>pin.id)]);
            const full=occupied.size>=Math.min(4,state.board.filter(c=>!c).length);
            const markup=handView(pins).map(({id,parent,depth},i)=>{
                const draw=parent>=0;
                const u=byId.get(id);
                return `<div class="handCard"><button data-slot="${i}" aria-expanded="${slot===i}"><small>${'ABCD'[i]}${draw&&u?depth+1:''}　${u?esc(available(u)):draw?t('Played','配置済み'):''}</small>${esc(u?.name||(draw?t('+ Draw unit','＋ 補充'):t('+ Pick unit','＋ 選択')))}</button>
                ${u?`<label><input type="checkbox" aria-label="${t('Must Include','必須キャラ')} ${'ABCD'[i]} ${esc(u.name)}" data-hand-required="${esc(id)}" ${mustInclude.has(id)?'checked':''} ${full&&!occupied.has(id)?'disabled':''}></label>`:''}</div>`;
            }).join('');
            if(markup===handMarkup)return;
            handMarkup=markup;
            $('.hand').innerHTML=markup;
            all('[data-slot]').forEach((btn,i)=>btn.onclick=()=>pick(slot===i?-1:i));
        }
        function pick(i,inline=false){
            slot=i;renderHand();
            mainPicker.replaceChildren();
            $('#trialDraw')?.replaceChildren();
            const picker=inline?$('#trialDraw'):mainPicker;
            if(i<0)return;
            const active=handView(pins),parent=active[i].parent;
            const unavailable=new Set([...active.map(x=>x.id),...pins.map(x=>x?.id)]);
            const vacant=parent>=0&&!active[i].id;
            picker.innerHTML=`<div class="row"><strong>${'ABCD'[i]}</strong><input class="grow" type="search" id="handSearch" placeholder="${t('Name or kana','名前・かな')}"><button id="unset">${vacant?t('Cancel','キャンセル'):t('Remove','外す')}</button></div>
              <select aria-label="Unit list" id="handScope">${options({deck:t('My deck','デッキ'),all:t('All units','全キャラ'),owned:t('Owned','所持')},roster().length?'deck':'all')}</select>
              <div id="handList"></div>`;
            const select=id=>{
                if(parent>=0){
                    // Keep draws on the trial snapshot, never in the saved A–D hand.
                    pins=pins.map((pin,p)=>p===parent?{...pin,draw:id}:pin);
                    preferred=id;
                }else{
                    state.hand[i]=id;
                    history=[];
                }
                if(canPlay()&&boardMode!==2)setMode(2);
                if(state.searchPick===id||!pins.some(pin=>pin?.kind==='search'))state.searchPick='';
                change();
            };
            function list(){
                const scope=$('#handScope').value;
                const q=$('#handSearch').value.trim(),reading=kana(q);
                const pool=scope==='deck'?roster():visibleUnits().filter(u=>scope==='all'||state.owned.includes(u.id));
                const matches=pool.filter(u=>!unavailable.has(u.id)).filter(u=>!q||u.name.includes(q)||kana(u.name).includes(reading)||u.name_ruby?.includes(reading)||u.hiragana.includes(reading));
                const list=$('#handList');
                list.innerHTML=matches.slice(0,60).map(u=>`<button class="pick" data-unit="${esc(u.id)}">${esc(u.name)}<small>${esc(available(u))} · ${elementLabel(u)}</small></button>`).join('')||t('No matches','該当なし');
                list.scrollTop=0;
                all('[data-unit]').forEach(btn=>btn.onclick=()=>select(btn.dataset.unit));
            }
            $('#handSearch').oninput=list;$('#handScope').onchange=list;go('unset',()=>vacant?pick(-1):select(''));list();
            picker.scrollIntoView({block:'nearest'});
        }
        function mode(full){
            state.fullDeck=full;
            $('#handOnly').setAttribute('aria-pressed',!full);
            $('#deckMode').setAttribute('aria-pressed',full);
            $('#sourceNote').textContent=full?t('Searches A–D plus the active deck. Moves using more of A–D come first. # marks other deck slots.','手札 A〜D とデッキを検索。手札の多い順に表示。# は手札以外のデッキ位置。'):t('Uses A–D and any selected Search swap.','手札と指定したサーチ候補を使用します。');
            change();
        }
        go('handOnly',()=>mode(false));go('deckMode',()=>mode(true));
        go('clearHand',()=>{mustInclude.clear();resetTrial();state.hand.fill('');state.searchPick='';change()});
        go('solve',()=>{if(canPlay()&&boardMode!==2)setMode(2);runTrial(false)});
        renderHand();mode(state.fullDeck);
    }
    // Follow successive draws in each hand slot without mutating the original hand.
    function handView(pins){
        return state.hand.map((id,i)=>{
            let parent=-1,depth=0;
            while(id&&depth<pins.length){
                const p=pins.findIndex(pin=>pin?.source===i&&pin.id===id);
                if(p<0)break;
                parent=p;depth++;
                id=pins[p].draw||'';
            }
            return {id,parent,depth};
        });
    }
    let alphabet;
    function trialLetters(){
        if(!alphabet){
            const set=new Set();
            for(const word of map.keys())for(const c of word)if(/^[ぁ-ゖー]$/.test(c))set.add(c);
            alphabet=[...set].sort();
        }
        return alphabet;
    }
    const SCANNED=-2; // Already played, outside the current A–D hand.
    function battleUnits(pins){
        const full=state.fullDeck,active=handView(pins);
        const current=active.map(x=>x.id);
        const played=pins.filter(pin=>pin&&(pin.source>=0||pin.source===SCANNED)).map(pin=>pin.id);
        const ex=enabledEX([...current,...played]);
        const search=ex.search&&$('#searchPick')?.value;
        const pool=full?[...new Set([...state.squad,...current.filter(Boolean),...played])]:
            [...current,...played,...(search?[search]:[])];
        const hand=pool.map(id=>{
            const u=byId.get(id),pin=pins.find(x=>x?.id===id);
            const handSlot=pin?.source??current.indexOf(id);
            return u&&{...u,searchOnly:id===search,hiragana:available(u),handSlot,depth:pin?.depth??active[handSlot]?.depth,comboBonus:comboBonus(u),
                conditions:u.conditions?.map(c=>state.blessed.includes(id)?c.replace(/※祝福で解放[（(]pt[:：]\d+[)）]$/,''):c)};
        });
        const tag=i=>hand[i].handSlot===SCANNED?'◆':hand[i].handSlot>=0?'ABCD'[hand[i].handSlot]+(hand[i].depth?hand[i].depth+1:''):'#'+(state.squad.indexOf(hand[i].id)+1);
        return {full,ex,hand,tag};
    }
    async function solve({auto,pins,onPin}){
        const out=$('#moves');
        if($('#solve').dataset.busy){
            revision++;delete $('#solve').dataset.busy;
            $('#solve').textContent=t('Find moves','候補を検索');
            out.replaceChildren();return;
        }
        const {full,ex,hand,tag}=battleUnits(pins);
        const count=state.board.filter(x=>!x).length;
        const hint=msg=>{out.innerHTML='<p class="panel">'+esc(msg)+'</p>'};
        if(count<1||count>4) return hint(t('Leave one to four blank tiles.','空きマスは1〜4個です。'));
        if(new Set([...mustInclude,...pins.filter(Boolean).map(pin=>pin.id)]).size>count)
            return hint(t('Too many required and placed units. Clear a selection or undo a tile.','必須キャラと配置済みキャラが多すぎます。選択か配置を解除してください。'));
        if(hand.filter(u=>u&&!u.searchOnly).length<count) return hint(full?t('Add more units in Deck.','デッキにキャラを追加してください。'):t('Choose one hand unit for each empty tile.','空きマスの数だけ手札を選択してください。'));
        const run=++revision;
        $('#solve').dataset.busy='yes';$('#solve').textContent=t('Stop','停止');
        hint(t('Checking placements…','計算中…'));
        const moves=await BattleEngine.solve({...state,hand,ex,pins,mustInclude,find,map,cancel:()=>revision!==run});
        if(revision!==run) return;
        delete $('#solve').dataset.busy;$('#solve').textContent=t('Find moves','候補を検索');
        if(!auto)requestAnimationFrame(()=>{
            if(revision===run&&out.getBoundingClientRect().top>window.innerHeight*.38)out.scrollIntoView({block:'start'});
        });
        const partial=state.board.map((c,p)=>c||pins[p]?.c||'');
        const suggestions=BattleEngine.missing(partial,letters,find,state.tiles);
        const guide=partial.every(Boolean)||pins.some(Boolean)?'':`<details class="panel" ${moves.length?'':'open'}><summary>${t('Useful letters by tile','マス別おすすめ文字')}</summary>
            <p class="hint">${t('One-tile word extensions, ignoring hand and guards.','手札やギミックを考慮せず、1文字で作れることば。')}</p>
            ${suggestions.map(x=>`<p>${x.pos+1} · <b>${esc(x.char)}</b>　${esc(x.words.map(w=>w.word).join(' / '))}</p>`).join('')||t('Try adding another fixed tile.','固定文字を追加してください。')}</details>`;
        if(!moves.length) {
            hint(mustInclude.size?t('No matching move uses every required unit. Check Must Include, placements and guards.','必須キャラを全員使える候補がありません。選択・配置・ギミックを確認してください。'):pins.some(Boolean)?t('No complete move with these placements. Try another letter or undo a tile.','この配置では候補がありません。文字を変更するか、戻してください。'):t('No matching move. Check the hand and tile requirements.','候補なし。手札とギミックを確認してください。'));
            out.insertAdjacentHTML('beforeend',guide);return;
        }
        function exNote(use,slots,holes,text){
            if(!use)return '';
            const provider=ex[use.kind],id=slots[holes.indexOf(use.pos)];
            const swap=use.kind==='search'?hand.slice(0,4).findIndex((u,i)=>u&&!slots.includes(i)):-1;
            const action=swap>=0?t('Swap ','交換 ')+'ABCD'[swap]+' → ':t('Tile ','マス ')+(use.pos+1)+' · ';
            return `<p class="ex-note"><b>EX · ${esc(DeckTools.exName(provider.skill.kind,jp))}</b> · ${esc(provider.unit.name)}
                <br>${action}${tag(id)} ${esc(hand[id].name)} → ${esc(text[use.pos])}</p>`;
        }
        const walls=state.tiles.flatMap((kind,i)=>kind==='wall'?[i]:[]);
        function resultBoard(text,holes,slots,use,n){
            const preview=n===undefined;
            return [...text].map((c,i)=>{
                const j=holes.indexOf(i),letter=esc(c);
                if(j<0)return `<span>${letter}<small>·</small></span>`;
                const label=tag(slots[j])+(use?.pos===i?'★':'');
                if(preview)return `<span class="unitTile">${letter}<small>${label}</small></span>`;
                return `<button class="mine" data-pin="${n},${j}" aria-label="${t('Place','配置')} ${label} ${letter}" ${pins[i]?'disabled':''}>${letter}<small>${label}</small></button>`;
            }).join('');
        }
        out.innerHTML=`<div class="cards">${moves.map(({text,holes,slots,score,words,hits,ex:use,skills:triggers},n)=>`<article class="panel moveCard">
        <details><summary>
        <strong class="resultBoard">${resultBoard(text,holes,slots,use)}</strong>
        <span class="moveScore">${score.combo} ${t('combo','コンボ')}<small>すごわざ × ${score.sugo}</small>
        ${walls.length?`<small>${esc(tileNames.wall)} × ${hits.reduce((n,h)=>n+(h.kind==='wall'?h.count:0),0)}</small>`:''}
        ${use?'<b>EX</b>':''}</span></summary>
        <small class="origin">${score.fromHand}/${holes.length} ${t('from hand','手札')} · ${words.length} ${t('words','語')} + ${score.combo-words.length} ${t('bonus','追加')}</small>
        ${exNote(use,slots,holes,text)}
        <div class="seven">${resultBoard(text,holes,slots,use,n)}</div>
        ${holes.map((p,j)=>{
            const id=slots[j],unit=hand[id],held=unit.handSlot>=0;
            const themes=BattleEngine.themesAt(words,p,map);
            const bonus=unit.comboBonus&&words.some(w=>w.start<=p&&p<=w.end)?unit.comboBonus:0;
            return `<p class="played"><b class="source ${held?'held':'reserve'}">${unit.handSlot===SCANNED?t('Board','盤面'):held?t('Hand','手札'):t('Deck','デッキ')} ${tag(id)}</b>
                <strong>${esc(text[p])}</strong> · ${esc(unit.name)} ${mustInclude.has(unit.id)?'<b class="requiredMark">✓ '+t('Required','必須')+'</b>':''} ${bonus?`<b class="tags">+${bonus} ${t('combo','コンボ')}</b>`:''}
                <small>${esc(triggers[j]?'✓ '+triggers[j]:triggers[j]===null?'? '+skills(unit):t('No Sugowaza','発動なし'))}</small>
                <small class="unit-themes">${t('Themes','テーマ')} · ${esc(themes.join(' · ')||'—')}</small></p>`;
        }).join('')}
        ${hits.map(h=>`<small>${h.pos+1} · ${esc(tileNames[h.kind])} × ${h.count} ${h.via?'← '+h.via.map(i=>tag(slots[holes.indexOf(i)])).join(' / '):''}</small>`).join('')}
        ${walls.filter(pos=>!hits.some(h=>h.pos===pos)).map(pos=>`<small>${pos+1} · ${t('Wall · No breaker hit','ウォール・ブレイカーのヒットなし')}</small>`).join('')}
        <small>${t('Longest','最長')} ${score.longest}　${t('Weakness','弱点')} ${score.weak}　${t('Gimmick hits','対応数')} ${score.hit}</small>
        <div class="row">${words.map(w=>`<button data-range="${w.start},${w.end}" aria-pressed="false">${state.weakness&&map.get(w.word)?.includes(state.weakness)?'★ ':''}${esc(w.word)}</button>`).join('')}</div>
        <small class="word-info"></small></details></article>`).join('')}</div>
        <p class="hint">${t('Tap a played letter to try it. Tap a word to highlight or clear it. Hits do not guarantee a break. Adjacent Freeze units need the block cleared to act. ? means check manually.','配置文字をタップして試し置き。ことばをタップで強調・解除。破壊は耐久次第。隣接キャラはフリーズ破壊後に行動可能。? は要確認。')}</p>${guide}`;
        all('[data-pin]').forEach(btn=>btn.onclick=()=>{
            const [n,j]=btn.dataset.pin.split(',').map(Number);
            const move=moves[n],p=move.holes[j],u=hand[move.slots[j]];
            const play=BattleEngine.plays(u,state.tiles[p],ex,[move.text[p]]).find(x=>x.c===move.text[p]);
            onPin(p,{id:u.id,source:u.handSlot,depth:u.depth,...play});
        });
        all('[data-range]').forEach(b=>b.onclick=()=>{
            const article=b.closest('article'),[l,r]=b.dataset.range.split(',').map(Number);
            const show=b.getAttribute('aria-pressed')!=='true';
            article.querySelectorAll('[data-range]').forEach(x=>x.setAttribute('aria-pressed',show&&x===b));
            article.querySelectorAll('.seven > *').forEach((x,i)=>x.classList.toggle('lit',show&&i>=l&&i<=r));
            const word=b.textContent.replace('★ ',''),labels=(map.get(word)||[]).join(' · ');
            article.querySelector('.word-info').textContent=show?labels:'';
        });
    }

    function passive(u){
        return u.passiveCombo?DeckTools.passiveBonus(u,roster(),state.raid,state.passiveModes[u.id]):0;
    }
    function comboBonus(u){
        const bonus=u.blessingCombo===null?state.manualCombo[baseId(u.id)]:
            state.comboBlessed.includes(baseId(u.id))?u.blessingCombo:0;
        return passive(u)+(bonus||0);
    }
    function comboControls(u,inDeck=false){
        let html='';
        if(u.passiveCombo){
            const label=t('Passive combo','とくせいコンボ');
            if(inDeck){
                const auto=DeckTools.passiveBonus(u,roster(),state.raid);
                const modes={auto:t('Auto','自動')+' · +'+auto,on:t('On','有効')+' · +'+u.passiveCombo,off:t('Off','無効')+' · +0'};
                html+=`<label>${label}<select class="passive-mode">${options(modes,state.passiveModes[u.id]||'auto')}</select></label>`;
                for(const line of u.traits||[]){
                    const group=line.match(/デッキ内に「([^」]+)」がいる時、コンボ[＋+]/)?.[1];
                    if(!group)continue;
                    const partner=roster().find(other=>other.id!==u.id&&other.group_jp?.includes(group));
                    html+=`<small class="passive-condition">${t('Auto','自動')} · ${esc(group)} · ${partner?esc(displayName(partner)):t('Needs another group member','同グループの仲間が必要です')}</small>`;
                }
                if(DeckTools.raidCombo(u))html+=`<small>${t('Auto follows the raid setting in Battle.','自動はバトルの大討伐設定に従います。')}</small>`;
            }else{
                html+=`<p class="tags">${label} +${u.passiveCombo} · ${t('Current deck','現在のデッキ')} +${passive(u)}</p>`;
            }
        }
        if(u.blessingCombo===null){
            html+=`<label>${t('Blessing bonus · enter the unlocked value from the game','祝福コンボ・解放済みの値を入力')}
                <input class="manual-combo" type="number" min="0" inputmode="numeric" value="${state.manualCombo[baseId(u.id)]||0}"></label>`;
        }else if(u.blessingCombo){
            html+=`<label class="row"><input class="combo-unlock" type="checkbox" ${state.comboBlessed.includes(baseId(u.id))?'checked':''}>
                +${u.blessingCombo} ${t('combo blessing unlocked','コンボの祝福を解放済み')}</label>`;
        }
        return html;
    }
    function bindCombo(box,u,updateLabel){
        const control=box.querySelector('.combo-unlock,.manual-combo');
        if(!control)return;
        control.onchange=()=>{
            if(control.type==='number'){
                if(!control.checkValidity()||!Number.isSafeInteger(control.valueAsNumber))control.value=0;
                state.manualCombo[baseId(u.id)]=control.valueAsNumber;
            }else{
                state.comboBlessed=state.comboBlessed.filter(id=>id!==baseId(u.id));
                if(control.checked)state.comboBlessed.push(baseId(u.id));
            }
            updateLabel();
            save();
        };
    }
    function bonusLabel(u){
        const active=comboBonus(u);
        if(active)return '+'+active+t(' combo','コンボ');
        if(u.passiveCombo&&state.passiveModes[u.id]==='off')return t('Passive off','とくせい無効');
        if(DeckTools.raidCombo(u))return t('Raid +','大討伐＋')+u.passiveCombo;
        if(u.blessingCombo===null)return t('Blessing +?','祝福＋？');
        if(u.blessingCombo)return t('Blessing +','祝福＋')+u.blessingCombo;
        return u.passiveCombo?t('Auto · +0','自動 · +0'):'';
    }
    function abilities(u){
        return u.traits?.length?`<details><summary>${t('Passive abilities','とくせい')}</summary>
            ${u.traits.map(s=>`<p class="rule">${esc(s)}</p>`).join('')}</details>`:'';
    }
    function leaderInfo(u,preview=false){
        return `<h3>${preview?t('Leader preview','リーダー候補'):t('Leader skill','リーダーとくせい')} · ${esc(u.name)}</h3><p class="rule">${esc(u.leader||t('No skill listed','記載なし'))}</p>`;
    }
    function charges(team){
        const list=team.flatMap(u=>(u.charge||[]).map(s=>`<p class="rule"><b>${esc(u.name)}</b><br>${esc(s)}</p>`));
        return `<h3>${t('Charge skills','チャージスキル')} · ${list.length}</h3>${list.join('')}`;
    }
    function deckPage(){
        const team=roster();
        const active=state.decks[state.activeDeck];
        const summary=DeckTools.exSummary(team);
        const dirty=()=>JSON.stringify(state.squad)!==JSON.stringify(active?.ids||[])||
            state.squad.some(id=>state.passiveModes[id]!==active?.passiveModes?.[id]);
        content.innerHTML=`<section class="panel">
          <div class="row spread"><h2>${t('Deck presets','デッキプリセット')}</h2><button id="newDeck">${t('New','新規')}</button></div>
          <div class="row"><select aria-label="Deck preset" class="grow" id="selectDeck">${option('',t('Choose preset','デッキ選択'))}${state.decks.map((x,i)=>option(i,x.name,state.activeDeck)).join('')}</select>
          <button id="loadPreset">${t('Load','読込')}</button><button id="removePreset">${t('Delete','削除')}</button></div>
          <input id="presetTitle" maxlength="48" aria-label="Deck name" placeholder="${t('Deck name','デッキ名')}" value="${esc(active?.name||'')}">
          <div class="row"><button id="savePreset" class="cta grow">${t('Save as new','新規保存')}</button><button class="grow" id="updatePreset" ${active?'':'disabled'}>${t('Update active','上書き')}</button></div>
          <p id="deckNotice" class="hint" role="status"></p>
          <div id="decision"></div>
        </section>`;
        content.insertAdjacentHTML('beforeend',`
        <section class="panel">
          <div class="row spread"><h2>${t('Roster','編成')} · ${team.length}/12</h2><button class="cta" id="addUnits" ${state.squad.length>=12?'disabled':''}>${t('+ Add units','＋ 追加')}</button></div>
          ${summary.total?`<button class="wide ex-jump" id="jumpEX">EX · ${[...summary.groups].map(([key,items])=>esc(DeckTools.exName(key,jp))+' × '+items.length).join(' · ')} ↓</button>`:''}
          ${team.length?`<p class="hint">${t('Tap ⇄ to replace a unit or tap the card for details.','⇄ で入れ替え、カードをタップで詳細を表示。')}</p>`:''}
          <div class="deck-grid-ios">${team.map((u,i)=>`<div class="deckSlot"><button class="deck-piece" data-member="${i}" aria-pressed="false">
          <small>${i===0?t('Leader','リーダー'):String(i+1).padStart(2,'0')}${u.ex?.length?' · EX':''}</small><strong>${esc(displayName(u))}</strong>
          <small>${elementLabel(u)} ${tierLabel(u)}</small><span>${esc(u.hiragana)}</span>
          <span class="counters">${esc(u.gimmick_en.map(g=>types[g]).join(' · ')||'—')}</span>
          <span class="bonus">${bonusLabel(u)}</span></button>
          <button data-swap-slot="${i}" aria-label="${t('Replace','入れ替え')} ${esc(displayName(u))}">⇄</button></div>`).join('')}</div>
          <div id="memberControls"></div>
          ${team.length?'':`<p class="hint">${t('Add characters from Units to build a deck. The first character is your leader.','図鑑から追加。最初のキャラがリーダーになります。')}</p>`}
        </section>
        ${team.length?`<section class="panel" id="deckSkills">${leaderInfo(team[0])}${charges(team)}</section>`:''}
        <section class="panel" id="deckEX">${exPanel(team)}</section>
        <details class="panel" id="analysis"><summary>${t('Deck analysis','デッキ分析')}</summary><div id="report"></div></details>`);
        if(summary.total)go('jumpEX',()=>{
            const section=$('#deckEX');
            section.querySelector('details').open=true;
            section.scrollIntoView({block:'start'});
        });
        const notice=$('#deckNotice'),select=$('#selectDeck'),title=$('#presetTitle');
        function updateNotice(){
            notice.textContent=(active?active.name:t('New deck','新規デッキ'))+(dirty()?t(' · Unsaved changes',' · 未保存'):'');
        }
        updateNotice();
        select.onchange=()=>{
            $('#loadPreset').disabled=select.value==='';
            $('#removePreset').disabled=select.value==='';
            $('#decision').replaceChildren();
        };
        select.onchange();
        function ask(question,action){
            const box=$('#decision');
            box.innerHTML=`<p>${esc(question)}</p><div class="row"><button id="accept" class="cta">${t('Confirm','決定')}</button><button id="cancel">${t('Cancel','キャンセル')}</button></div>`;
            go('accept',action);
            go('cancel',()=>box.replaceChildren());
        }
        function load(i){
            const preset=state.decks[i];
            if(preset?.ids.some(id=>!byId.has(id))){
                notice.textContent=t('Some units are missing. Check for data updates.','不足キャラがあります。データを更新してください。');return;
            }
            const apply=()=>{
                state.activeDeck=i;
                state.squad=preset?preset.ids.slice():[];
                state.passiveModes={...preset?.passiveModes};
                loadForms(state.squad);
                save();deckPage();
            };
            if(dirty())ask(t('Discard unsaved deck changes?','未保存の編成変更を破棄しますか？'),apply);
            else apply();
        }
        go('newDeck',()=>load(-1));
        go('loadPreset',()=>load(Number(select.value)));
        go('removePreset',()=>{
            const i=Number(select.value);
            ask(t('Delete preset ','プリセットを削除 ')+state.decks[i].name+'?',()=>{
                state.decks.splice(i,1);
                if(i===state.activeDeck)state.activeDeck=-1;
                else if(i<state.activeDeck)state.activeDeck--;
                save();deckPage();
            });
        });
        function storeDeck(replace){
            const next=DeckTools.savePreset(state.decks,title.value,state.squad,replace,state.passiveModes);
            if(!next){
                notice.textContent=state.squad.length?t('Enter a unique deck name.','別のデッキ名を入力してください。'):t('Add a unit first.','キャラを追加してください。');
                return;
            }
            state.decks=next;
            state.activeDeck=replace<0?next.length-1:replace;
            save();deckPage();
            $('#deckNotice').textContent=t('Saved · ','保存済み · ')+next[state.activeDeck].name;
        }
        go('savePreset',()=>storeDeck(-1));
        go('updatePreset',()=>storeDeck(state.activeDeck));
        go('addUnits',()=>{similar=null;page('units')});
        function replaceMember(button){
            const outgoing=team[Number(button.dataset.swapSlot)];
            const slot=state.squad.indexOf(outgoing.id);
            const taken=new Set(state.squad.map(baseId));
            const letters=new Set(outgoing.hiragana);
            const candidates=visibleUnits().filter(u=>!taken.has(baseId(u.id))).map(u=>{
                const shared=[...available(u)].filter(c=>letters.has(c)).length;
                const guards=outgoing.gimmick_en.filter(g=>BattleEngine.guards(u,g)).length;
                return {u,score:3*shared+2*guards};
            }).sort((a,b)=>b.score-a.score);
            const sheet=document.createElement('dialog');
            sheet.id='replacePicker';
            sheet.setAttribute('aria-labelledby','replaceTitle');
            sheet.innerHTML=`<div class="row"><strong class="grow" id="replaceTitle">${t('Replace','入れ替え')} · ${esc(displayName(outgoing))}</strong>
                <button id="cancelReplace">${t('Cancel','キャンセル')}</button></div>
                <input type="search" id="replaceQuery" aria-label="${t('Search units','キャラ検索')}" placeholder="${t('Name, ID, kana or ability','名前・ID・かな・特性')}">
                <div class="row"><select id="replaceScope" class="grow" aria-label="${t('Collection','対象')}">${options({all:t('All units','全キャラ'),owned:t('Owned','所持')})}</select>
                <small>${t('Similar first','類似順')}</small></div>
                <div id="replaceList"></div>`;
            root.append(sheet);
            const input=$('#replaceQuery'),scope=$('#replaceScope'),list=$('#replaceList');
            function fit(){
                const viewport=window.visualViewport;
                sheet.style.height=Math.min(620,(viewport?.height||innerHeight)*0.88)+'px';
                sheet.style.top=((viewport?.offsetTop||0)+(viewport?.height||innerHeight)*0.06)+'px';
            }
            function close(){
                window.visualViewport?.removeEventListener('resize',fit);
                window.visualViewport?.removeEventListener('scroll',fit);
                portraits.disconnect();
                sheet.remove();
                button.focus({preventScroll:true});
            }
            function render(){
                const q=input.value.trim(),reading=kana(q);
                const matches=candidates.filter(({u})=>{
                    if(scope.value==='owned'&&!state.owned.includes(u.id))return false;
                    return !q||u.id===q.replace(/^#/,'')||u.fullName?.includes(q)||kana(u.name).includes(reading)||
                        u.name_ruby?.includes(reading)||available(u).includes(reading)||
                        u.gimmick_en.some(g=>DeckTools.title(g).toLowerCase().includes(q.toLowerCase()))||
                        u.gimmick_jp.some(g=>g.includes(q));
                });
                portraits.disconnect();
                list.replaceChildren();
                list.scrollTop=0;
                if(!matches.length)list.textContent=t('No matching units outside this deck.','デッキ外に該当するキャラがいません。');
                let shown=0;
                function more(){
                    const batch=matches.slice(shown,shown+24);
                    for(const {u} of batch){
                        const pick=document.createElement('button');
                        pick.className='replacement';
                        pick.dataset.id=u.id;
                        pick.innerHTML=`<span class="portrait letter-avatar" aria-hidden="true">${esc(u.hiragana[0])}</span>
                            <span class="grow">${esc(displayName(u))}${u.ex?.length?' · EX':''}
                            <small>${elementLabel(u)} ${esc(available(u))}</small>
                            <small>${esc(u.gimmick_en.map(g=>types[g]).join(' · '))}</small></span>`;
                        pick.onclick=()=>{
                            const draft=title.value;
                            state.squad[slot]=u.id;
                            save();
                            close();
                            deckPage();
                            $('#presetTitle').value=draft;
                            const card=all('[data-member]')[Number(button.dataset.swapSlot)];
                            card.focus({preventScroll:true});
                            card.scrollIntoView({block:'nearest'});
                        };
                        list.append(pick);
                        portraits.watch(pick.firstElementChild,u.id);
                    }
                    shown+=batch.length;
                    if(shown<matches.length){
                        const next=document.createElement('button');
                        next.className='wide';
                        next.textContent=t('Show more','もっと見る');
                        next.onclick=()=>{next.remove();more()};
                        list.append(next);
                    }
                }
                more();
            }
            input.oninput=scope.onchange=render;
            go('cancelReplace',close);
            sheet.oncancel=e=>{e.preventDefault();close()};
            window.visualViewport?.addEventListener('resize',fit);
            window.visualViewport?.addEventListener('scroll',fit);
            fit();
            if(sheet.showModal)sheet.showModal();
            else sheet.setAttribute('open','');
            render();
            input.focus();
        }
        all('[data-swap-slot]').forEach(button=>button.onclick=()=>replaceMember(button));
        all('[data-member]').forEach(b=>b.onclick=()=>{
            const i=Number(b.dataset.member),u=team[i];
            const box=$('#memberControls'),open=b.getAttribute('aria-pressed')!=='true';
            all('[data-member]').forEach(x=>x.setAttribute('aria-pressed',open&&x===b));
            if(!open){box.replaceChildren();return}
            box.innerHTML=`<h3>${esc(u.fullName||u.name)}</h3>${switchControl(u)}<p>${esc(u.gimmick_en.map(g=>types[g]).join(' · '))}</p>
             ${comboControls(u,true)}${abilities(u)}${i?leaderInfo(u,true):''}
             <div class="row"><button id="promote" ${i?'':'disabled'}>${t('Set leader','リーダーにする')}</button>
             <button id="dropMember">${t('Remove','外す')}</button></div>`;
            bindSwitch(box,u,()=>{deckPage();all('[data-member]')[i].click()});
            const refreshBonus=()=>b.querySelector('.bonus').textContent=bonusLabel(u);
            const mode=box.querySelector('.passive-mode');
            if(mode)mode.onchange=()=>{
                if(mode.value==='auto')delete state.passiveModes[u.id];
                else state.passiveModes[u.id]=mode.value;
                save();refreshBonus();updateNotice();
            };
            bindCombo(box,u,refreshBonus);
            box.scrollIntoView({block:'nearest'});
            const remove=()=>{state.squad=state.squad.filter(id=>id!==u.id)};
            go('promote',()=>{remove();state.squad.unshift(u.id);save();deckPage()});
            go('dropMember',()=>{remove();save();deckPage()});
        });
        function report(){
            const team=roster();

            const {letters:ls,traits}=BattleEngine.coverage(team.map(u=>({...u,
                hiragana:[...u.hiragana].filter(c=>BattleEngine.allowed(u,c,'')).join('')})));
            const repeats=[...ls].filter(c=>team.filter(u=>u.hiragana.includes(c)).length>1);
            const puzzles=BattleEngine.missing(state.board,letters,find,state.tiles);
            const score=puzzles.length?Math.round(100*puzzles.filter(p=>ls.has(p.char)).length/puzzles.length):null;
            const gaps=[...new Set(puzzles.map(p=>p.char).filter(c=>!ls.has(c)))];
            $('#report').innerHTML=`<p class="report">${ls.size} ${t('distinct kana','文字')} · ${traits.size} ${t('abilities','特性')}</p>
            <h3>${t('Gimmick coverage','ギミック対応')}</h3>
            <div class="row">${[...traits].sort().map(x=>`<span class="guard-count">${esc(types[x])} × ${team.filter(u=>u.gimmick_en.includes(x)).length}</span>`).join('')||'—'}</div>
            <p>${t('Repeated' ,'重複')} · ${esc(repeats.join(' ')||'—')}</p>
            <p>${t('Coverage of top single-tile options on this board','現在の盤面・1マス候補のカバー率')} · ${score===null?'—':score+'%'}</p>
            <p>${t('Missing','不足')} · ${esc(gaps.join(' ')||'—')}</p>`;
        }

        report();
    }
    function exPanel(team){
        const {total,providers,groups,unknown}=DeckTools.exSummary(team);
        const left=team.reduce((n,u)=>n+(u.ex||[]).filter((_,i)=>!state.exSpent.includes(baseId(u.id)+'-'+i)).length,0);
        return `<div class="row spread"><h2>${t('EX left','EX残り')} · ${left} / ${total}</h2><small>${providers} / ${team.length} ${t('units','体')}</small></div>
        ${[...groups].map(([type,list])=>`<details class="ex-type">
          <summary>${esc(DeckTools.exName(type,jp))} × ${list.length}</summary>
          ${list.map(({unit,skill})=>`<div class="rule"><b>${esc(unit.name)} · ${esc(skill.name)}</b>
          <small>${esc(skill.priority)}</small>
          ${[skill.effect,...skill.details].filter(Boolean).map(x=>'<p>'+esc(x)+'</p>').join('')}</div>`).join('')}
        </details>`).join('')}
        <p class="hint">${total?t('Tap a skill to see who provides it and how it works. Counts show the number of copies in this deck.','タップで所持キャラと効果を確認できます。所持数は効果の重複を示しません。'):t('No EX skills listed for this selection.','選択中のEXスキルはありません。')}</p>
        ${unknown.length?`<small>${t('Unverified','未確認')} · ${esc(unknown.join('、'))}</small>`:''}`;
    }

    function library(){
        const index=questIndex(units,kana,t);
        const questTitle=t('Quest recommendations','適正クエスト');
        const title=t('Encyclopedia','キャラ図鑑');
        const choices='all';
        const groups=[...new Set(units.flatMap(u=>u.group_jp||[]))].sort((a,b)=>a.localeCompare(b,'ja'));
        const groupKey=s=>s.normalize('NFKC').replace(/彩々の人/g,'彩々のひと');
        content.innerHTML=`<section class="panel">
        <div class="row spread"><h2>${title}</h2><small>${families.length} ${t('units','体')}</small></div>
        <details id="questFilter">
          <summary id="questSummary"></summary>
          <div class="row">
            <input class="grow" type="search" id="questSearch" aria-label="${questTitle}" placeholder="${t('Search quests · 適正クエスト','クエスト名で検索')}">
            <button id="clearQuest">${t('Clear','解除')}</button>
          </div>
          <div id="questChoices"></div>
          <select id="questRole" aria-label="${t('Recommended role','適正の種類')}"></select>
          <small>Kotodaman DB · ${index.choices.length} ${t('quests','クエスト')}</small>
        </details>
        <input type="search" id="unitQuery" aria-label="Unit search" placeholder="${t('Name, ID, kana, group or skill','名前・ID・読み・グループ・すごわざ')}">
        <div class="row"><select id="scope" class="grow" aria-label="Collection">${options({all:t('All units','すべて'),owned:t('Owned','所持'),squad:t('Battle deck','デッキ')},choices)}</select>
        <select id="trait" class="grow" aria-label="Ability">${options({'':t('Any ability','全特性'),...types})}</select></div>
        <div class="row"><select id="element" class="grow" aria-label="Element">${option('',t('Element','属性'))+[...new Set(units.map(u=>u.attribute).filter(Boolean))].sort().map(v=>option(v,v)).join('')}</select>
        <select id="race" class="grow" aria-label="Species">${option('',t('Race','種族'))+[...new Set(units.map(u=>u.race).filter(Boolean))].sort().map(v=>option(v,v)).join('')}</select></div>
        <select id="group" aria-label="${t('Group','グループ')}">${option('',t('All groups','全グループ'))+groups.map(g=>option(g,g)).join('')}</select>
        <div class="row">
          <select id="tier" class="grow" aria-label="Tier">${options({'':t('All tiers','全レアリティ'),...tiers})}</select>
          <select id="unitSort" class="grow" aria-label="Sort units">${options({newest:t('↓ Newest first','↓ 新しい順'),oldest:t('↑ Oldest first','↑ 古い順'),idDesc:t('↓ Highest ID','↓ ID降順'),idAsc:t('↑ Lowest ID','↑ ID昇順'),tier:t('By tier','レアリティ順'),collab:t('Collab first','コラボ優先')},state.unitSort)}</select>
        </div>
        <div class="row skill-filters">
          <label class="row"><input id="onlyEX" type="checkbox">${t('EX skills','EXスキル')}</label>
          <label class="row"><input id="onlyCharge" type="checkbox">${t('Charge','チャージ')}</label>
          <label class="row"><input id="onlyCombo" type="checkbox">${t('+Combo','＋コンボ')}</label>
        </div>
        <button id="viewDeck" class="wide"></button>
        <div id="alike"></div><small id="matchCount"></small></section>
        <div id="catalog" class="cards"></div><button class="wide" id="next">${t('Show more','もっと見る')}</button>
        <p class="hint">Kotodaman DB · ${t('Viewed portraits are saved offline. Verify unlocks in game.','閲覧した画像は自動保存されます。解放状況はゲームでご確認ください。')}</p>`;
        function report(){
            $('#viewDeck').textContent=t('View deck','デッキを見る')+' · '+state.squad.length+'/12 →';
        }
        go('viewDeck',()=>{similar=null;page('deck')});
        const picker=$('#questSearch'),results=$('#questChoices'),role=$('#questRole');
        let limit=16,activeQuests=null;
        function filterQuests(selected){
            const query=picker.value.trim();
            const hits=selected?[selected]:index.search(query);
            activeQuests=query||selected?new Set(hits.map(q=>q.id)):null;
            $('#clearQuest').hidden=!activeQuests;
            $('#questSummary').textContent=activeQuests?questTitle+' · '+(selected?.name||query):questTitle;
            results.replaceChildren();
            results.hidden=!!selected;
            if(!hits.length)results.textContent=t('No matching quests','該当するクエストはありません');
            for(const quest of hits){
                const button=document.createElement('button');
                button.type='button';
                button.dataset.quest=quest.id;
                button.textContent=quest.name;
                button.onclick=()=>{picker.value=quest.name;filterQuests(quest)};
                results.append(button);
            }
            role.replaceChildren(new Option(t('All roles','すべての適正'),''));
            const roles=new Map(hits.flatMap(q=>[...q.roles]));
            for(const [key,name] of roles)role.add(new Option(name,key));
            role.hidden=!activeQuests||!roles.size;
            limit=16;
            render();
        }
        picker.oninput=()=>filterQuests();
        picker.onkeydown=e=>{
            if(e.key==='Enter'&&!e.isComposing){
                if(results.childElementCount===1)results.firstChild.click();
                picker.blur();
            }
        };
        role.onchange=()=>{limit=16;render()};
        go('clearQuest',()=>{picker.value='';filterQuests();$('#questFilter').open=false});
        function recommendations(u){
            const list=activeQuests?forms.get(u.id).flatMap(form=>index.entries.get(form.id)):
                index.entries.get(u.id);
            return list.filter(item=>!activeQuests||activeQuests.has(item.id)&&(!role.value||item.role===role.value));
        }
        function render(){
            const q=$('#unitQuery').value.trim(),reading=kana(q);
            const scope=$('#scope').value,trait=$('#trait').value;
            const el=$('#element').value,race=$('#race').value;
            const group=$('#group').value,groupQuery=groupKey(q);
            const tier=$('#tier').value,sort=$('#unitSort').value;
            $('#tier').dataset.tier=tier;
            $('#element').dataset.element=el;
            const matches=visibleUnits().filter(u=>{
                if(activeQuests&&!recommendations(u).length)return false;
                if(tier==='collab'?!u.collab:tier&&(tier!==u.rar_d||tier==='none'&&u.collab))return false;
                if(group&&!u.group_jp?.includes(group))return false;
                if($('#onlyEX').checked&&!u.ex?.length)return false;
                if($('#onlyCharge').checked&&!u.charge?.length)return false;
                if($('#onlyCombo').checked&&!u.passiveCombo&&u.blessingCombo!==null&&!u.blessingCombo)return false;
                if(scope==='owned'&&!state.owned.includes(u.id)||scope==='squad'&&!state.squad.includes(u.id))return false;
                if(!BattleEngine.guards(u,trait)||el&&u.attribute!==el||race&&u.race!==race||similar===u)return false;
                return !q||forms.get(u.id).some(u=>u.id===q.replace(/^#/,'')||u.fullName?.includes(q)||u.group_jp?.some(g=>groupKey(g).includes(groupQuery))||u.name.includes(q)||kana(u.name).includes(reading)||u.name_ruby?.includes(reading)||u.hiragana.includes(reading)||u.skill?.includes(q)||u.conditions?.some(s=>s.includes(q)));
            });
            if(sort==='idAsc'||sort==='idDesc'){
                const direction=sort==='idAsc'?1:-1;
                matches.sort((a,b)=>{
                    const x=Number(a.id),y=Number(b.id);
                    return Number.isFinite(x)&&Number.isFinite(y)?direction*(x-y):Number.isFinite(y)-Number.isFinite(x);
                });
            }else if(sort==='newest'||sort==='oldest'){
                const direction=sort==='newest'?-1:1;
                matches.sort((a,b)=>{
                    if(!a.date||!b.date)return Number(!!b.date)-Number(!!a.date);
                    return direction*(a.date.localeCompare(b.date)||Number(a.id)-Number(b.id));
                });
            }
            $('#alike').replaceChildren();
            if(similar){
                const score=u=>[...available(similar)].filter(c=>available(u).includes(c)).length*3+similar.gimmick_en.filter(g=>BattleEngine.guards(u,g)).length*2;
                matches.sort((a,b)=>score(b)-score(a));
                $('#alike').innerHTML=`<button id="unsort">${t('Similar to','類似')} ${esc(similar.name)} ×</button>`;
                go('unsort',()=>{similar=null;render()});
            } else if(q) matches.sort((a,b)=>Number(b.name===q||b.name_ruby===reading)-Number(a.name===q||a.name_ruby===reading));
            if(sort==='tier'||sort==='collab'){
                const order=Object.keys(tiers);
                const rank=u=>Math.max(order.indexOf(u.rar_d),u.collab?order.indexOf('collab'):0);
                matches.sort((a,b)=>(sort==='collab'&&Number(!!b.collab)-Number(!!a.collab))||rank(a)-rank(b));
            }
            $('#matchCount').textContent=matches.length+' '+t('matches','件')+' · '+state.owned.length+' '+t('owned','所持');
            $('#next').hidden=matches.length<=limit;
            portraits.disconnect();
            const cards=$('#catalog');
            cards.replaceChildren();
            for(const u of matches.slice(0,limit)){
                const card=document.createElement('article');
                card.className='unit-card';
                card.dataset.id=u.id;
                const owned=state.owned.includes(u.id),member=state.squad.includes(u.id);
                const tooMany=!member&&state.squad.length>=12;
                const badges=recommendations(u).map(item=>{
                    const form=item.unit.id===u.id?'':t('Switch to ','切替先 ')+displayName(item.unit)+' · ';
                    return '<small class="questBadge">'+esc(form+item.name+(item.title?' · '+item.title:''))+'</small>';
                }).join('');
                card.innerHTML=`<details><summary>
                <span class="portrait letter-avatar" aria-hidden="true">${esc(u.hiragana[0])}</span>
                <div class="grow">${esc(displayName(u))}<small class="unit-id">${/^\d+$/.test(u.id)?'ID '+u.id:''}${u.date?' · '+esc(u.date):''}</small><small class="tier-label">${tierLabel(u)}</small><small>${elementLabel(u)} <span class="unit-meta">${esc(u.race)}　${esc(u.hiragana)}</span></small>${activeQuests?badges:''}</div></summary>
                ${!activeQuests&&badges?'<h3>'+questTitle+'</h3>'+badges:''}
                <p>★${esc(u.rar||'—')} · HP ${esc(u.hp99||'—')} · ATK ${esc(u.atk99||'—')} (Lv.99)</p>
                <p class="tags">${esc(u.gimmick_en.map(g=>types[g]).join(' · '))}</p>
                ${u.group_jp?.length?`<p class="groups"><b>${t('Groups','グループ')}</b> · ${esc(u.group_jp.join(' · '))}</p>`:''}
                ${abilities(u)}
                ${u.ex?.length?'<h3>'+t('EX skills','EXスキル')+'</h3>'+u.ex.map(x=>`<p class="rule"><b>${esc(DeckTools.exName(x.kind,jp))} · ${esc(x.name)}</b> ${esc(x.priority)}<br>${esc([x.effect,...x.details].filter(Boolean).join(' '))}</p>`).join(''):''}
                <h3>すごわざ · ${esc(u.skill||'—')}</h3>
                <p class="rule">${esc(skills(u))}</p>
                ${u.conditions?.some(c=>c.includes('※祝福'))?`<label class="row"><input type="checkbox" class="blessed" ${state.blessed.includes(u.id)?'checked':''}>${t('Blessing trigger unlocked','祝福条件を解放済み')}</label>`:''}
                ${(u.effects||[]).map(s=>'<p>'+esc(s)+'</p>').join('')}
                ${leaderInfo(u)}${u.charge?.length?charges([u]):''}
                <p class="hint">${t('Playable letters · deselect locked kana','使える文字・未解放はオフ')}</p>
                <div class="row">${[...u.hiragana].map(c=>`<button data-kana="${esc(c)}" aria-pressed="${available(u).includes(c)}">${esc(c)}${u.chars?.some(x=>x.val===c&&x.unlock!=='def')?' *':''}</button>`).join('')}</div>
                <small>* ${t('Check unlock requirements','解放条件を確認')}</small>
                ${[...u.hiragana].filter(c=>!BattleEngine.allowed(u,c,'')).map(c=>`<small>${esc(c)} · ${['change','copy'].filter(g=>BattleEngine.allowed(u,c,g)).map(g=>types[g]).join(' / ')} ${t('tiles only','マスのみ')}</small>`).join('')}
                <button class="replace">${t('Find replacements','代替候補')}</button></details>
                ${switchControl(u)}${comboControls(u)}
                <div class="row">
                <button class="own" aria-pressed="${owned}">${owned?'✓ ':'＋ '}${t('Owned','所持')}</button>
                <button class="team" aria-pressed="${member}" ${tooMany?'disabled':''}>${member?'✓ ':'＋ '}${t('Deck','デッキ')}</button></div>`;

                const subtitle=card.querySelector('.unit-meta');
                bindSwitch(card,u,()=>{
                    const open=card.querySelector('details').open;
                    render();
                    const next=cards.querySelector('[data-family="'+baseId(u.id)+'"]');
                    if(next)next.querySelector('details').open=open;
                });
                card.dataset.family=baseId(u.id);
                if(u.ex?.length)subtitle.append(' · EX');
                if(u.charge?.length)subtitle.append(' · '+t('Charge','チャージ'));
                const base=subtitle.textContent;
                const updateLabel=()=>{
                    const label=bonusLabel(u);
                    subtitle.textContent=base+(label?' · '+label:'');
                };
                updateLabel();
                bindCombo(card,u,updateLabel);
                portraits.watch(card.querySelector('.letter-avatar'),u.id);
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
                cards.append(card);
            }
        }
        $('#unitSort').onchange=e=>{state.unitSort=e.target.value;save()};
        for(const el of all('#unitQuery,#trait,#scope,#element,#race,#group,#tier,#unitSort,#onlyEX,#onlyCharge,#onlyCombo')) el.oninput=()=>{limit=16;render()};
        go('next',()=>{limit+=16;render()});
        report();filterQuests();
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
        <p class="hint">${t('Manual updates only','手動更新のみ')} · ${t('Last successful check','最終確認')} · <span id="lastCheck">${status?new Date(status).toLocaleString():t('Not checked yet','未確認')}</span></p>
        <button id="checkSync">${t('Check for updates','更新を確認')}</button><p class="hint" id="syncResult" role="status"></p></section>
        <section class="panel" id="portraitPanel"></section>
        <section class="panel"><h2>${t('How moves are ranked','候補の計算方法')}</h2>
        <p>${t('Balanced = combos + twice the number of Sugowaza and weakness matches + covered gimmick tiles. This is a planning score, not damage.','総合点＝コンボ数＋（すごわざ数＋弱点語数）×2＋ギミック対応マス数。ダメージ予測ではありません。')}</p>
        <p>${t('For equal combos, moves that trigger every played unit’s Sugowaza get priority, then the longest word wins. Balanced compares the total score first.','同じコンボ数なら、配置した全員がすごわざを発動できる候補を優先し、最長のことばが長い順に表示します。総合では総合点を先に比較します。')}</p>
        <p>${t('Each unit in a word adds its passive and enabled blessing combos once. Set passive combos in Deck. Auto checks group teammates and raid mode. Enemy effects and turn order are not simulated.','ことばに参加したキャラごとにとくせいと解放済みの祝福の追加コンボを1回加算。デッキでとくせいコンボを設定できます。自動では同グループの仲間と大討伐設定を確認します。敵の効果・手番は未判定です。')}</p>
        <small>KotoDict · Kotodaman DB (kotodaman-db.com)</small></section>`;
        portraits.mount($('#portraitPanel'));
        for(const lang of ['en','ja'])go(lang,()=>{state.lang=lang;save();location.reload()});
        for(const key of ['auto','haptic'])$('#'+key).onchange=e=>{state[key]=e.target.checked;save();syncTheme()};
        function syncStatus(){
            const {busy,report,pending}=KotoSync.status();
            $('#checkSync').disabled=busy;
            const last=saved('kd-sync');
            if(last)$('#lastCheck').textContent=new Date(last).toLocaleString();
            $('#syncResult').textContent=busy?t('Checking dictionaries…','更新を確認中…'):
                report?report.map(({key,error,changed})=>{
                    const name={feed:'Kotodaman DB',words:t('Words','単語'),characters:t('Characters','キャラ'),catalog:t('Unit details','図鑑')}[key];
                    return name+' · '+(error?t('Using local copy','保存済みデータを使用')+' ('+error+')':
                        changed?t('Saved','保存済み'):t('Up to date','最新'));
                }).join('  /  '):'';
            $('#applySync').hidden=!pending;
        }
        $('#syncResult').insertAdjacentHTML('afterend',`<button id="applySync">${t('Reload to apply','再読み込み')}</button>`);
        go('applySync',()=>location.reload());
        go('checkSync',()=>KotoSync.check());
        syncStatus();
        KotoSync.onChange(()=>{if(current==='more')syncStatus()});
    }
    if(jp) translateSolver();
    page('solver');
}
