const {test}=require('node:test');
const assert=require('node:assert/strict');
const questIndex=require('../ios/recommendations');
const kana=require('../vendor/wanakana.min.js').toHiragana;
const catalog=require('../ios/catalog.json');
const index=questIndex(catalog,kana,en=>en);

test('quest names resolve in Japanese, kana, romaji and numbered floors',()=>{
    for(const query of ['ねいろ','ネイロ','neiro','NEIRO','ﾈｲﾛ']){
        assert.deepEqual(index.search(query).map(q=>q.id),['neiro']);
    }
    assert.deepEqual(index.search('熾練２１').map(q=>q.id),['shiren-21']);
    assert.ok(index.search('しれん').some(q=>q.id==='shiren-21'));
    assert.equal(index.search('unknown quest').length,0);
});
test('recommendations retain separate roles and the specific form',()=>{
    const source=catalog.find(u=>u.quests.includes('neiro-leader')&&u.quests.includes('neiro-sub'));
    const entries=index.entries.get(source.id).filter(q=>q.id==='neiro');
    assert.deepEqual(entries.map(x=>x.title).sort(),['Leader','Sub']);
    assert.equal(entries[0].unit.id,source.id);
    assert.equal(index.search('neiro')[0].roles.get('jujutsu'),'Jujutsu Kaisen deck');
    assert.ok(index.choices.every(q=>q.name!==q.id));
});
test('new quests can be found by slug while their Japanese label is pending',()=>{
    const live=questIndex([{id:'1',quests:['new-quest-sub']},{id:'2'}],kana,en=>en);
    assert.equal(live.search('new quest')[0].name,'new-quest');
    assert.deepEqual(live.entries.get('2'),[]);
});
