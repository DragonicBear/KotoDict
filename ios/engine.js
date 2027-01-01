// Pure battle rules. Unknown clauses never count as an activation.
const BattleEngine = (() => {
    const kana = /^[ぁ-ゖー]$/;
    function check(clause, word, pos, combo, themes) {
        const s = clause.normalize('NFKC').replace(/\s/g,'');
        let m;
        if ((m=s.match(/^(\d+)文字(以上|以内|以下|ちょうど)?$/))) {
            const n=Number(m[1]);
            return m[2]==='以上' ? word.length>=n : ['以内','以下'].includes(m[2]) ? word.length<=n : word.length===n;
        }
        if ((m=s.match(/^(\d+)コンボ以上$/))) return combo>=Number(m[1]);
        if ((m=s.match(/^文字((?:「[ぁ-ゖー]」)+)で(始まる|終わる)$/))) {
            const first=m[2]==='始まる';
            return (first ? word.start : word.end)===pos && m[1].includes(word.word[pos-word.start]);
        }
        if ((m=s.match(/^テーマ「([^」]+)」(?:のことば)?$/))) return themes.includes(m[1]);
        return null;
    }
    function activation(unit, words, pos, map, combo=words.length) {
        if (!unit.conditions?.length) return null;
        let uncertain=false;
        for (const w of words) {
            if (w.start>pos || w.end<pos) continue;
            for (const condition of unit.conditions) {
                const tests=condition.split('+').map(s=>check(s,w,pos,combo,map.get(w.word)||[]));
                if (tests.every(Boolean)) return condition;
                if (tests.includes(null)) uncertain=true;
            }
        }
        return uncertain ? null : false;
    }
    function allowed(unit,c,tile) {
        const rules=unit.chars?.filter(x=>x.val===c);
        if(!rules?.length)return true;
        const kind=tile?.replace(/^super_/,'');
        return rules.some(({unlock})=>{
            if(unlock==='schange')return kind==='change';
            if(unlock==='scopy')return kind==='copy';
            if(unlock==='sboth')return kind==='copy'||kind==='change';
            return true;
        });
    }
    function guards(unit, gimmick) {
        return !gimmick || unit.gimmick_en?.some(x=>x===gimmick || x==='super_'+gimmick);
    }
    // GameWith 100531 distinguishes fixed blocks from placement squares.
    const blocks=['shield','healing','wall','freezing','smash'];
    const fixed=[...blocks,'needle','shock','laserLeft','laserRight','laserBoth'];
    const open=['copy','change','weakening','landmine','balloon'];
    const options=letter=>letter?fixed:open;
    function crosses(w,tiles){
        for(let i=w.start+1;i<w.end;i++)if(tiles[i]==='wall')return true;
        return false;
    }
    const covers=(w,p)=>w.start<=p&&p<=w.end;
    function themesAt(words,pos,map){
        return [...new Set(words.filter(w=>covers(w,pos)).flatMap(w=>map.get(w.word)||[]))];
    }
    function analyze(board,tiles,holes,words){
        const required=holes.map(()=>new Set()),breakers=[],hits=[];
        for(let pos=0;pos<board.length;pos++){
            const kind=tiles[pos];
            if(!kind) continue;
            if(!board[pos]){
                hits.push({pos,kind,count:1});
                continue;
            }
            const touching=words.filter(w=>covers(w,pos));
            if(blocks.includes(kind)){
                // A legal breaker hit touches the block and the adjacent unit.
                const near=holes.map((p,i)=>({p,i,n:touching.filter(w=>covers(w,p)).length}))
                    .filter(x=>Math.abs(pos-x.p)===1&&x.n);
                // crosses() already excludes illegal spans. Hitting a wall
                // is optional, even when no playable tile borders it.
                if(!near.length){
                    if(kind==='wall')continue;
                    return null;
                }
                breakers.push({pos,kind,near,touching});
            }else if(kind.startsWith('laser')){
                // Put the nearest guard down first in each firing direction.
                for(const side of [-1,1]){
                    if((side<0&&kind==='laserRight')||(side>0&&kind==='laserLeft'))continue;
                    const candidates=holes.filter(p=>(p-pos)*side>0);
                    if(!candidates.length)continue;
                    const i=holes.indexOf(side<0?candidates[candidates.length-1]:candidates[0]);
                    required[i].add('laser');
                    hits.push({pos,kind,count:1,via:[holes[i]]});
                }
            }else if(touching.length){
                holes.forEach((p,i)=>{
                    if(kind==='needle'?Math.abs(p-pos)===1:touching.some(w=>covers(w,p)))required[i].add(kind);
                });
                hits.push({pos,kind,count:kind==='shock'?touching.length:1});
            }
        }
        return {required,breakers,hits};
    }
    // Index legal word spans by the last open tile in the span. Earlier
    // matches can then be reused when only a later tile changes.
    function indexSpans(board,holes,choices,tiles,map){
        const byLength=Array.from({length:8},()=>[]);
        const byDepth=holes.map(()=>[]);
        const codes=choices.map(pool=>new Map(pool.map(([c],i)=>[c,i])));
        for(let start=0;start<6;start++)for(let end=start+1;end<7;end++){
            if(crosses({start,end},tiles))continue;
            const first=holes.findIndex(p=>p>=start);
            if(first<0||holes[first]>end)continue;
            let last=first;
            while(holes[last+1]<=end)last++;
            let mod=1;
            for(let i=first;i<=last;i++)mod*=choices[i].length;
            const span={start,end,first,last,mod,lookup:new Map()};
            byDepth[last].push(span);
            byLength[end-start+1].push(span);
        }
        for(const word of map.keys()){
            if(word.length>7)continue;
            next:for(const span of byLength[word.length]){
                let code=0,k=span.first;
                for(let p=span.start;p<=span.end;p++){
                    const c=word[p-span.start];
                    if(board[p]){
                        if(board[p]!==c)continue next;
                    }else{
                        const digit=codes[k].get(c);
                        if(digit===undefined)continue next;
                        code=code*choices[k++].length+digit;
                    }
                }
                span.lookup.set(code,{word,start:span.start,end:span.end,length:word.length});
            }
        }
        return byDepth;
    }
    // Shared by the trial board and the solver. Fixed-block checks that
    // depend on complete words still run when scoring the move.
    function plays(unit,tile,ex,alphabet=[]){
        const safe=guards(unit,tile);
        const natural=new Set([...unit.hiragana].filter(c=>kana.test(c)&&allowed(unit,c,tile)));
        const result=[];
        if(unit.searchOnly){
            if(safe&&ex.search)for(const c of natural)result.push({c,kind:'search'});
            return result;
        }
        if(safe||ex.guard)for(const c of natural)result.push({c,kind:safe?null:'guard'});
        if(safe&&ex.letters)for(const c of alphabet)if(!natural.has(c))result.push({c,kind:'letters'});
        return result;
    }
    function partialWords(board,tiles,pins,find){
        const text=board.map((c,p)=>c||pins[p]?.c||'·').join('');
        return find(text).filter(w=>!crosses(w,tiles)&&pins.some((pin,p)=>pin&&covers(w,p)));
    }
    // Search each distinct spelling once. Then match the kana to unique cards.
    // This avoids re-running dictionary lookup for interchangeable deck members.
    async function solve({board,hand,tiles=[],rank,weakness,find,map,ex={},pins=[],mustInclude=[],cancel=()=>false}){
        const holes=board.flatMap((x,i)=>x?[]:[i]);
        if(!holes.length||holes.length>4||tiles.some((g,i)=>g&&!options(board[i]).includes(g)))return [];
        // Keep pinned tiles as plays so their words, abilities and EX cost count.
        const reserved=new Set();
        for(const [p,pin] of pins.entries()){
            if(!pin)continue;
            if(!holes.includes(p)||reserved.has(pin.id))return [];
            reserved.add(pin.id);
        }
        // Reserve enough plays for every required ID, including already pinned units.
        const requiredIds=new Set([...mustInclude,...reserved]);
        const optional=holes.length-requiredIds.size;
        if(optional<0)return [];
        let requiredMask=0;
        for(const id of requiredIds){
            const index=hand.findIndex(u=>u&&u.id===id);
            if(index<0)return [];
            requiredMask|=1<<index;
        }
        const inHand=hand.map(u=>Number(u?.handSlot>=0));
        const bonus=hand.map(u=>u?.comboBonus||0);
        // A choice has an ordinary pool and a pool that spends the turn's EX.
        // Order ordinary kana first so early results set a useful cutoff.
        const alphabet=new Set();
        if(ex.letters)for(const word of map.keys())for(const c of word)if(kana.test(c))alphabet.add(c);
        const choices=holes.map(p=>{
            const pool=new Map();
            function add(c,id,kind){
                if(!pool.has(c))pool.set(c,[]);
                pool.get(c).push({id,kind});
            }
            hand.forEach((u,id)=>{
                const pin=pins[p];
                if(!optional&&!(requiredMask&(1<<id)))return;
                if(!u||(pin?pin.id!==u.id:reserved.has(u.id)))return;
                // A confirmed screenshot records the resulting kana, even after Copy or Change.
                if(pin?.observed){add(pin.c,id,null);return}
                for(const {c,kind} of plays(u,tiles[p],ex,alphabet)){
                    if(!pin||c===pin.c)add(c,id,kind);
                }
            });
            return [...pool].map(([letter,entries])=>{
                entries.sort((a,b)=>Number(!!a.kind)-Number(!!b.kind)||inHand[b.id]-inHand[a.id]||bonus[b.id]-bonus[a.id]);
                const ordinary=entries.filter(x=>!x.kind);
                return [letter,{entries,forced:!ordinary.length,
                    held:ordinary.some(x=>inHand[x.id]),canHold:entries.some(x=>inHand[x.id]),
                    bonus:Math.max(...entries.map(x=>bonus[x.id]))}];
            }).sort((a,b)=>Number(a[1].forced)-Number(b[1].forced));
        });
        if(choices.some(c=>!c.length))return [];
        const results=[],cells=board.slice(),slotPools=[],assigned=[],skills=[];
        // Only reward length when every placed unit has a confirmed trigger.
        const activeLength=score=>score.sugo===holes.length?score.longest:0;
        function compare(a,b){
            const x=a.score,y=b.score;
            return y.fromHand-x.fromHand || y[rank]-x[rank] ||
                (rank==='combo' ? activeLength(y)-activeLength(x) : 0) ||
                y.overall-x.overall || y.combo-x.combo ||
                activeLength(y)-activeLength(x) || y.hit-x.hit ||
                Number(!!a.ex)-Number(!!b.ex);
        }
        const indexed=hand.length>4||ex.letters?indexSpans(board,holes,choices,tiles,map):null;
        const partial=[];
        let cutoff;
        function evaluate(){
            const words=indexed?partial:find(cells.join('')).filter(w=>!crosses(w,tiles)&&holes.some(p=>covers(w,p)));
            if(!words.length)return;
            const base=words.length;
            let longest=0,weak=0;
            for(const w of words){
                if(w.length>longest)longest=w.length;
                if(weakness&&map.get(w.word)?.includes(weakness))weak++;
            }
            if(cutoff){
                // Optimistic bounds allow duplicate cards and all triggers.
                let fromHand=0,combo=base,upgrade=0;
                for(const slot of slotPools){
                    if(slot.held)fromHand++;
                    else if(slot.canHold)upgrade=1;
                    combo+=slot.bonus;
                }
                fromHand+=upgrade;
                const hit=tiles.reduce((n,g)=>n+(!g?0:blocks.includes(g)||g==='shock'?base:g==='laserBoth'?2:1),0);
                const sugo=holes.length;
                const score={fromHand,combo,longest,weak,hit,sugo,overall:combo+2*sugo+2*weak+hit};
                if(compare({score},cutoff)>=0)return;
            }
            const plan=analyze(board,tiles,holes,words);
            if(!plan)return;
            const participating=holes.map(p=>words.some(w=>covers(w,p)));
            const pool=slotPools.map(({entries},i)=>{
                const row=[];
                for(const entry of entries){
                    if(entry.kind==='letters'&&!participating[i])continue;
                    let needsGuard=false;
                    for(const g of plan.required[i])if(!guards(hand[entry.id],g))needsGuard=true;
                    if(!needsGuard||entry.kind==='guard')row.push(entry);
                    else if(!entry.kind&&ex.guard)row.push({id:entry.id,kind:'guard'});
                }
                return row;
            });
            if(pool.some(row=>!row.length))return;
            let best;
            function assign(i,mask,fromHand,combo,use,free){
                if(best&&fromHand+holes.length-i<best.score.fromHand)return;
                if(i<holes.length){
                    for(const {id,kind} of pool[i]){
                        if((mask&(1<<id))||(use&&kind))continue;
                        const cost=requiredMask&(1<<id)?0:1;
                        if(cost>free)continue;
                        assigned[i]=id;
                        assign(i+1,mask|(1<<id),fromHand+inHand[id],combo+(participating[i]?bonus[id]:0),
                            kind?{kind,pos:holes[i]}:use,free-cost);
                    }
                    return;
                }
                scoreMove(fromHand,combo,use);
                if(!use&&ex.guard&&plan.breakers.length){
                    for(const [j,p] of holes.entries()){
                        if(plan.breakers.some(b=>b.near.some(x=>x.i===j)&&!guards(hand[assigned[j]],b.kind)))
                            scoreMove(fromHand,combo,{kind:'guard',pos:p});
                    }
                }
            }
            function scoreMove(fromHand,combo,use){
                const hits=plan.hits.slice();
                for(const {kind,pos,near,touching} of plan.breakers){
                    const via=near.filter(x=>(use?.kind==='guard'&&use.pos===x.p)||guards(hand[assigned[x.i]],kind)).map(x=>x.p);
                    if(!via.length){
                        if(kind==='wall')continue;
                        return;
                    }
                    hits.push({pos,kind,via,count:touching.filter(w=>via.some(p=>covers(w,p))).length});
                }
                const hit=hits.reduce((n,h)=>n+h.count,0);
                // Combo thresholds use the final total across all played units.
                let sugo=0;
                for(let j=0;j<holes.length;j++){
                    skills[j]=activation(hand[assigned[j]],words,holes[j],map,combo);
                    if(skills[j])sugo++;
                }
                const score={fromHand,combo,weak,longest,sugo,hit,overall:combo+2*sugo+2*weak+hit};
                if(!best||compare({score,ex:use},best)<0)
                    best={ex:use,text:cells.join(''),words:words.slice(),skills:skills.slice(),score,slots:assigned.slice(),holes,hits};
            }
            assign(0,0,0,base,null,optional);
            if(best)results.push(best);
            if(results.length>45){results.sort(compare);results.length=15;cutoff=results[14]}
        }
        const strides=choices.map((_,i)=>choices.slice(i+1).reduce((n,pool)=>n*pool.length,1));
        const total=strides[0]*choices[0].length;
        const sizes=holes.map(()=>0);
        const forced=holes.map(()=>0),held=holes.map(()=>0),upgrade=holes.map(()=>0);
        let visited=0;
        let last=Date.now();
        search:for(let n=0;n<total;n++){
            if(++visited%256===0&&Date.now()-last>=25){
                await new Promise(r=>setTimeout(r,0));
                if(cancel())return [];
                last=Date.now();
            }
            for(let i=0;i<holes.length;i++){
                if(n%strides[i])continue;
                const code=Math.floor(n/strides[i]);
                const digit=code%choices[i].length;
                const [letter,slot]=choices[i][digit];
                forced[i]=(i?forced[i-1]:0)+Number(slot.forced);
                if(forced[i]>1){
                    // All remaining kana here also need a second EX.
                    n+=(choices[i].length-digit)*strides[i]-1;
                    continue search;
                }
                // Upper bound for hand-first ranking, even if all later tiles use A–D.
                held[i]=(i?held[i-1]:0)+Number(slot.held);
                upgrade[i]=slot.forced?Number(slot.canHold):
                    Math.max(i?upgrade[i-1]:0,Number(!forced[i]&&slot.canHold&&!slot.held));
                if(cutoff&&held[i]+upgrade[i]+holes.length-i-1<cutoff.score.fromHand){
                    n+=strides[i]-1;
                    continue search;
                }
                cells[holes[i]]=letter;
                slotPools[i]=slot;
                if(indexed){
                    partial.length=i?sizes[i-1]:0;
                    for(const span of indexed[i]){
                        const w=span.lookup.get(code%span.mod);
                        if(w)partial.push(w);
                    }
                    sizes[i]=partial.length;
                }
            }
            evaluate();
        }
        return results.sort(compare).slice(0,15);
    }
    function missing(board,letters,find,tiles=[]) {
        const counts=[];
        board.forEach((v,i)=>{
            if(v) return;
            for(const char of letters) {
                const copy=board.slice(); copy[i]=char;
                const words=find(copy.map(v=>v||'·').join('')).filter(w=>!crosses(w,tiles)&&covers(w,i));
                if(words.length) counts.push({pos:i,char,words});
            }
        });
        return counts.sort((a,b)=>b.words.length-a.words.length).slice(0,8);
    }
    function coverage(units) {
        const letters=new Set(units.flatMap(u=>Array.from(u.hiragana)));
        const traits=new Set(units.flatMap(u=>u.gimmick_en||[]));
        return {letters,traits};
    }
    return {options,solve,plays,partialWords,themesAt,activation,guards,allowed,missing,coverage};
})();
if(typeof module!=='undefined') module.exports=BattleEngine;
