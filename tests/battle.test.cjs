const {test}=require('node:test');
const assert=require('node:assert/strict');
const {solve,activation,guards,missing}=require('../ios/engine');
const dictionary=new Map([['あい',['鳥']],['いい',[]],['かい',[]],['いかい',[]],['あいかい',['地名']]]);
function find(board){
    const words=[];
    for(let i=0;i<board.length;i++)for(let j=i+2;j<=board.length;j++){
        const word=board.slice(i,j);
        if(dictionary.has(word))words.push({word,start:i,end:j-1,length:word.length});
    }
    return words;
}
const unit={hiragana:'あか',conditions:['文字「か」「あ」で始まる + 4文字以上','テーマ「鳥」'],gimmick_en:['super_copy']};
const opts={board:['','い','か','い','み','み','み'],hand:[unit],tiles:[],played:[],rank:'overall',weakness:'地名',find,map:dictionary,cancel:()=>false};
test('conditions must apply to the unit position and a single qualifying word',()=>{
    const words=find('あいかいみみみ');
    assert.equal(activation(unit,words,0,dictionary),unit.conditions[1]);
    assert.equal(activation(unit,words,2,dictionary),false);
    assert.equal(activation({...unit,conditions:unit.conditions.slice(0,1)},words,0,dictionary),unit.conditions[0]);
    assert.equal(activation({conditions:['文字「い」で終わる + 4文字以上']},words,3,dictionary),'文字「い」で終わる + 4文字以上');
    assert.equal(activation({conditions:['文字「い」で終わる + 4文字以上']},words,1,dictionary),false);
});
test('alternative triggers, combo threshold and unknown blessings',()=>{
    const words=find('あいかいみみみ');
    const run=(...conditions)=>activation({conditions},words,1,dictionary);
    assert.equal(run('5文字以上','2文字以上 + 4コンボ以上'),'2文字以上 + 4コンボ以上');
    assert.equal(run('2文字以上 + 5コンボ以上'),false);
    assert.equal(run('2文字以上※祝福で解放(pt:200)'),null);
    assert.equal(run('特殊条件','4文字以上'),'4文字以上');
    assert.equal(run(),null);
});
test('no fixed-only combos, but teammate words count',async()=>{
    const [best]=await solve(opts);
    assert.equal(best.text,'あいかいみみみ');
    assert.equal(best.score.combo,2);
    assert.equal(best.score.sugo,1);
    assert.equal(best.score.weak,1);
    const [coop]=await solve({...opts,played:[2]});
    assert.equal(coop.score.combo,4);
});
test('guards restrict placement and one hand slot cannot fill two tiles',async()=>{
    assert.equal(guards(unit,'copy'),true);
    assert.equal(guards(unit,'freezing'),false);
    assert.deepEqual(await solve({...opts,tiles:['change']}),[]);
    const board=['','い','','い','み','み','み'];
    assert.deepEqual(await solve({...opts,board}),[]);
    const moves=await solve({...opts,board,hand:[unit,{hiragana:'か'}],tiles:['copy']});
    assert.deepEqual(moves[0].slots,[0,1]);
    assert.equal(moves[0].score.hit,1);
});
test('missing-letter suggestions include only words touching the vacancy',()=>{
    const [first]=missing(opts.board,['あ','ま'],find);
    assert.equal(first.pos,0);
    assert.deepEqual(first.words.map(w=>w.word),['あい','あいかい']);
});
test('super change and copy kana require their matching tile type',async()=>{
    const card={hiragana:'あか',gimmick_en:['super_change','super_copy'],chars:[
        {val:'あ',unlock:'sboth'},{val:'か',unlock:'schange'}]};
    const run=tile=>solve({...opts,hand:[card],tiles:[tile]});
    assert.deepEqual(await run(''),[]);
    assert.equal((await run('copy')).length,1);
    assert.equal((await run('super_change')).length,2);
    assert.equal((await run('change')).length,2);
});
test('four hand cards with overlapping readings still preserve each individual slot and rank triggers',async()=>{
    const cards=[unit,{hiragana:'い'},{hiragana:'か'},{hiragana:'い'}];
    const moves=await solve({...opts,board:['','','','','み','み','み'],hand:cards,rank:'sugo'});
    assert.equal(moves[0].score.sugo,1);
    assert.equal(moves[0].text,'あいかいみみみ');
    assert.ok(moves.every(move=>new Set(move.slots).size===4));
    assert.ok(moves.length<=15);
});
