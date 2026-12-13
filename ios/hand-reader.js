// Rank complete assignments, then autofill only slots shared by all best matches.
function matchHand(readings,deck){
    const options=readings.map(reading=>deck.flatMap((unit,i)=>{
        if(!reading||![...reading].every(c=>unit.hiragana.includes(c)))return [];
        return [{i,score:100+(unit.hiragana.startsWith(reading[0])?4:0)+
            (unit.hiragana===reading?2:0)}];
    }));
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
