const DeckTools=(()=>{
    const title=slug=>slug.split('_').map(word=>word.charAt(0).toUpperCase()+word.slice(1)).join(' ');
    function savePreset(decks,name,ids,replace=-1) {
        name=name.trim();
        if(!name || !ids.length || ids.length>12 || new Set(ids).size!==ids.length) return null;
        if(decks.some((deck,i)=>i!==replace&&deck.name.toLowerCase()===name.toLowerCase()))return null;
        const copy=decks.slice();
        copy[replace<0?copy.length:replace]={name,ids:ids.slice()};
        return copy;
    }
    const raidCombo=unit=>unit?.traits?.some(line=>line.includes('大討伐の時、コンボ＋'));
    function passiveBonus(unit,team,raid=false){
        if(!unit.passiveCombo)return 0;
        let total=0;
        for(const line of unit.traits||[]){
            if(!raid&&line.includes('大討伐の時、'))continue;
            const match=line.replace('大討伐の時、','').normalize('NFKC').replace(/\s/g,'').match(/^(?:\(\d+\))?(?:デッキ内に「([^」]+)」がいる時、)?コンボ\+(\d+)$/);
            if(!match)continue;
            if(!match[1]||team.some(u=>u.group_jp?.includes(match[1])))total+=Number(match[2]);
        }
        return Math.min(total,unit.passiveCombo);
    }
    function exSummary(team) {
        const groups=new Map(),unknown=[];
        let total=0,providers=0;
        for(const unit of team){
            if(!Array.isArray(unit.ex)){unknown.push(unit.name);continue}
            if(unit.ex.length) providers++;
            for(const skill of unit.ex){
                const type=skill.kind==='全ギミック対応'?'全ギミック付与':skill.kind||skill.name;
                if(!groups.has(type))groups.set(type,[]);
                groups.get(type).push({unit,skill});
                total++;
            }
        }
        return {total,providers,groups,unknown};
    }
    const labels={'サーチ':'Search','ドロー操作':'Draw Control','全文字付与':'All Letters','再行動':'Act Again',
        '全ギミック付与':'Grant All Guards','全ギミック対応':'Grant All Guards'};
    const exName=(name,jp)=>jp?name:labels[name]||name;
    return {title,raidCombo,passiveBonus,savePreset,exSummary,exName};
})();
if(typeof module!=='undefined')module.exports=DeckTools;
