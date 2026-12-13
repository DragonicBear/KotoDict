// A full line can contain repeated kana (e.g. けいうけいう) absent from the
// deduplicated playable alphabet. Partial OCR earns credit for adjacent pairs.
function lineScore(unit,line){
    if(!line||line.length<2)return 0;
    const full=unit.chars?.map(x=>x.val).join('');
    if(line===unit.hiragana||line===full)return 16;
    const pairs=new Set([...line].slice(1).map((c,i)=>line[i]+c));
    const hits=[...pairs].filter(pair=>unit.hiragana.includes(pair)||full?.includes(pair)).length;
    const letters=new Set([...line].filter(c=>unit.hiragana.includes(c)));
    return hits||letters.size>=3?Math.min(15,hits*2+letters.size):0;
}
// Keep reliable mini-letter matches ahead of filling extra slots from the
// large kana. The selected large letter can be any of a unit's readings.
function matchHand(readings,deck,hints=[]){
    const options=readings.map((reading,slot)=>deck.flatMap((unit,i)=>{
        const {element,line,previous,edited,skip}=hints[slot]||{};
        if(skip)return [];
        const main=!!reading&&[...reading].every(c=>unit.hiragana.includes(c));
        if(previous){
            if(!main||!element||unit.attribute!==element)return [];
            return [{i,score:10000+10*Number(previous.includes(unit.id))+Number(unit.hiragana.startsWith(reading[0]))}];
        }
        const mini=lineScore(unit,line);
        const exact=mini===16;
        const strong=mini>=6;
        // Never let a weak fragment alone identify a unit. A manually
        // corrected large reading remains a constraint, even for an exact arc.
        if(!main&&(edited||reading.length>1||!strong))return [];
        const color=element&&unit.attribute===element;
        // Each priority outweighs the combined lower priorities across A–D.
        const score=(exact?250000:0)+(strong?50000:0)+10000+
            mini*100+(color?10:0)+Number(main);
        return [{i,score}];
    }).sort((a,b)=>b.score-a.score));
    let best=-1,consensus=[];
    const row=[];
    function visit(pos,used,score){
        if(pos===readings.length){
            if(score>best){best=score;consensus=row.slice()}
            else if(score===best)row.forEach((id,i)=>{if(consensus[i]!==id)consensus[i]=''});
            return;
        }
        row[pos]='';visit(pos+1,used,score);
        for(const choice of options[pos]){
            const bit=1<<choice.i;
            if(used&bit)continue;
            row[pos]=deck[choice.i].id;
            visit(pos+1,used|bit,score+choice.score);
        }
    }
    visit(0,0,0);
    return {ids:consensus,candidates:options.map(list=>list.map(x=>deck[x.i].id))};
}
if(typeof module!=='undefined')module.exports=matchHand;
