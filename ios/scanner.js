// Restrict recognition to board and hand crops. Images never leave WebKit/Vision.
function openScanner(box,t,deck,oldHand,units,kana,apply,esc,tileNames) {
    box.innerHTML=`<p class="hint">${t('Choose a screenshot or paste an image. Align the seven boxes with the board. Check the suggested tiles before applying.','スクリーンショットを選択、または貼り付け、7マスを合わせます。認識後に文字を確認してください。')}</p>
    <input type="file" accept="image/*" aria-label="Screenshot">
    <button id="pasteImage">${t('Paste copied photo','コピーした画像を貼り付け')}</button>
    <div hidden id="crop"><canvas></canvas>
    ${[['y',t('Row','高さ'),45,0,100],['width',t('Board width','幅'),96,35,100],['x',t('Horizontal position','左右'),50,0,100]].map(([id,label,value,min,max])=>`<label>${label}<input id="crop-${id}" type="range" min="${min}" max="${max}" value="${value}" step="${id==='y' ? .05 : .2}"></label>`).join('')}
    ${deck.length?`<label class="row"><input type="checkbox" id="scanHand" checked>${t('Match A–D to deck','デッキから手札を照合')}</label>
    <label id="handAdjust">${t('Hand row · centre gold boxes on large kana','手札の高さ・金枠を大きな文字に合わせる')}<input id="handY" type="range" min="5" max="95" value="79" step=".1"></label>`:
    `<small>${t('Add units to Deck for hand recognition.','手札認識にはデッキを編成してください。')}</small>`}
    <button class="cta" id="recognize">${t('Read letters','文字を認識')}</button></div>
    <p class="hint" role="status"></p><div id="review"></div>`;
    const $=q=>box.querySelector(q);
    const canvas=$('canvas'),ctx=canvas.getContext('2d');
    const status=$('[role=status]'),read=$('#recognize');
    let image,region,run=0;
    const centre=i=>image.width*(.5+(i-1.5)*.248);
    function draw(){
        if(!image)return;
        run++;read.disabled=false;$('#review').replaceChildren();status.textContent='';
        const w=image.width,h=image.height;
        const width=w*Number($('#crop-width').value)/100,size=width/7;
        const left=(w-width)*Number($('#crop-x').value)/100;
        const top=Math.max(0,h-size)*Number($('#crop-y').value)/100;
        const handSize=w*.133,handTop=h*Number($('#handY')?.value||79)/100-handSize/2;
        region={left,top,size,handSize,handTop,scan:!!$('#scanHand')?.checked};
        canvas.width=Math.min(900,w);canvas.height=canvas.width*h/w;
        ctx.scale(canvas.width/w,canvas.width/w);
        ctx.drawImage(image,0,0);
        ctx.fillStyle='rgba(0,10,40,.48)';ctx.fillRect(0,0,w,h);
        function frame(x,y,side,color){
            const half=side/2;
            ctx.save();
            ctx.beginPath();
            // Rounded corners without requiring iOS 16 canvas.roundRect.
            const r=side*.19;
            ctx.moveTo(x,y-half);
            for(const [a,b] of [[1,-1],[1,1],[-1,1],[-1,-1]])
                ctx.arcTo(x+a*half,y+b*half,x-b*half,y+a*half,r);
            ctx.closePath();
            ctx.save();ctx.clip();ctx.drawImage(image,0,0);ctx.restore();
            ctx.strokeStyle=color;ctx.lineWidth=w/300;ctx.stroke();ctx.restore();
        }
        for(let i=0;i<7;i++)frame(left+(i+.5)*size,top+size/2,size*.92,'#47effd');
        if($('#handAdjust'))$('#handAdjust').hidden=!region.scan;
        if(region.scan)for(let i=0;i<4;i++)frame(centre(i),handTop+handSize/2,w*.198,'#ffd34a');
    }
    async function load(file) {
        if(!file)return;
        const url=URL.createObjectURL(file);
        try{
            const img=new Image();img.src=url;await img.decode();
            image=img;
            // Full-screen 19.5:9 captures have fixed geometry. A bright
            // damage banner can outscore even several real tile rims.
            const fullScreen=Math.abs(img.height/img.width-19.5/9)<.015;
            const fit=fullScreen?null:TileReader.locate(img);
            // Reference layout: 81.2px pitch, centres at y=618 and 1014
            // on a 591×1280 screenshot. The row slider measures crop top.
            const width=fit?.width??96.2,pitch=img.width*width/700;
            const travel=Math.max(1,img.height-pitch);
            const row=fit?fit.y/100*travel+pitch/2:img.height*618/1280;
            $('#crop-width').value=width;
            $('#crop-y').value=100*(row-pitch/2)/travel;
            $('#crop-x').value=50;
            if($('#handY'))$('#handY').value=100*(fit?row+396*img.width/591:img.height*1014/1280)/img.height;
            $('#crop').hidden=false;draw();
        }catch{status.textContent=t('Choose another image.','別の画像を選択してください。')}
        finally{URL.revokeObjectURL(url)}
    }
    $('input[type=file]').onchange=e=>load(e.target.files[0]);
    $('#pasteImage').onclick=async()=>{
        try{
            const base64=await window.webkit.messageHandlers.pasteImage.postMessage('paste');
            if(!base64) throw Error();
            const data=atob(base64), bytes=new Uint8Array(data.length);
            for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i);
            await load(new Blob([bytes],{type:'image/png'}));
        }catch{status.textContent=t('Copy a screenshot from Photos first.','写真アプリで画像をコピーしてください。')}
    };
    box.onpaste=e=>load(e.clipboardData.files[0]);
    box.querySelectorAll('input[type=range]').forEach(i=>i.oninput=draw);
    if($('#scanHand'))$('#scanHand').onchange=draw;
    read.onclick=async()=>{
        const current=++run;
        const {left,top,size,handSize,handTop,scan}=region;
        const cell=document.createElement('canvas');cell.width=cell.height=TileReader.side;
        const crop=cell.getContext('2d');
        read.disabled=true;$('#review').replaceChildren();
        const values=[],elements=[];
        try{
            const detected=scanGimmicks(image,left,top,size);
            for(let i=0;i<7;i++){
                status.textContent=(i+1)+' / 7';
                crop.drawImage(image,left+i*size,top,size,size,0,0,cell.width,cell.height);
                const element=HandVision.element(crop,true);
                const glyph=TileReader.extract(crop,!!element,true);
                const result=await TileReader.read(glyph,true);
                elements.push(result?element:'');
                if(current!==run||!box.isConnected)return;
                values.push(result);
            }
            status.textContent=values.some(Boolean)?t('Check every tile before applying.','認識結果を確認してください。'):t('No letters detected. Adjust the row or enter the letters below.','文字なし。位置を調整するか下に入力してください。');
            $('#review').innerHTML='<div class="seven">'+values.map((c,i)=>`<input aria-label="OCR ${i+1}" value="${esc(c)}" placeholder="·">`).join('')+'</div>'+
                `<div class="seven scan-effects">${values.map((_,i)=>`<button data-effect="${i}"></button>`).join('')}</div>
                <div id="effectPicker" class="row" hidden></div>
                <small id="effectSummary"></small>`+
                '<div class="seven mark-row">'+values.map((_,i)=>`<button data-mark="${i}" aria-label="${t('Choose unit for tile','配置キャラを選択')} ${i+1}"></button>`).join('')+'</div>'+
                `<small>${t('Check coloured tiles. Tap a tile’s button to choose or change its unit.','色付きのマスを確認。文字の下のボタンでキャラを選択・変更できます。')}</small>
                <div id="placedList"></div><div id="placedPicker"></div><small id="boardStatus" role="status"></small>
                ${scan?'':`<button class="cta" id="applyScan">${t('Apply scan','読み取り結果を反映')}</button>`}`;
            const boardFields=[...box.querySelectorAll('#review .seven input')];
            const marks=[...box.querySelectorAll('[data-mark]')];
            const pool=[...deck,...units.filter(u=>oldHand.includes(u.id)&&!deck.some(v=>v.id===u.id))];
            const automatic=new Set();
            const placed=Array(7).fill('');
            // More than four plays plus openings is impossible. Leave noisy
            // detections for manual review instead of guessing an invalid board.
            if(values.filter((c,i)=>!c||elements[i]).length<=4){
                const hints=elements.map(element=>({element,previous:oldHand}));
                matchHand(values,pool,hints).ids.forEach((id,i)=>{
                    if(id){placed[i]=id;automatic.add(i)}
                });
            }
            const badge=i=>elements[i]?`<b data-element="${elements[i]}">${elements[i]}</b>`:'';
            const chars=()=>boardFields.map(el=>kana(el.value.trim()));
            const byId=new Map(units.map(u=>[u.id,u])),deckIds=new Set(deck.map(u=>u.id));
            let editing=-1,refreshHand=()=>{},invalidBoard=true;
            const effects=[...box.querySelectorAll('[data-effect]')];
            const choices=new Map(),tiles=Array(7).fill('');
            const picker=$('#effectPicker');
            let active=-1;
            function reviewEffects(){
                const row=chars(),label=g=>g?tileNames[g]:t('None','なし');
                const valid=i=>BattleEngine.options(placed[i]?'':row[i]);
                const summary=[];
                effects.forEach((button,i)=>{
                    if(choices.has(i)&&choices.get(i)&&!valid(i).includes(choices.get(i)))choices.delete(i);
                    const g=choices.get(i)??(valid(i).includes(detected[i])?detected[i]:'');
                    tiles[i]=g;
                    button.textContent=g?(g.startsWith('laser')?label(g).slice(-1):label(g).slice(0,4)):'＋';
                    button.setAttribute('aria-label',t('Gimmick','ギミック')+' '+(i+1)+' · '+label(g));
                    button.setAttribute('aria-pressed',!!g);
                    button.setAttribute('aria-expanded',active===i);
                    if(g)summary.push((i+1)+' '+label(g));
                });
                $('#effectSummary').textContent=t('Gimmicks','ギミック')+' · '+(summary.join(' / ')||t('Tap + to add','＋で追加'));
                picker.hidden=active<0;
                if(active<0)return;
                picker.innerHTML=`<b>${t('Tile','マス')} ${active+1}</b>`+['',...valid(active)].map(g=>
                    `<button data-choice="${g}" aria-pressed="${tiles[active]===g}">${esc(label(g))}</button>`).join('');
            }
            effects.forEach((button,i)=>button.onclick=()=>{active=active===i?-1:i;reviewEffects()});
            picker.onclick=e=>{
                const option=e.target.closest('[data-choice]');
                if(!option)return;
                choices.set(active,option.dataset.choice);
                active=-1;reviewEffects();
            };
            function check(){
                const row=chars();
                const invalid=row.some(c=>c&&!/^[ぁ-ゖー]$/.test(c));
                const tooMany=placed.some(Boolean)&&row.filter((c,i)=>!c||placed[i]).length>4;
                $('#boardStatus').textContent=invalid?t('Enter one kana per tile.','1マスに1文字を入力してください。'):
                    tooMany?t('Empty tiles and played units together cannot exceed four.','空きマスと配置済みキャラは合計4つまでです。'):'';
                invalidBoard=invalid||tooMany||!row.some(Boolean);
                if(!scan)$('#applyScan').disabled=invalidBoard;
                reviewEffects();
                marks.forEach((btn,i)=>{
                    btn.disabled=!/^[ぁ-ゖー]$/.test(row[i]);
                    btn.innerHTML=badge(i)||(placed[i]?'✓':t('Unit','キャラ'));
                    btn.title=placed[i]?byId.get(placed[i]).name:elements[i]||'';
                    btn.setAttribute('aria-pressed',!!placed[i]||editing===i);
                });
                $('#placedList').innerHTML=placed.map((id,i)=>{
                    if(!id&&!elements[i])return '';
                    const name=id?esc(byId.get(id).name):t('Choose unit','キャラを選択');
                    return `<div class="row"><b>${i+1} · ${esc(row[i]||'？')}</b>${badge(i)}
                        <button class="grow scan-guess" data-edit-mark="${i}" ${marks[i].disabled?'disabled':''}>
                        ${automatic.has(i)?t('Suggested · ','候補 · '):''}${name}</button>
                        <button data-unmark="${i}">${t('Remove','解除')}</button></div>`;
                }).join('');
                box.querySelectorAll('[data-edit-mark]').forEach(b=>b.onclick=()=>marks[Number(b.dataset.editMark)].click());
                box.querySelectorAll('[data-unmark]').forEach(b=>b.onclick=()=>assign(Number(b.dataset.unmark),''));
            }
            function assign(i,id){
                automatic.delete(i);
                if(!id)elements[i]='';
                placed[i]=id;editing=-1;$('#placedPicker').replaceChildren();
                check();refreshHand();
            }
            marks.forEach((btn,i)=>btn.onclick=()=>{
                const picker=$('#placedPicker');
                editing=editing===i?-1:i;check();picker.replaceChildren();
                if(editing<0)return;
                const c=chars()[i];
                picker.innerHTML=`<h3>${t('Tile','マス')} ${i+1} · ${esc(c)}</h3>
                    <input type="search" id="placedQuery" placeholder="${t('Search by name or kana','名前・文字で検索')}">
                    <div id="placedChoices"></div>`;
                const candidates=units.filter(u=>!placed.includes(u.id)||placed[i]===u.id);
                const priority=u=>(u.hiragana.includes(c)?0:8)+(elements[i]&&u.attribute!==elements[i]?4:0)+
                    (oldHand.includes(u.id)?0:deckIds.has(u.id)?1:2);
                candidates.sort((a,b)=>priority(a)-priority(b));
                function list(){
                    const q=$('#placedQuery').value.trim(),reading=kana(q);
                    const found=candidates.filter(u=>!q||u.name.includes(q)||u.name_ruby?.includes(reading)||u.hiragana.includes(reading));
                    $('#placedChoices').innerHTML=found.map(u=>{
                        const slot=oldHand.indexOf(u.id);
                        const source=slot>=0?'ABCD'[slot]:deckIds.has(u.id)?t('Deck','デッキ'):'';
                        return `<button class="wide" data-placed-id="${esc(u.id)}">${u.hiragana.includes(c)?'★ ':''}${source} ${esc(u.attribute)} ${esc(u.name)} · ${esc(u.hiragana)}</button>`;
                    }).join('')||t('No matches','該当なし');
                }
                $('#placedChoices').onclick=e=>{
                    const choice=e.target.closest('[data-placed-id]');
                    if(choice)assign(i,choice.dataset.placedId);
                };
                $('#placedQuery').oninput=list;list();
            });
            boardFields.forEach((el,i)=>el.oninput=()=>{
                const c=chars()[i];
                const matches=pool.filter(u=>c&&elements[i]&&u.attribute===elements[i]&&u.hiragana.includes(c)&&
                    (!placed.includes(u.id)||placed[i]===u.id));
                const id=matches.length===1?matches[0].id:'';
                editing=-1;$('#placedPicker').replaceChildren();
                placed[i]=id;
                if(id)automatic.add(i);else automatic.delete(i);
                check();refreshHand();
            });
            check();
            const close=()=>{run++;box.replaceChildren();box.onpaste=null};
            if(!scan){
                $('#applyScan').onclick=()=>{apply(chars(),placed,tiles);close()};
                return;
            }
            const letters=[],hints=[];
            for(let i=0;i<4;i++){
                status.textContent=t('Reading hand','手札を認識中')+' · '+'ABCD'[i];
                crop.clearRect(0,0,cell.width,cell.height);
                crop.drawImage(image,centre(i)-handSize/2,handTop,handSize,handSize,0,0,cell.width,cell.height);
                const main=await TileReader.read(TileReader.extract(crop,true));
                if(current!==run||!box.isConnected)return;
                letters.push(main);
                const element=HandVision.element(crop);
                // The large letter may have been changed or misread. Read
                // every arc against the whole deck before narrowing by colour.
                const line=await HandVision.subletters(image,centre(i),handTop+handSize/2,deck);
                hints.push({element,line});
                if(current!==run||!box.isConnected)return;
            }
            status.textContent=t('Check the curved mini letters first. Correct either reading or choose a unit.','上の小さな文字を優先します。読みを修正するかキャラを選択してください。');
            $('#review').insertAdjacentHTML('beforeend',`<h3>${t('Hand suggestions','手札候補')}</h3>
                ${letters.map((c,i)=>`<div class="row"><b>${'ABCD'[i]}</b><input class="scan-letter" aria-label="Kana ${'ABCD'[i]}" value="${esc(c)}"><select class="grow scan-unit" aria-label="Unit ${'ABCD'[i]}"></select></div>
                    <label class="scanRequired"><input type="checkbox" data-scan-required="${i}">${t('Must Include','必須キャラ')} ${'ABCD'[i]}</label>
                    <label class="scan-clues">${hints[i].element?`<b data-element="${hints[i].element}">${hints[i].element}</b>`:''}
                        ${t('Mini letters','サブ文字')}<input class="scan-mini" aria-label="${t('Mini letters','サブ文字')} ${'ABCD'[i]}" value="${esc(hints[i].line)}" placeholder="—" autocomplete="off"></label>`).join('')}
                <small id="handStatus"></small><div class="row"><button class="cta" id="applyBoth">${t('Apply scan','読み取り結果を反映')}</button></div>`);
            const fields=[...box.querySelectorAll('.scan-letter')],selects=[...box.querySelectorAll('.scan-unit')];
            const minis=[...box.querySelectorAll('.scan-mini')];
            const selected=()=>selects.map((el,i)=>el.value||oldHand[i]);
            const checks=[...box.querySelectorAll('[data-scan-required]')];
            const required=()=>checks.filter(el=>el.checked).map(el=>el.value);
            function validate(){
                checks.forEach((el,i)=>{
                    const id=selects[i].value;
                    if(el.value!==id)el.checked=false;
                    el.value=id;
                    el.disabled=!id;
                });
                const ids=selected().filter(Boolean),duplicate=new Set(ids).size!==ids.length;
                const n=selects.filter(el=>el.value).length;
                $('#handStatus').textContent=duplicate?t('Choose distinct units for A–D.','同じキャラが重複しています。'):
                    n+'/4 · '+t('Unselected slots keep their current units.','未選択の枠は変更しません。');
                $('#applyBoth').disabled=duplicate||invalidBoard;
            }
            const overrides=new Map();
            function suggest(){
                for(const [i,id] of overrides)if(id&&placed.includes(id))overrides.delete(i);
                const taken=new Set([...overrides].map(([i,id])=>id||oldHand[i]));
                placed.forEach(id=>taken.add(id));
                const normalize=el=>kana(el.value.trim().replace(/\s/g,''));
                const clues=hints.map(({element},i)=>({element,line:normalize(minis[i]),
                    edited:normalize(fields[i])!==letters[i]&&!!normalize(fields[i]),skip:overrides.has(i)}));
                const result=matchHand(fields.map(normalize),deck.filter(u=>!taken.has(u.id)),clues);
                selects.forEach((el,i)=>{
                    const matches=result.candidates[i],rank=u=>matches.includes(u.id)?matches.length-matches.indexOf(u.id):0;
                    const label=matches.length?t('Choose match','候補を選択'):t('Keep current','変更なし');
                    el.innerHTML=`<option value="">${label}</option>`+deck.filter(u=>!placed.includes(u.id)).sort((a,b)=>rank(b)-rank(a)).map(u=>
                        `<option value="${esc(u.id)}">${rank(u)?'★ ':''}${esc(u.attribute)} ${esc(u.name)} · ${esc(u.hiragana)}</option>`).join('');
                    el.value=overrides.get(i)??result.ids[i];
                    el.onchange=()=>{overrides.set(i,el.value);suggest()};
                });
                validate();
            }
            fields.forEach((el,i)=>el.oninput=minis[i].oninput=()=>{overrides.delete(i);suggest()});
            refreshHand=suggest;
            suggest();
            $('#applyBoth').onclick=()=>{
                const matched=selects.some(el=>el.value);
                apply(chars(),placed,tiles,matched?selected():null,required());close();
            };
        }catch{status.textContent=t('Could not read this image. Enter the tiles manually.','認識できません。手入力してください。')}
        finally{read.disabled=false}
    };
}
