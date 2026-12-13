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
                && strings(r.group_jp||[])
                && ['shiftTags','shiftNames'].every(k=>r[k]===undefined||strings(r[k]))
                && ['fullName','rar_d'].every(k=>r[k]===undefined||string(r[k]))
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
                        for(const field of ["thumb_url",'fullName','rar_d','collab','shiftTags','shiftNames','ex','group_jp','charge','traits','passiveCombo','blessingCombo']){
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
        return rows;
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
            const result=JSON.parse(await get('https://api.github.com/repos/'+repo+'/git/trees/'+branch));
            if(Array.isArray(result.tree))return result;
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
            catch{/* A tree identifier may not resolve as a commit on the raw host. */}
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
            report=await Promise.all(['words','characters','catalog'].map(async key=>{
                const details=key==='catalog';
                try{
                    const changed=await update(key,details?'ios-catalog':'main',await (details?catalog:main));
                    return {key,changed};
                }catch(e){
                    return {key,error:navigator.onLine?(e.message||String(e)):'Offline'};
                }
            }));
            if(!report.some(r=>r.error)){
                try{localStorage.setItem('kd-sync',JSON.stringify(Date.now()))}catch{}
                return true;
            }
            return false;
        }finally{busy=false;notify()}
    }
    return {load,check,status:()=>({busy,report,pending:!notice.hidden}),onChange:fn=>{notify=fn}};
})();
