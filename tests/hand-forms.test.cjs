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

test('hand matching uses mini letters before element and leaves equal readings open',()=>{
    const units=[
        {id:'a',attribute:'天',hiragana:'そぞ'},
        {id:'b',attribute:'天',hiragana:'そさしじすせ'},
        {id:'c',attribute:'火',hiragana:'そぞ'}
    ];
    const pick=hint=>matchHand(['そ'],units,[hint]).ids[0];
    assert.equal(pick({element:'火',line:'そさしじすせ'}),'b');
    assert.equal(pick({element:'天'}),'');
    assert.equal(pick({element:'天',line:'さしじす'}),'b');
    assert.equal(pick({element:'水',line:'ぬ'}),'');
    assert.equal(pick({line:'そぞ'}),'');
    assert.equal(matchHand(['そし'],units,[{element:'火'}]).ids[0],'b');
});
test('two matching main kana can be separated by colour without reusing a unit',()=>{
    const units=[{id:'1',attribute:'木',hiragana:'けい'},{id:'2',attribute:'水',hiragana:'けい'}];
    assert.deepEqual(matchHand(['け','け'],units,[{element:'水'},{element:'木'}]).ids,['2','1']);
    assert.deepEqual(matchHand(['け','け'],units,[{element:'木'},{element:'木'}]).ids,['','']);
});

test('board guesses require element and kana, reserve distinct units and allow previous-hand tie breaks',()=>{
    const pool=[{id:'a',attribute:'天',hiragana:'そさ'},{id:'b',attribute:'天',hiragana:'そぞ'},{id:'c',attribute:'火',hiragana:'そぞ'}];
    const guess=(letters,element,previous=[])=>matchHand(letters,pool,letters.map(()=>({element,previous}))).ids;
    assert.deepEqual(guess(['そ'],'天'),['']);
    assert.deepEqual(guess(['そ'],'天',['a']),['a']);
    assert.deepEqual(guess(['そ','さ'],'天'),['b','a']);
    assert.deepEqual(guess(['そ','そ'],'火'),['','']);
    assert.deepEqual(guess(['そ'],'火',['a']),['c']);
    assert.deepEqual(guess(['そ'],'水'),['']);
    assert.deepEqual(guess(['さ'],''),['']);
});

test('mini letters identify changed, missing and misread large kana',()=>{
    const deck=[{id:'a',hiragana:'そさしじすせ',attribute:'天'},{id:'b',hiragana:'しそ',attribute:'冥'}];
    for(const c of ['し','さ','そ','','ぬ']){
        assert.equal(matchHand([c],deck,[{element:'冥',line:'そさしじすせ'}]).ids[0],'a');
    }
    assert.equal(matchHand(['し'],deck).ids[0],'');
    assert.equal(matchHand([''],deck,[{line:'そさ'}]).ids[0],'');
    assert.equal(matchHand(['し','さ'],deck,[{line:'そさしじすせ'}]).ids[0],'a');
    assert.deepEqual(matchHand(['','し'],deck,[{line:'そさしじすせ',skip:true},{line:'しそ'}]).ids,['','b']);
});
