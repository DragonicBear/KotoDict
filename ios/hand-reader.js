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
// Maximize distinct assignments, then element agreement, then sub-letter
// agreement. One higher-priority point outweighs all four lower-priority slots.
function matchHand(readings,deck,hints=[]){
    const options=readings.map((reading,slot)=>deck.flatMap((unit,i)=>{
        if(!reading||![...reading].every(c=>unit.hiragana.includes(c)))return [];
        const {element,line,previous}=hints[slot]||{};
        // On the board only a colour match can identify a placed unit.
        // Prior hand membership helps distinguish equal-element candidates.
        if(previous){
            if(!element||unit.attribute!==element)return [];
            return [{i,score:10000+10*Number(previous.includes(unit.id))+Number(unit.hiragana.startsWith(reading[0]))}];
        }
        const color=element&&unit.attribute===element?1:0;
        return [{i,score:10000+color*1000+lineScore(unit,line)*10+Number(unit.hiragana.startsWith(reading[0]))}];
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
