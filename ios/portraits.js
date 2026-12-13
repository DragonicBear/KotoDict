// Portraits live in the guest Library, independent of WebKit's HTTP cache.
function createPortraits(units,t){
    const handlers=window.webkit?.messageHandlers;
    const urls=new Set(),sources=new Map(),saved=new Set(),loading=new Map();
    for(const u of units){
        try{
            const url=new URL(u.thumb_url);
            if(url.origin!=='https://www.kotodaman-db.com'||!url.pathname.startsWith('/wp-content/uploads/'))continue;
            url.hash='';
            sources.set(u.id,url.href);
            urls.add(url.href);
        }catch{/* Entries from the basic dictionary have no portrait. */}
    }
    const available=!!handlers?.portraitIndex;
    let indexed=false,running=false,pause=false,failed=0,paused=false,storageError=false;
    let panel;
    function paint(){
        if(!panel?.isConnected)return;
        const button=panel.querySelector('button'),bar=panel.querySelector('progress');
        const complete=saved.size===urls.size;
        bar.max=urls.size||1;bar.value=saved.size;
        panel.querySelector('small').textContent=saved.size+' / '+urls.size+' '+t('portraits saved','枚保存済み');
        button.disabled=!available||!indexed||complete||pause;
        button.textContent=running?(pause?t('Pausing…','一時停止中…'):t('Pause download','一時停止')):
            complete?t('All portraits saved','すべて保存済み'):paused?t('Resume download','再開'):
            failed?t('Retry missing portraits','未保存の画像を再試行'):t('Download all portraits','画像を一括保存');
        panel.querySelector('p').textContent=!available||storageError?t('Portrait storage unavailable. Check free space.','画像を保存できません。空き容量を確認してください。'):
            !navigator.onLine?t('Offline. Saved portraits are available.','オフラインです。保存済みの画像を使用します。'):
            failed&&!complete?failed+t(' unavailable. Saved portraits are kept.','枚取得できません。保存済み画像は保持されます。'):
            running?t('Keep the app open while downloading.','ダウンロード中はアプリを開いたままにしてください。'):
            t('Viewed portraits are saved automatically. Wi-Fi is recommended for the full collection.','閲覧した画像は自動保存されます。一括保存にはWi-Fiを推奨します。');
    }
    async function batch(){
        if(running){pause=true;paint();return}
        if(!navigator.onLine){paint();return}
        const queue=[...urls].filter(url=>!saved.has(url));
        let consecutive=0;
        failed=0;running=true;paused=storageError=false;paint();
        async function worker(){
            while(!pause&&navigator.onLine&&queue.length){
                const url=queue.shift();
                if(saved.has(url))continue;
                try{
                    if(loading.has(url))await loading.get(url);
                    if(!saved.has(url))await handlers.savePortrait.postMessage(url);
                    saved.add(url);consecutive=0;
                }catch(error){
                    failed++;
                    storageError=String(error).includes('Storage');
                    if(storageError||++consecutive>=8)pause=true;
                }
                paint();
                await new Promise(resolve=>setTimeout(resolve,180));
            }
        }
        await Promise.all([worker(),worker()]);
        paused=queue.length>0;running=pause=false;paint();
    }
    async function mount(node){
        panel=node;
        node.innerHTML=`<h2>${t('Offline portraits','オフライン画像')}</h2>
            <small></small><progress aria-label="${t('Portraits saved','画像の保存状況')}"></progress>
            <button class="wide"></button><p class="hint" role="status"></p>`;
        node.querySelector('button').onclick=batch;
        paint();
        if(!available||indexed)return;
        try{
            const files=await handlers.portraitIndex.postMessage([...urls]);
            for(const url of files)if(urls.has(url))saved.add(url);
            indexed=true;storageError=false;
        }catch{storageError=true}
        paint();
    }
    async function show(avatar){
        const url=avatar.dataset.portrait;
        if(!url||!avatar.isConnected)return;
        const img=new Image();
        img.className='portrait';img.alt='';img.referrerPolicy='no-referrer';
        img.onload=()=>{if(avatar.isConnected)avatar.replaceWith(img)};
        if(!available){if(navigator.onLine)img.src=url;return}
        try{
            if(!loading.has(url)){
                const handler=navigator.onLine?handlers.portrait:handlers.cachedPortrait;
                loading.set(url,handler.postMessage(url).finally(()=>loading.delete(url)));
            }
            const bytes=await loading.get(url);
            if(!bytes)return;
            saved.add(url);paint();
            img.src='data:image/png;base64,'+bytes;
        }catch{/* Keep the kana visible and allow a later retry. */}
    }
    const observer=new IntersectionObserver(entries=>{
        for(const {target,isIntersecting} of entries)if(isIntersecting){
            observer.unobserve(target);show(target);
        }
    },{rootMargin:'180px'});
    window.addEventListener('online',paint);
    window.addEventListener('offline',paint);
    return {mount,disconnect:()=>observer.disconnect(),watch(avatar,id){
        if(!sources.has(id))return;
        avatar.dataset.portrait=sources.get(id);
        observer.observe(avatar);
    }};
}
