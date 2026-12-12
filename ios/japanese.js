// Translate the packaged solver without changing saved values or the website.
function translateSolver(){
    document.documentElement.lang='ja';
    const labels={
        'Your Kotodaman board & deck companion':'コトダマンの盤面・デッキ検索',
        'Your board':'盤面','Your deck':'デッキ','Must use all board chars':'盤面の文字をすべて使う',
        'Reset board':'盤面をリセット','Clear All':'全解除','Match any':'いずれか','Match all':'すべて一致',
        'Friend · E':'助っ人 · E','Saved loadouts':'保存済みデッキ','No saved loadouts':'保存済みデッキなし',
        'Load selected':'読み込む','Delete selected':'削除','Loadout name':'デッキ名','Save as new':'新規保存',
        'Update selected':'上書き','Only use deck':'デッキだけを使う','Find your next move':'次の一手',
        'Find Best Board':'最適な盤面を検索','Stop':'停止','Refine your search':'絞り込み',
        'Length:':'文字数','Theme:':'テーマ','Select Themes':'テーマ選択','Select All':'全選択',
        'Matches':'検索結果','Combo (High→Low)':'コンボが多い順','Combo (Low→High)':'コンボが少ない順',
        'Length (Low→High)':'短い順','Length (High→Low)':'長い順','Word search':'ことば検索','Themes Selected':'選択中のテーマ',
        'Save pattern':'パターン保存','Saved patterns':'保存したパターン','Clear saved patterns':'すべて削除',
        'No saved patterns yet.':'保存したパターンはありません。','Search unit…':'キャラ検索…',
        'Kana or romaji…':'かな・ローマ字…','Search themes…':'テーマ検索…','No matches found':'該当なし',
        'Explore the best combinations for your board and deck.':'盤面とデッキから最適な組み合わせを探します。',
        'Enter kana or romaji (e.g. ka → か). Switch B (board) to C (character) for a tile you can play.':'かな・ローマ字を入力。Bは盤面、Cは配置するキャラです。',
        'Search a unit in kana or romaji (e.g. kyuusei), then select its letters. Tap a badge to assign A–D for matching.':'かな・ローマ字でキャラを選択。バッジでA〜Dを割り当てます。',
        'Loadouts are saved in this browser on this device.':'デッキはこの端末に保存されます。',
        'Choose a loadout, then Load to replace your current deck. Your current board, deck and filters restore after a refresh. Named loadouts change only when you save or update them.':'保存したデッキを選択して読み込みます。現在の盤面、デッキ、絞り込みは再起動時も復元されます。',
        'Use Save pattern to keep a pattern on this device. Tap a saved pattern to search again. You can keep up to 50 patterns.':'この端末に50件まで保存できます。タップすると再検索します。',
        'Romaji works too: ka → か, shi → し. Use - for one unknown kana, e.g. ka--. Use double quotes to match a whole word, e.g. "sai".':'ローマ字対応。- で不明な1文字、"さい" で完全一致。',
        'Made for word play · An unofficial Kotodaman companion':'非公式コトダマン支援ツール',
        'Dictionary updated · Reload to apply':'辞書を更新しました・再読込'
    };
    function translate(n){
        const s=n.data.trim();
        if(!s)return;
        const v=Object.hasOwn(labels,s)?labels[s]:s.replace(/^Found (\d+) words$/,'$1 語')
            .replace(/^No words match your criteria$/,'条件に一致することばはありません')
            .replace(/^(\d+) chars · Combo: /,'$1 文字 · コンボ ')
            .replace(' | Deck: ',' | デッキ ').replace(/^Theme: /,'テーマ ')
            .replace(/^Unit (\d+)$/,'キャラ $1')
            .replace(/^Waiting for input\.\.\. \((\d+) words\)$/,'入力待ち（$1 語）')
            .replace(/^Found (\d+) words \(Showing first (\d+)\)$/,'$1 語（先頭 $2 件）');
        if(v!==s)n.data=n.data.replace(s,v);
    }
    function visit(el){
        if(el.nodeType===3)return translate(el);
        if(el.nodeType!==1||el.closest('#companion,script,style,.char-option'))return;
        if(el.matches('.result-item')){
            el.querySelectorAll('.result-info,.result-themes').forEach(x=>{if(x.firstChild)translate(x.firstChild)});
            return;
        }
        const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
        while(walker.nextNode())translate(walker.currentNode);
    }
    const solver=document.querySelector('#mainContent');
    visit(solver);
    solver.querySelectorAll('[placeholder]').forEach(e=>{if(labels[e.placeholder])e.placeholder=labels[e.placeholder]});
    ['.app-subtitle','.app-footer','.app-header + button'].forEach(s=>{const el=document.querySelector(s);if(el)visit(el)});
    new MutationObserver(records=>records.forEach(r=>r.addedNodes.forEach(visit))).observe(solver,{childList:true,subtree:true});
}
