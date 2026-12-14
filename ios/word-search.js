// Packaged inside the dictionary closure by build.py.
const searchKey='kd-word-search';
const patternInput=document.getElementById('textSearch');
const sortInput=document.getElementById('sortSelect');
const filters=document.getElementById('filtersSection');
const lengths=Array.from(document.querySelectorAll('input[name="chars"]'));
const useDeck=document.getElementById('useDeck');
const deckHint=document.getElementById('deckHint');
let deckUnits=[],searchTimer;

function updateWordDeck(roster,t){
    deckUnits=roster.map(unit=>({chars:BattleEngine.plays(unit,'',{}).map(play=>play.c)}));
    document.getElementById('deckLabel').textContent=t('Use current deck','現在のデッキを使う')+' · '+deckUnits.length+'/12';
    deckHint.textContent=deckUnits.length
        ?t('Each unit fills one dash. Without dashes, the deck must cover the whole word.',
           '「-」1つにつき1体を使います。「-」がない場合はすべての文字をデッキで作ります。')
        :t('Add units or load a preset in Deck.','デッキでキャラを追加するか、保存したデッキを読み込んでください。');
    if(useDeck.checked)scheduleSearch();
}

function persistAppState(){
    try{
        localStorage.setItem(searchKey,JSON.stringify({
            useDeck:useDeck.checked,pattern:patternInput.value,sort:sortInput.value,lengths:lengths.filter(x=>x.checked).map(x=>x.value),
            themes:[...selectedThemes],themeQuery:themeSearchInput.value,open:filters.open
        }));
    }catch{
        const status=document.getElementById('appStateStatus');
        status.textContent='Search preferences could not be saved.';
        status.hidden=false;
    }
}

function init(){
    themeToggleBtn=document.getElementById('themeToggleBtn');
    themeDropdown=document.getElementById('themeDropdown');
    themeSearchInput=document.getElementById('themeSearchInput');
    themeOptionsList=document.getElementById('themeOptionsList');
    themeCount=document.getElementById('themeCount');
    const themes=getAllThemes();
    populateThemeChecklist();
    try{
        const saved=JSON.parse(localStorage.getItem(searchKey)??localStorage.getItem('kotodict-app-state-v1'));
        if(saved){
            useDeck.checked=saved.useDeck===true;
            if(typeof saved.pattern==='string')patternInput.value=saved.pattern;
            if([...sortInput.options].some(x=>x.value===saved.sort))sortInput.value=saved.sort;
            lengths.forEach(x=>x.checked=!!saved.lengths?.includes(x.value));
            selectedThemes=new Set(themes.filter(t=>saved.themes?.includes(t)));
            if(typeof saved.themeQuery==='string')themeSearchInput.value=saved.themeQuery;
            filters.open=!!(saved.open??saved.sections?.[3]);
        }
    }catch{}
    updateThemeUI();
    themeToggleBtn.onclick=()=>{
        if(themeDropdown.classList.toggle('open')){
            filterThemeOptions(themeSearchInput.value);
            themeSearchInput.focus();
        }
    };
    themeSearchInput.oninput=()=>{filterThemeOptions(themeSearchInput.value);persistAppState()};
    for(const id of ['themeSelectAll','themeClearAll']){
        document.getElementById(id).onclick=()=>{
            selectedThemes=new Set(id==='themeSelectAll'?themes:[]);
            updateThemeUI();scheduleSearch();
        };
    }
    document.addEventListener('click',e=>{
        if(!e.target.closest('#themeChecklistContainer'))themeDropdown.classList.remove('open');
    });
    filters.ontoggle=persistAppState;
    lengths.forEach(x=>x.onchange=()=>scheduleSearch());
    useDeck.onchange=()=>scheduleSearch();
    sortInput.onchange=()=>scheduleSearch();
    patternInput.oninput=()=>scheduleSearch(150);
    patternInput.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)patternInput.blur()};
    document.getElementById('clearBtn').onclick=()=>{
        patternInput.value='';
        patternInput.focus();
        scheduleSearch();
    };
    createPatternHistory({input:patternInput,normalize:normalizeKanaInput,onSelect:()=>scheduleSearch()});
    scheduleSearch();
}
function scheduleSearch(delay=0){
    persistAppState();
    clearTimeout(searchTimer);
    searchTimer=setTimeout(searchWords,delay);
}
function searchWords(){
    const count=document.getElementById('resultCount'),list=document.getElementById('resultList');
    const pattern=normalizeKanaInput(patternInput.value.trim(),true);
    const exact=/^(?:".*"|“.*”)$/.test(pattern);
    const query=exact?pattern.slice(1,-1):pattern;
    const wildcard=query.includes('-');
    const letters=wildcard?[...query]:null;
    const sizes=lengths.filter(x=>x.checked).map(x=>Number(x.value));
    const themes=[...selectedThemes];
    list.replaceChildren();
    deckHint.hidden=!useDeck.checked;
    if(useDeck.checked&&!deckUnits.length){
        count.textContent='';
        return;
    }
    const countMatches=useDeck.checked?createUnitCounter(deckUnits):null;
    const fixed=new Set();
    if(countMatches&&wildcard){
        for(let i=0;i<query.length;i++)if(query[i]!=='-')fixed.add(i);
    }
    if(!countMatches&&!pattern&&!sizes.length&&!themes.length){
        count.textContent=`Waiting for input... (${d.length} words)`;
        return;
    }
    const sort=sortInput.value;
    const buckets=new Map();
    let total=0;
    for(const w of d){
        const word=w.word;
        if(sizes.length&&!sizes.includes(word.length))continue;
        if(wildcard){
            if(word.length!==query.length||!letters.every((c,i)=>c==='-'||word[i]===c))continue;
        }else if(exact?word!==query:!word.includes(query))continue;
        if(themes.length&&!wordMatchesThemes(word,themes))continue;
        if(countMatches){
            const needed=word.length-fixed.size;
            if(needed>deckUnits.length||countMatches(word,fixed,needed)!==needed)continue;
        }
        const rank=sort.startsWith('combo')?w.combo:word.length;
        if(!buckets.has(rank))buckets.set(rank,[]);
        const bucket=buckets.get(rank);
        if(bucket.length<300)bucket.push(w);
        total++;
    }
    count.textContent=total?`Found ${total} words${total>300?' (Showing first 300)':''}`:'No matches found';
    const direction=sort.endsWith('desc')?-1:1;
    const results=[...buckets.keys()].sort((a,b)=>direction*(a-b)).flatMap(key=>buckets.get(key)).slice(0,300);
    const element=(parent,cls,text)=>{
        const el=document.createElement('div');
        el.className=cls;el.textContent=text;parent.append(el);return el;
    };
    for(const w of results){
        const item=document.createElement('button');
        item.className='result-item';
        item.onclick=()=>swp(w.word);
        const display=w.displays[0]||w.word;
        element(item,'result-word',display===w.word?display:display+' ('+w.word+')');
        element(item,'result-info',w.word.length+' chars · Combo: '+w.combo);
        if(w.themes.length)element(item,'result-themes','Theme: '+w.themes.join(', '));
        list.append(item);
    }
}
