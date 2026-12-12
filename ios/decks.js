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
                const type=skill.kind||skill.name;
                if(!groups.has(type))groups.set(type,[]);
                groups.get(type).push({unit,skill});
                total++;
            }
        }
        return {total,providers,groups,unknown};
    }
    const starters=[
        {name:'Fire · Copy',ja:'火 · コピー',guard:'copy',ids:'1627 1643 2001 2256 2802 2805 3652 3754 3755 3765 3822 3836'.split(' ')},
        {name:'Water · Change',ja:'水 · チェンジ',guard:'change',ids:'1820 1709 2769 3927 4160 4173 4387 4479 4565 4584 4596 4607'.split(' ')},
        {name:'Freezing',ja:'フリーズ',guard:'freezing',ids:'1827 2015 1681 1707 3052 3060 3684 3758 3759 3766 5139 5312'.split(' ')}
    ];
    const labels={'サーチ':'Search','ドロー操作':'Draw Control','全文字付与':'All Letters','再行動':'Act Again',
        '全ギミック付与':'Grant All Guards','全ギミック対応':'All Gimmicks'};
    const exName=(name,jp)=>jp?name:labels[name]||name;
    return {title,raidCombo,passiveBonus,savePreset,exSummary,starters,exName};
})();
if(typeof module!=='undefined')module.exports=DeckTools;
