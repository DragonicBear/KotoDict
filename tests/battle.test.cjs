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
const opts={board:['','い','か','い','み','み','み'],hand:[unit],tiles:[],rank:'overall',weakness:'地名',find,map:dictionary,cancel:()=>false};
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
test('fixed-only words do not count',async()=>{
    const [best]=await solve(opts);
    assert.equal(best.text,'あいかいみみみ');
    assert.equal(best.score.combo,2);
    assert.equal(best.score.sugo,1);
    assert.equal(best.score.weak,1);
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
    assert.equal((await run('super_change')).length,0);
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
test('wall permits endpoint hits and blocks crossing even with a breaker',async()=>{
    const hand=[{hiragana:'あ',gimmick_en:['super_wall']}];
    const tiles=['','wall'];
    const [move]=await solve({...opts,hand,tiles});
    assert.deepEqual(move.words.map(w=>w.word),['あい']);
    assert.deepEqual(move.hits[0].via,[0]);
    const [plain]=await solve({...opts,tiles,hand:[{hiragana:'あ'}]});
    assert.deepEqual(plain.words.map(w=>w.word),['あい']);
    assert.equal(plain.score.hit,0);
    assert.equal(plain.score.combo,1);
    assert.equal(missing(opts.board,['あ'],find,tiles)[0].words.length,1);
});
test('unreachable walls allow independent words in hand and indexed deck searches',async()=>{
    const hand=[{id:'a',hiragana:'あ'},{id:'b',hiragana:'か',gimmick_en:['wall']}];
    const board=['','い','み','み','み','','い'];
    const tiles=['','','','wall','','','wall'];
    for(const extra of [[],[null,null,null]]){
        const [move]=await solve({...opts,board,tiles,hand:[...hand,...extra],pins:[{id:'a',c:'あ'}]});
        assert.deepEqual(move.words.map(w=>w.word).sort(),['あい','かい']);
        assert.deepEqual(move.hits,[{pos:6,kind:'wall',via:[5],count:1}]);
        assert.equal(move.score.combo,2);
        assert.equal(move.score.hit,1);
    }
});
test('a crossing-only word is still illegal and a wall cannot bypass a required shield',async()=>{
    const map=new Map([['あいかい',[]]]);
    const hand=[{hiragana:'あ',gimmick_en:['wall']}];
    for(const extra of [[],[null,null,null,null]]){
        assert.deepEqual(await solve({...opts,map,find:s=>find(s).filter(w=>map.has(w.word)),
            hand:[...hand,...extra],tiles:['','wall']}),[]);
    }
    assert.deepEqual(await solve({...opts,hand,tiles:['','shield','','','wall']}),[]);
});
test('fixed blocks require an adjacent breaker in a shared word',async()=>{
    for(const g of ['shield','healing','freezing','smash']){
        const hand=[{hiragana:'あ',gimmick_en:[g]}];
        const [move]=await solve({...opts,hand,tiles:['',g]});
        assert.equal(move.hits[0].count,2);
        assert.deepEqual(await solve({...opts,hand,tiles:['','',g]}),[]);
        assert.deepEqual(await solve({...opts,tiles:['',g]}),[]);
        assert.deepEqual(await solve({...opts,hand,tiles:[g]}),[]);
    }
});
test('full deck searches all twelve slots and identifies off-hand cards',async()=>{
    const hand=Array.from({length:11},()=>({hiragana:'め'})).concat(unit);
    const [best]=await solve({...opts,hand,tiles:['copy']});
    assert.deepEqual(best.slots,[11]);
    assert.deepEqual(await solve({...opts,hand:hand.slice(0,4),tiles:['copy']}),[]);
});
test('shock requires all participants, needle only neighbors, laser the first guard',async()=>{
    const board=['','い','か','','み','み','み'];
    for(const g of ['needle','shock','laserBoth']){
        const hand=[{hiragana:'あ',gimmick_en:[g==='laserBoth'?'laser':g]},{hiragana:'い'}];
        const moves=await solve({...opts,board,hand,tiles:['',g]});
        assert.equal(moves.length,g==='needle'?1:0);
    }
});
test('deck index and direct enumeration agree on disjoint openings and repeated choices',async()=>{
    const hand=[unit,{hiragana:'いい'},{hiragana:'かあ'},{hiragana:'あか'}];
    const board=['','い','','い','','み','み'];
    for(const rank of ['overall','sugo','combo','weak','longest','hit']){
        const small=await solve({...opts,hand,rank,board});
        const indexed=await solve({...opts,hand:[...hand,null],rank,board});
        const summary=rows=>rows.map(r=>[r.text,r.slots,r.score]);
        assert.deepEqual(summary(indexed),summary(small));
    }
});
test('hand count wins across boards and interchangeable units under every rank',async()=>{
    const hand=[{...unit,comboBonus:3},{hiragana:'か',handSlot:3},null,null,null];
    for(const rank of ['overall','sugo','combo','weak','longest','hit']){
        const [first,second]=await solve({...opts,hand,rank});
        assert.deepEqual(first.slots,[1]);
        assert.equal(first.score.fromHand,1);
        assert.equal(second.score.fromHand,0);
        assert.ok(first.score.combo<second.score.combo);
    }
});
test('bonus applies once per participating card and unlocks another card’s combo trigger',async()=>{
    const board=['','い','','い','み','み',''];
    const hand=[{hiragana:'あ',conditions:['6コンボ以上']},{hiragana:'か',comboBonus:2},{hiragana:'む',comboBonus:3}];
    const [best]=await solve({...opts,board,hand});
    assert.equal(best.words.length,4);
    assert.equal(best.score.combo,6);
    assert.equal(best.skills[0],'6コンボ以上');
});
test('themes are unique and belong only to words spanning the placed letter',()=>{
    const {themesAt}=require('../ios/engine');
    const map=new Map([...dictionary,['かい',['鳥','海']]]);
    const words=find('あいかいみみみ');
    assert.deepEqual(themesAt(words,0,map),['鳥','地名']);
    assert.deepEqual(themesAt(words,2,map),['地名','鳥','海']);
    assert.deepEqual(themesAt(words,5,map),[]);
});
test('a hand-heavy spelling found after the result cutoff still wins',async()=>{
    const letters='あいうえおかきくけこ';
    const board=['','','み','み','み','み','み'];
    const map=new Map([...letters].flatMap(a=>[...letters].map(b=>[a+b,[]])));
    const hand=[...letters].map((hiragana,i)=>({hiragana,handSlot:i>=8?i-8:-1,comboBonus:i<8?2:0}));
    const results=await solve({...opts,map,board,hand});
    assert.equal(results.length,15);
    assert.deepEqual(results.slice(0,2).map(m=>m.score.fromHand),[2,2]);
    assert.ok(results.slice(2).every(m=>m.score.fromHand===1));
});
test('All Letters selects the native Copy guard and cannot grant protection too',async()=>{
    const hand=[{hiragana:'む'},{hiragana:'め',gimmick_en:['copy']}];
    const params={...opts,tiles:['copy'],hand,ex:{letters:true}};
    const [move]=await solve(params);
    assert.deepEqual(move.ex,{kind:'letters',pos:0});
    assert.deepEqual(move.slots,[1]);
    assert.deepEqual(await solve({...params,hand:hand.slice(0,1),ex:{letters:true,guard:true}}),[]);
    assert.deepEqual(await solve({...params,ex:{}}),[]);
});
test('grant guards protects one unit, including adjacent breakers, without changing its kana',async()=>{
    const hand=[{hiragana:'あ'},{hiragana:'か'}],ex={guard:true};
    const [move]=await solve({...opts,tiles:['change','shield'],hand,ex});
    assert.deepEqual(move.ex,{kind:'guard',pos:0});
    assert.equal(move.score.hit,3);
    const [block]=await solve({...opts,tiles:['','shield'],hand,ex});
    assert.equal(block.ex.kind,'guard');
    const board=['','い','','い','み','み','み'];
    assert.deepEqual(await solve({...opts,board,tiles:['change','','copy'],hand,ex}),[]);
    assert.deepEqual(await solve({...opts,board,hand:[{hiragana:'め'},{hiragana:'む'}],ex:{letters:true},map:new Map([['あいかい',[]]])}),[]);
});
test('natural solutions win ties and a revealed Search candidate cannot also use a guard EX',async()=>{
    const hand=[{hiragana:'あ',searchOnly:true},{hiragana:'む'}];
    const ex={search:true,guard:true};
    assert.equal((await solve({...opts,hand,ex}))[0].ex.kind,'search');
    assert.deepEqual(await solve({...opts,hand,ex,tiles:['copy']}),[]);
    assert.equal((await solve({...opts,ex:{letters:true,guard:true}}))[0].ex,null);
});
test('trial pins keep exact units, bonuses, and word triggers even on a completed board',async()=>{
    const hand=[{...unit,id:'a',comboBonus:2},{...unit,id:'b'}];
    const board=['','い','','い','み','み','み'];
    const pins=[{id:'b',c:'あ'}];
    const [best]=await solve({...opts,hand,board,pins});
    assert.deepEqual(best.slots,[1,0]);
    assert.equal(best.score.combo,6);
    assert.equal(best.skills[0],'テーマ「鳥」');
    pins[2]={id:'a',c:'か'};
    assert.deepEqual(await solve({...opts,hand,board,pins}),[best]);
    pins[2]={id:'b',c:'か'};
    assert.deepEqual(await solve({...opts,hand,board,pins}),[]);
});
test('a trial consumes at most one EX and respects wall boundaries',async()=>{
    const {partialWords,plays}=require('../ios/engine');
    const board=['','い','','い','み','み','み'],hand=[{id:'a',hiragana:'あ'},{id:'b',hiragana:'む'}];
    const pins=[{id:'a',c:'あ'},null,{id:'b',c:'か'}],ex={letters:true,guard:true};
    assert.equal(partialWords(board,['','wall'],pins,find).length,3);
    assert.equal(partialWords(board,[],pins.slice(0,1),find).length,1);
    assert.equal((await solve({...opts,board,hand,pins,ex}))[0].ex.kind,'letters');
    assert.deepEqual(await solve({...opts,board,hand,pins,ex,tiles:['copy']}),[]);
    assert.deepEqual(plays(hand[0],'copy',ex,['か']),[{c:'あ',kind:'guard'}]);
});

test('a confirmed screenshot play keeps its changed kana and bonus without reusing the unit',async()=>{
    const board=['','い','','い','み','み','み'];
    const hand=[{...unit,id:'played',hiragana:'む',comboBonus:2,handSlot:-2},{...unit,id:'next',handSlot:0}];
    const pins=[{id:'played',c:'あ',observed:true}];
    const [best]=await solve({...opts,board,hand,pins});
    assert.deepEqual(best.slots,[0,1]);
    assert.equal(best.score.combo,6);
    assert.equal(best.score.fromHand,1);
    assert.equal(best.ex,null);
    assert.deepEqual(await solve({...opts,board,hand,pins:[{...pins[0],observed:false}]}),[]);
});

test('equal combos prefer the longest word with all Sugowaza active',async()=>{
    const run=(rank,condition,weakness='')=>solve({...opts,rank,weakness,
        hand:[{hiragana:'あか',conditions:[condition]}],
        find:text=>[text[0]==='あ'?'あい':'かいかい'].map(word=>({word,start:0,end:word.length-1,length:word.length}))
    });
    for(const rank of ['overall','combo']){
        const moves=await run(rank,'2文字以上');
        assert.deepEqual(moves.map(m=>m.score.longest),[4,2]);
        const [short]=await run(rank,'テーマ「鳥」');
        assert.equal(short.score.longest,2);
        assert.equal(short.score.sugo,1);
    }
    assert.equal((await run('combo','2文字以上','鳥'))[0].score.longest,4);
    assert.equal((await run('overall','2文字以上','鳥'))[0].score.longest,2);
});

test('Must Include selects the exact card before choosing the best assignment for a spelling',async()=>{
    const hand=[{...unit,id:'held',handSlot:0,comboBonus:5},null,null,null,{...unit,id:'reserve'}];
    const moves=await solve({...opts,hand,mustInclude:['reserve']});
    assert.ok(moves.length);
    assert.ok(moves.every(m=>m.slots[0]===4));
    assert.deepEqual(await solve({...opts,hand,mustInclude:['missing']}),[]);
    assert.deepEqual(await solve({...opts,hand,mustInclude:['reserve','held']}),[]);
});
test('Must Include allows any tile, counts pins once and preserves guards and EX limits',async()=>{
    const board=['','い','','い','み','み','み'];
    const hand=[{id:'a',hiragana:'あ',handSlot:0},{id:'b',hiragana:'か',handSlot:1},
        {id:'c',hiragana:'あ',handSlot:2},{id:'d',hiragana:'か',handSlot:3}];
    const run=extra=>solve({...opts,board,hand,mustInclude:['c','d'],...extra});
    const moves=await run({});
    assert.ok(moves.length);
    assert.ok(moves.every(m=>m.slots.includes(2)&&m.slots.includes(3)));
    const pins=[{id:'c',c:'あ'}];
    assert.deepEqual((await run({pins}))[0].slots,[2,3]);
    assert.deepEqual(await run({pins:[{id:'a',c:'あ'}]}),[]);
    assert.deepEqual(await run({tiles:['copy']}),[]);
    assert.ok((await run({tiles:['copy'],ex:{guard:true}})).length);
    assert.deepEqual(await run({tiles:['copy','','change'],ex:{guard:true}}),[]);
    const partial=await run({mustInclude:['d']});
    assert.ok(partial.length&&partial.every(m=>m.slots.includes(3)));
});
