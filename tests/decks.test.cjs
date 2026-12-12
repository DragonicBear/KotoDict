const {test}=require('node:test');
const assert=require('node:assert/strict');
const {savePreset,title,exSummary,starters}=require('../ios/decks');
const {guards}=require('../ios/engine');
const catalog=new Map(require('../ios/catalog.json').map(u=>[u.id,u]));

test('starter decks contain 12 unique units with matching gimmick coverage',()=>{
    for(const starter of starters) {
        const team=starter.ids.map(id=>catalog.get(id));
        assert.equal(new Set(team).size,12);
        assert.equal(team.length,12);
        assert.ok(team.every(u=>guards(u,starter.guard)));
        assert.ok(exSummary(team).total>0);
    }
});
test('roster snapshots keep order and guard against duplicate names, empty and overfilled decks',()=>{
    const roster=['1','2'];
    const saved=savePreset([],' First ',roster);
    roster.reverse();
    assert.deepEqual(saved[0],{name:'First',ids:['1','2']});
    assert.equal(savePreset(saved,'FIRST',roster),null);
    assert.equal(savePreset(saved,'   ',roster),null);
    assert.equal(savePreset(saved,'Second',[]),null);
    assert.equal(savePreset(saved,'Second',['1','1']),null);
    assert.equal(savePreset(saved,'Second',Array.from({length:13},(_,i)=>String(i))),null);
    const updated=savePreset(saved,'Edited',roster,0);
    assert.deepEqual(updated,[{name:'Edited',ids:['2','1']}]);
    assert.equal(saved[0].name,'First');
});
test('EX totals count each source, group matching types, and distinguish unknowns',()=>{
    const ex=[{kind:'サーチ',name:'a'},{kind:'再行動',name:'b'}];
    const result=exSummary([{name:'a',ex},{name:'b',ex:[ex[0]]},{name:'c',ex:[]},{name:'d'}]);
    assert.equal(result.total,3);
    assert.equal(result.providers,2);
    assert.equal(result.groups.size,2);
    assert.deepEqual(result.groups.get('サーチ').map(x=>x.unit.name),['a','b']);
    assert.deepEqual(result.unknown,['d']);
});
test('English ability names are capitalized consistently',()=>{
    assert.equal(title('super_landmine'),'Super Landmine');
    assert.equal(title('copy'),'Copy');
});
