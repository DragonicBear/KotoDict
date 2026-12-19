// DB recommendations are per form. Keep them independent of saved Battle boards.
function questIndex(units,kana,t){
    const labels=new Map(units.flatMap(u=>Object.entries(u.questLabels||{})));
    const roles=new Map([
        ['leader',t('Leader','リーダー')],['sub',t('Sub','サブ')],
        ['jujutsu',t('Jujutsu Kaisen deck','呪術廻戦デッキ')],
        ['rider',t('Kamen Rider deck','仮面ライダーデッキ')]
    ]);
    const quests=new Map(),entries=new Map();
    for(const unit of units){
        const list=[];
        for(const tag of new Set(unit.quests||[])){
            const split=tag.lastIndexOf('-');
            const id=split<0?tag:tag.slice(0,split);
            const role=split<0?'':tag.slice(split+1);
            const name=labels.get(id)||id;
            const title=roles.get(role)||labels.get(tag)||role;
            if(!quests.has(id))quests.set(id,{id,name,roles:new Map()});
            if(role)quests.get(id).roles.set(role,title);
            list.push({id,name,role,title,unit});
        }
        entries.set(unit.id,list);
    }
    const fold=s=>s.normalize('NFKC').toLowerCase().replace(/[\s・ー【】()_-]/g,'');
    const choices=[...quests.values()].sort((a,b)=>a.name.localeCompare(b.name,'ja',{numeric:true}));
    function search(query){
        const text=fold(query),reading=fold(kana(query));
        return choices.filter(({id,name})=>fold(id).includes(text)||fold(name).includes(text)||
            (reading&&(fold(kana(name)).includes(reading)||fold(kana(id)).includes(reading))));
    }
    return {choices,search,entries};
}
if(typeof module!=='undefined')module.exports=questIndex;
