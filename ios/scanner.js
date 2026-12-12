// Restrict recognition to seven user-confirmed crops. Images never leave WebKit/Vision.
function openScanner(box,update,t) {
    box.innerHTML=`<p class="hint">${t('Choose a screenshot or paste an image. Align the seven boxes with the board. Check the suggested tiles before applying.','スクリーンショットを選択、または貼り付け、7マスを合わせます。認識後に文字を確認してください。')}</p>
    <input type="file" accept="image/*" aria-label="Screenshot">
    <button id="pasteImage">${t('Paste copied photo','コピーした画像を貼り付け')}</button>
    <div hidden id="crop"><canvas></canvas>
    ${[['y',t('Row','高さ'),45,0,100],['width',t('Board width','幅'),96,35,100],['x',t('Horizontal position','左右'),50,0,100]].map(([id,label,value,min,max])=>`<label>${label}<input id="crop-${id}" type="range" min="${min}" max="${max}" value="${value}" step=".2"></label>`).join('')}
    <button class="cta" id="recognize">${t('Read letters','文字を認識')}</button></div>
    <p class="hint" role="status"></p><div id="review"></div>`;
    const $=q=>box.querySelector(q);
    const canvas=$('canvas'),ctx=canvas.getContext('2d');
    const status=$('[role=status]'),read=$('#recognize');
    let image,region,run=0;
    function draw(){
        if(!image)return;
        run++;read.disabled=false;$('#review').replaceChildren();status.textContent='';
        const w=image.width,h=image.height;
        const width=w*Number($('#crop-width').value)/100,size=width/7;
        const left=(w-width)*Number($('#crop-x').value)/100;
        const top=Math.max(0,h-size)*Number($('#crop-y').value)/100;
        region={left,top,size};
        canvas.width=Math.min(900,w);canvas.height=canvas.width*h/w;
        ctx.scale(canvas.width/w,canvas.width/w);
        ctx.drawImage(image,0,0);
        ctx.fillStyle='rgba(0,10,40,.48)';ctx.fillRect(0,0,w,h);
        ctx.drawImage(image,left,top,width,size,left,top,width,size);
        ctx.strokeStyle='#47effd';ctx.lineWidth=w/300;
        for(let i=0;i<7;i++)ctx.strokeRect(left+i*size,top,size,size);
    }
    async function load(file) {
        if(!file)return;
        const url=URL.createObjectURL(file);
        try{
            const img=new Image();img.src=url;await img.decode();
            image=img;
            const fit=TileReader.locate(img);
            $('#crop-width').value=fit?.width||96;
            $('#crop-y').value=fit?.y||48;
            $('#crop-x').value=50;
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
    read.onclick=async()=>{
        const current=++run;
        const {left,top,size}=region;
        const cell=document.createElement('canvas');cell.width=cell.height=TileReader.side;
        const crop=cell.getContext('2d');
        read.disabled=true;$('#review').replaceChildren();
        const values=[];
        try{
            for(let i=0;i<7;i++){
                status.textContent=(i+1)+' / 7';
                crop.drawImage(image,left+i*size,top,size,size,0,0,cell.width,cell.height);
                const result=await TileReader.read(TileReader.extract(crop));
                if(current!==run||!box.isConnected)return;
                values.push(result);
            }
            status.textContent=values.some(Boolean)?t('Check every tile before applying.','認識結果を確認してください。'):t('No letters detected. Adjust the row or enter the letters below.','文字なし。位置を調整するか下に入力してください。');
            $('#review').innerHTML='<div class="seven">'+values.map((c,i)=>`<input aria-label="OCR ${i+1}" value="${c}" placeholder="·">`).join('')+'</div><button id="applyScan">'+t('Use these tiles','反映')+'</button>';
            const check=()=>$('#applyScan').disabled=![...box.querySelectorAll('#review input')].some(el=>el.value.trim());
            $('#review').oninput=check;check();
            $('#applyScan').onclick=()=>{
                box.querySelectorAll('#review input').forEach((el,i)=>update(i,el.value));
                box.replaceChildren();box.onpaste=null;
            };
        }catch{status.textContent=t('Could not read this image. Enter the tiles manually.','認識できません。手入力してください。')}
        finally{read.disabled=false}
    };
}
