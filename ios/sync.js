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
                        for(const field of ['fullName','rar_d','collab','shiftTags','shiftNames','ex','group_jp','charge','traits','passiveCombo','blessingCombo']){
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
        loaded++;
        return rows;
    }

    async function get(url) {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 90000);
        try {
            const response = await fetch(url, {cache:'no-store', signal:controller.signal});
            if (!response.ok) throw Error('Download failed');
            return await response.text();
        } finally { clearTimeout(timer); }
    }

    async function update(key, tree) {
        const file = tree.find(f => f.path === key + '.json');
        if (!file || !/^[a-f0-9]{40}$/.test(file.sha)) throw Error('Missing file');
        if (versions[key] === file.sha) return;
        const text = await get('https://raw.githubusercontent.com/' + repo + (key === 'catalog' ? '/ios-catalog/' : '/main/') + file.path + '?v=' + file.sha);
        const bytes = new TextEncoder().encode(text);
        if (bytes.length !== file.size) throw Error('Incomplete download');
        if (window.crypto?.subtle) {
            const blob = new TextEncoder().encode('blob ' + bytes.length + '\0' + text);
            const digest = await crypto.subtle.digest('SHA-1', blob);
            const sha = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,'0')).join('');
            if (sha !== file.sha) throw Error('Version mismatch');
        }
        parse(key, text);
        await bridge(key).postMessage(file.sha + '\n' + text);
        versions[key] = file.sha;
        notice.hidden = false;
    }

    let loaded = 0, busy = false;
    const notice = document.createElement('button');
    notice.hidden = true;
    notice.textContent = 'Dictionary updated · Reload to apply';
    notice.onclick = () => location.reload();
    document.addEventListener('DOMContentLoaded', () => document.querySelector('.app-header').after(notice));
    async function check() {
        if (busy || loaded !== 3 || document.hidden || !navigator.onLine) return;
        busy = true;
        try {
            const {tree} = JSON.parse(await get('https://api.github.com/repos/' + repo + '/git/trees/main'));
            const results=await Promise.allSettled([
                update('words',tree),update('characters',tree),
                get('https://api.github.com/repos/'+repo+'/git/trees/ios-catalog')
                    .then(s=>update('catalog',JSON.parse(s).tree))
            ]);
            if(results.some(r=>r.status!=='fulfilled'))return false;
            try{localStorage.setItem('kd-sync',JSON.stringify(Date.now()))}catch{}
            return true;
        } catch (_) { return false; }
        finally { busy = false; }
    }
    return {load,check};
})();
