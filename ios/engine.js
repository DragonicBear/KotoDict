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
    function activation(unit, words, pos, map) {
        if (!unit.conditions?.length) return null;
        let uncertain=false;
        for (const w of words) {
            if (w.start>pos || w.end<pos) continue;
            for (const condition of unit.conditions) {
                const tests=condition.split('+').map(s=>check(s,w,pos,words.length,map.get(w.word)||[]));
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
    // Each empty tile consumes one distinct hand slot. Fixed teammates count as
    // played tiles for combo purposes, but never use the player's hand.
    async function solve({board,hand,tiles,played,rank,weakness,find,map,cancel}) {
        const holes=board.flatMap((x,i)=>x?[]:[i]);
        const cells=board.slice(),used=new Set(),assigned=[],results=[];
        let scanned=0;
        function evaluate() {
            const text=cells.join('');
            const words=find(text).filter(w=>holes.some(i=>w.start<=i&&i<=w.end)||played.some(i=>w.start<=i&&i<=w.end));
            if (!words.length) return;
            const skills=holes.map((p,i)=>activation(hand[assigned[i]],words,p,map));
            const sugo=skills.filter(Boolean).length;
            const weak=weakness?words.filter(w=>map.get(w.word)?.includes(weakness)).length:0;
            const longest=Math.max(...words.map(w=>w.length));
            const hit=holes.filter(p=>tiles[p]&&words.some(w=>w.start<=p&&w.end>=p)).length;
            const combo=words.length;
            const score={combo,weak,longest,sugo,hit,overall:combo+2*sugo+2*weak+hit};
            results.push({text,words,skills,score,slots:assigned.slice(),holes});
            if(results.length>120) trim();
        }
        function trim(){
            results.sort((a,b)=>b.score[rank]-a.score[rank]||b.score.overall-a.score.overall||b.score.combo-a.score.combo);
            results.length=Math.min(results.length,15);
        }
        function* walk(i) {
            if (i===holes.length) { evaluate(); yield 1; return; }
            const p=holes[i];
            for(let j=0;j<hand.length;j++) {
                const u=hand[j];
                if(!u||used.has(j)||!guards(u,tiles[p])) continue;
                used.add(j); assigned[i]=j;
                for(const c of new Set(u.hiragana)) {
                    if(!kana.test(c)||!allowed(u,c,tiles[p])) continue;
                    cells[p]=c;
                    yield* walk(i+1);
                }
                used.delete(j);
            }
        }
        for(const _ of walk(0)) {
            if(++scanned%400===0) {
                await new Promise(r=>setTimeout(r,0));
                if(cancel()) return [];
            }
        }
        trim(); return results;
    }
    function missing(board,letters,find) {
        const counts=[];
        board.forEach((v,i)=>{
            if(v) return;
            for(const char of letters) {
                const copy=board.slice(); copy[i]=char;
                const words=find(copy.map(v=>v||'·').join('')).filter(w=>w.start<=i&&w.end>=i);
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
    return {solve,activation,guards,allowed,missing,coverage};
})();
if(typeof module!=='undefined') module.exports=BattleEngine;
