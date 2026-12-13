// Only link an explicit Mode Shift target to a unique catalog name.
function formIndex(units){
    const names=new Map(),groups=new Map();
    for(const u of units){
        if(u.fullName)names.set(u.fullName,names.has(u.fullName)?null:u);
        groups.set(u.id,[u]);
    }
    for(const u of units)for(const name of u.shiftNames||[]){
        const target=names.get(name);
        if(!target||groups.get(target.id)===groups.get(u.id))continue;
        const group=[...groups.get(u.id),...groups.get(target.id)].sort((a,b)=>Number(a.id)-Number(b.id));
        for(const member of group)groups.set(member.id,group);
    }
    return groups;
}
if(typeof module!=='undefined')module.exports=formIndex;
