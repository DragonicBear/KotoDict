const KotoSync = (() => {
    const repo = 'DragonicBear/KotoDict';
    const versions = {};
    const bridge = key => window.webkit.messageHandlers[key];
    const string = value => typeof value === 'string' && !value.includes('<');
    const strings = value => Array.isArray(value) && value.every(string);
    function parse(key, text) {
        const rows = JSON.parse(text);
        const valid = key === 'catalog'
            ? r => r && string(r.id) && string(r.name) && string(r.hiragana) && strings(r.gimmick_en)
                && strings(r.gimmick_jp) && strings(r.conditions || []) && strings(r.effects || [])
                && strings(r.group_jp||[]) && strings(r.quests||[])
                && (!r.questLabels||Object.values(r.questLabels).every(string))
                && ['shiftTags','shiftNames'].every(k=>r[k]===undefined||strings(r[k]))
                && ['date','fullName','rar_d'].every(k=>r[k]===undefined||string(r[k]))
                && (r.collab===undefined||typeof r.collab==='boolean')
                && (r.leader===undefined||string(r.leader))
                && (r.charge===undefined||strings(r.charge))
                && (r.traits===undefined||strings(r.traits))
                && [r.passiveCombo,r.blessingCombo].every(n=>n==null||(Number.isSafeInteger(n)&&n>=0))
                && (r.ex===undefined||(Array.isArray(r.ex)&&r.ex.every(x=>x&&string(x.kind)&&string(x.name)
                    && string(x.priority)&&string(x.effect)&&strings(x.details))))
                && (!r.chars || Array.isArray(r.chars)) && (!r.name_ruby || string(r.name_ruby))
            : key === 'words'
            ? r => Array.isArray(r) && string(r[0]) && r[0] && string(r[1]) && strings(r[3]) && strings(r[4] || [])
            : r => r && string(r.name) && r.name && string(r.hiragana);
        if (!Array.isArray(rows) || !rows.length || !rows.every(valid)) throw Error('Invalid dictionary');
        return rows;
    }

    async function load(key) {
        let rows = window['koto_' + key];
        delete window['koto_' + key];
        versions[key] = window['sha_' + key];
        try {
            const saved = await bridge(key).postMessage('');
            if (/^[a-f0-9]{40}\n/.test(saved)) {
                const cached = parse(key, saved.slice(41));
                // Backfill fields missing from older offline catalogs by stable unit ID.
                if(key==='catalog'){
                    const bundled = new Map(rows.map(unit=>[unit.id,unit]));
                    for(const unit of cached){
                        const current=bundled.get(unit.id);
                        if(!current)continue;
                        if(unit.charge===undefined&&current.leader)unit.leader=current.leader;
                        for(const field of ["quests","questLabels","date","thumb_url",'fullName','rar_d','collab','shiftTags','shiftNames','ex','group_jp','charge','traits','passiveCombo','blessingCombo']){
                            if(unit[field]===undefined)unit[field]=current[field];
                        }
                        bundled.delete(unit.id);
                    }
                    cached.push(...bundled.values());
                }
                rows = cached;
                versions[key] = saved.slice(0, 40);
            }
        } catch (_) { /* Keep the bundled copy. */ }
        return key==='catalog'?applyFeed(rows):rows;
    }

    // Keep the live search feed separate from the enriched GitHub catalog.
    const feedURL='https://www.kotodaman-db.com/wp-content/themes/cocoon-child-master/lib/character-search/all_characters_search.json';
    let savedFeed='',catalogSize=0;
    function readFeed(text){
        const rows=JSON.parse(text);
        if(!Array.isArray(rows)||rows.length<catalogSize)throw Error('Incomplete Kotodaman DB feed');
        const seen=new Set();
        const decoder=document.createElement('textarea');
        return rows.map(row=>{
            const id=String(row.id);
            if(!/^[1-9]\d*$/.test(id)||seen.has(id)||!string(row.name)||!row.name||
                !Array.isArray(row.chars)||!row.chars.length||
                !row.chars.every(c=>string(c.val)&&/^[ぁ-ゖー]$/.test(c.val))||
                !strings(row.gimmick_en)||!strings(row.gimmick_jp)||
                !/^\d{4}-\d{2}-\d{2}$/.test(row.date))throw Error('Invalid Kotodaman DB unit');
            seen.add(id);
            decoder.innerHTML=row.name;
            const fullName=decoder.value;
            if(!string(fullName))throw Error('Invalid unit name');
            const unit={id,fullName,name:fullName.split('・').slice(1).join('・').trim()||fullName,
                date:row.date,chars:row.chars,hiragana:[...new Set(row.chars.map(c=>c.val))].join(''),
                gimmick_en:row.gimmick_en,gimmick_jp:row.gimmick_jp};
            for(const field of ['rar_d','name_ruby','thumb_url'])if(string(row[field]))unit[field]=row[field];
            if(row.quests!==undefined){
                if(!strings(row.quests))throw Error('Invalid quest recommendations');
                unit.quests=row.quests;
            }
            if(strings(row.group_jp))unit.group_jp=row.group_jp;
            return unit;
        });
    }
    async function applyFeed(rows){
        const index=new Map(rows.filter(u=>!['5920','5921'].includes(u.id)).map(u=>[u.id,u]));
        catalogSize=index.size;
        try{
            const cached=await bridge('feed').postMessage('');
            if(cached){
                const {version,units}=JSON.parse(cached);
                parse('catalog',JSON.stringify(units));
                for(const u of units){
                    const prior=index.get(u.id);
                    if(!prior||version===versions.catalog)index.set(u.id,{...prior,...u});
                }
                savedFeed=cached;
            }
        }catch{/* The bundled and GitHub catalogs still work offline. */}
        return [...index.values()];
    }
    async function checkFeed(units){
        if(units.error)throw units.error;
        const data=JSON.stringify({version:versions.catalog,units});
        if(savedFeed===data)return false;
        await bridge('feed').postMessage(data);
        savedFeed=data;
        notice.hidden=false;
        return true;
    }

    async function get(url) {
        // A local file origin may be unable to fetch HTTPS resources in WebKit.
        const native=window.webkit?.messageHandlers?.github;
        if(native)return native.postMessage(url);
        const controller=new AbortController();
        const timer=setTimeout(()=>controller.abort(),90000);
        try{
            const response=await fetch(url,{cache:'no-store',signal:controller.signal});
            if(!response.ok)throw Error('HTTP '+response.status);
            return await response.text();
        }finally{clearTimeout(timer)}
    }
    async function tree(branch){
        try{
            const api='https://api.github.com/repos/'+repo+'/git/';
            const revision=JSON.parse(await get(api+'ref/heads/'+branch)).object.sha;
            if(!/^[a-f0-9]{40}$/.test(revision))throw Error('Invalid revision');
            const result=JSON.parse(await get(api+'trees/'+revision));
            if(Array.isArray(result.tree))return {tree:result.tree,sha:revision};
        }catch{/* The GitHub API can be rate limited independently of raw downloads. */}
        return {tree:[]};
    }
    async function update(key,branch,{tree:list,sha:revision}){
        const path=key+'.json';
        const file=list.find(f=>f.path===path&&/^[a-f0-9]{40}$/.test(f.sha)&&Number.isSafeInteger(f.size));
        if(file&&versions[key]===file.sha)return false;
        // The raw branch URL may still serve the preceding file for a few
        // minutes. Prefer the immutable revision, then verify any branch fallback.
        const raw=ref=>'https://raw.githubusercontent.com/'+repo+'/'+ref+'/'+path;
        const fallback=raw('refs/heads/'+branch)+(file?'?v='+file.sha:'?check='+Date.now());
        let text;
        if(file&&/^[a-f0-9]{40}$/.test(revision)){
            try{text=await get(raw(revision)+'?v='+file.sha)}
            catch{/* Try the branch URL and verify it against the same revision. */}
        }
        if(text===undefined)text=await get(fallback);
        const bytes=new TextEncoder().encode(text);
        if(file&&bytes.length!==file.size)throw Error('Incomplete download');
        let sha=file?.sha;
        if(window.crypto?.subtle){
            const header=new TextEncoder().encode('blob '+bytes.length+'\0');
            const blob=new Uint8Array(header.length+bytes.length);
            blob.set(header);blob.set(bytes,header.length);
            const digest=await crypto.subtle.digest('SHA-1',blob);
            sha=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
            if(file&&sha!==file.sha)throw Error('Version mismatch');
            if(versions[key]===sha)return false;
        }
        // Older file-origin WebKit builds may lack WebCrypto. Never reuse a
        // previous revision for new data when metadata is also unavailable.
        if(!sha)sha='0'.repeat(40);
        try{parse(key,text)}catch{throw Error('Invalid dictionary')}
        try{await bridge(key).postMessage(sha+'\n'+text)}
        catch{throw Error('Could not save')}
        versions[key]=sha;
        notice.hidden=false;
        return true;
    }

    let busy=false,report=null,notify=()=>{};
    const notice=document.createElement('button');
    notice.hidden=true;
    notice.textContent='Dictionary updated · Reload to apply';
    notice.onclick=()=>location.reload();
    document.addEventListener('DOMContentLoaded',()=>document.querySelector('.app-header').after(notice));
    async function check(){
        if(busy)return;
        busy=true;
        notify();
        try{
            const main=tree('main'),catalog=tree('ios-catalog');
            const feed=get(feedURL).then(readFeed).catch(error=>({error}));
            report=await Promise.all(['words','characters','catalog'].map(async key=>{
                const details=key==='catalog';
                try{
                    const changed=await update(key,details?'ios-catalog':'main',await (details?catalog:main));
                    return {key,changed};
                }catch(e){
                    return {key,error:navigator.onLine?(e.message||String(e)):'Offline'};
                }
            }));
            try{report.push({key:'feed',changed:await checkFeed(await feed)})}
            catch(e){report.push({key:'feed',error:navigator.onLine?(e.message||String(e)):'Offline'})}
            if(!report.some(r=>r.error)){
                try{localStorage.setItem('kd-sync',JSON.stringify(Date.now()))}catch{}
                return true;
            }
            return false;
        }finally{busy=false;notify()}
    }
    return {load,check,status:()=>({busy,report,pending:!notice.hidden}),onChange:fn=>{notify=fn}};
})();
