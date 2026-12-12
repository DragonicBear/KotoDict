// Older one-board presets are kept as the first board of their own quest.
const QuestBoards=(()=>{
    function snapshot(value){
        const board=value.board.slice();
        const tiles=board.map((c,i)=>{
            const g=(value.tiles?.[i]||'').replace(/^super_/,'');
            return BattleEngine.options(c).includes(g)?g:'';
        });
        return {board,tiles,weakness:value.weakness||''};
    }
    function migrate(presets){
        return presets.map(q=>({name:q.name,boards:(q.boards||[q]).map(snapshot)}));
    }
    function label(b){return b.board.map(c=>c||'·').join(' ')}
    return {snapshot,migrate,label};
})();
