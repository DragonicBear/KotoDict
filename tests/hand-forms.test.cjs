const test=require('node:test');
const assert=require('node:assert/strict');
const matchHand=require('../ios/hand-reader');
const formIndex=require('../ios/forms');
const {exSummary,exName}=require('../ios/decks');
const deck=['そさ','つ','ち','と','そし'].map((hiragana,id)=>({id:String(id),hiragana}));

test('OCR resolves four distinct hand slots, retaining ties for review',()=>{
    assert.deepEqual(matchHand(['そ','つ','ち','と'],deck).ids,['','1','2','3']);
    assert.deepEqual(matchHand(['そし','つ','ち','と'],deck).ids,['4','1','2','3']);
    assert.deepEqual(matchHand(['そ','さ','つ','ぬ'],deck).ids,['4','0','1','']);
    assert.deepEqual(matchHand(['つ','つ','',''],deck).ids,['','','','']);
});
test('form groups require an unambiguous shift target',()=>{
    const rows=['A','B','C','C'].map((fullName,i)=>({id:String(i),fullName,shiftNames:['B','C','D','D'].slice(i,i+1)}));
    const index=formIndex(rows);
    assert.deepEqual(index.get('1'),rows.slice(0,2));
    assert.equal(index.get('2').length,1);
    assert.equal(index.get('3').length,1);
});
test('Muon and Nhelp share a guard category while retaining their skill text',()=>{
    const team=require('../ios/catalog.json').filter(u=>['1827','3554'].includes(u.id));
    const {groups}=exSummary(team);
    const list=groups.get('全ギミック付与');
    assert.equal(list.length,2);
    assert.notEqual(list[0].skill.name,list[1].skill.name);
    assert.equal(exName(list[0].skill.kind),exName(list[1].skill.kind));
});
