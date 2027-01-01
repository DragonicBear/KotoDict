"""Run against the extracted app. Mock only the native bridge, including OCR."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
from io import BytesIO

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium')
    a=browser.new_page(offline=True,viewport={'width':390,'height':844})
    a.set_default_timeout(30000)
    a.set_default_navigation_timeout(60000)
    errors=[]
    a.on('pageerror',lambda e:errors.append(e))
    a.route('**/*',lambda r:r.fulfill(path=Path(r.request.url.split('test/')[1])) if r.request.url.startswith('https://app.test/') else r.abort())
    a.add_init_script("""let n=0; window.webkit={messageHandlers:{
        readCell:{postMessage:async()=>''},
        feedback:{postMessage:async()=>true}
    }}""")
    a.add_init_script("""if(!localStorage.getItem('kotodict-app-state-v1'))
        localStorage.setItem('kotodict-app-state-v1', JSON.stringify({
            board:Array(7).fill('ぬ'),deck:{boxes:['ぬ']},requireAllBoard:true,pattern:'"sai"',lengths:[],themes:[]
        }));""")
    a.goto('https://app.test/index.html')
    viewport=a.get_attribute('meta[name=viewport]','content')
    assert all(rule in viewport for rule in ('width=device-width','minimum-scale=1','maximum-scale=1','user-scalable=no','viewport-fit=cover'))
    def tab(key):a.click('[data-page='+key+']')
    def no_overflow():
        bad=a.evaluate("""[...document.querySelectorAll('#companion *')].filter(
           el=>el.getBoundingClientRect().right>innerWidth+1).map(el=>el.outerHTML.slice(0,95))""")
        assert not bad,bad[:3]
    a.wait_for_selector('#resultList .result-item')
    assert 'さい' in a.locator('.result-word').first.inner_text()
    assert not a.locator('#boardSection,#refineSection,#optimizeSection,#exportDeck,#fromBoard').count()
    assert not a.is_checked('#useDeck')
    a.check('#useDeck')
    a.wait_for_selector('#deckHint')
    assert 'Add units' in a.inner_text('#deckHint')
    assert not a.locator('.result-item').count()
    a.uncheck('#useDeck')
    a.fill('#textSearch','shi--')
    a.wait_for_function("document.querySelector('.result-word')?.innerText.includes('し')")
    a.click('#savePattern')
    a.click('#clearBtn')
    a.wait_for_selector('.result-item',state='detached')
    a.click('#patternHistory summary')
    a.locator('.pattern-history-reuse').first.click()
    assert a.input_value('#textSearch')=='し--'
    a.click('#filtersSection summary')
    a.check('input[name=chars][value="2"]')
    a.wait_for_selector('.result-item',state='detached')
    a.uncheck('input[name=chars][value="2"]')
    a.click('#themeToggleBtn')
    a.fill('#themeSearchInput','tori')
    a.check('.theme-checkbox[value="鳥"]')
    a.wait_for_selector('.result-item')
    a.click('#themeClearAll')
    a.click('#filtersSection summary')
    a.select_option('#sortSelect','asc')
    a.locator('.result-item').first.click()
    assert not a.locator('#translateWords').count()
    a.click('#closeWordsPopup')
    a.reload()
    a.wait_for_selector('#resultList .result-item')
    assert a.input_value('#textSearch')=='し--'
    assert a.input_value('#sortSelect')=='asc'
    # The dock shrinks only on deliberate downward scrolling. Keep names,
    # selection and full touch targets when visual labels disappear.
    a.evaluate('scrollTo(0,0)')
    nav=a.locator('#companion nav')
    a.wait_for_selector('#companion nav:not(.compact)')
    a.wait_for_function("()=>document.querySelector('#companion nav').getAnimations().length===0")
    full_width=nav.evaluate('n=>n.offsetWidth')
    assert full_width>300
    a.evaluate('scrollTo(0,180)')
    a.wait_for_selector('#companion nav.compact')
    a.wait_for_function("document.querySelector('#companion nav').offsetWidth===240")
    assert a.get_by_role('button',name='Words',exact=True).first.get_attribute('aria-pressed')=='true'
    assert nav.evaluate("""n=>[...n.children].every(b=>b.offsetWidth>=44&&b.offsetHeight>=44&&getComputedStyle(b.querySelector('span')).opacity==='0')""")
    a.evaluate('scrollBy(0,-6)')
    a.wait_for_timeout(60)
    assert nav.evaluate("n=>n.classList.contains('compact')")
    a.evaluate('scrollBy(0,-22)')
    a.wait_for_selector('#companion nav:not(.compact)')
    a.wait_for_function("width=>document.querySelector('#companion nav').offsetWidth===width",arg=full_width)
    assert nav.evaluate("n=>getComputedStyle(n.querySelector('span')).opacity==='1'")
    a.emulate_media(reduced_motion='reduce')
    a.evaluate('scrollBy(0,100)')
    a.wait_for_selector('#companion nav.compact')
    assert nav.evaluate("n=>getComputedStyle(n).transitionDuration==='0s'")
    tab('units')
    assert nav.evaluate("n=>!n.classList.contains('compact')")
    a.evaluate('scrollTo(0,220)')
    a.wait_for_selector('#companion nav.compact')
    a.evaluate('scrollTo(0,0)')
    a.wait_for_selector('#companion nav:not(.compact)')
    tab('solver')
    a.emulate_media(reduced_motion='no-preference')
    for w in [320,390,768]:
        a.set_viewport_size({'width':w,'height':844})
        a.evaluate('scrollTo(0,document.body.scrollHeight)')
        assert a.evaluate('''()=>{
            const nav=document.querySelector('#companion nav').getBoundingClientRect();
            return nav.bottom<=innerHeight&&nav.bottom>=innerHeight-20&&nav.top>document.querySelector('#resultList').lastChild.getBoundingClientRect().bottom;
        }''')
        no_overflow()
    a.set_viewport_size({'width':390,'height':844})
    tab('battle')
    a.click('#scan')
    img=BytesIO()
    # Seven 68px circles at the locations in the reported 591x1280 screenshot.
    from PIL import ImageDraw,ImageFont
    screen=Image.new('RGB',(591,1280),'#19354d')
    draw=ImageDraw.Draw(screen)
    font=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',46)
    # Two unobstructed rims in a decorated row, then no visible rims.
    # Vision can report either case after the isolated letters are resized.
    # Use a nonstandard crop to exercise rim detection on a shifted row.
    for height,row,vision in [(1280,618,''),(1200,648,'よよよ'),(1280,618,'ょょょ')]:
        sample=Image.new('RGB',(591,height),'#902925')
        ink=ImageDraw.Draw(sample)
        ink.rectangle((4,690,587,712),fill='white')
        ink.rectangle((3,row-32,588,row+37),fill='#352440')
        for i,c in enumerate('  しょ けよ'):
            x=round(295.5+(i-3)*81.2)
            rim='white' if i in (1,6) and vision!='ょょょ' else '#583452'
            ink.ellipse((x-34,row-34,x+34,row+34),fill='#aaaab2' if c!=' ' else '#242426',outline=rim,width=3)
            if i in (2,5):
                ink.ellipse((x+10,row-57,x+46,row-21),fill='#c454cd',outline='white',width=3)
            ink.text((x,row-4),c,anchor='mm',font=font,fill='#0a1946',stroke_width=2,stroke_fill='white')
        buf=BytesIO()
        sample.save(buf,format='JPEG',quality=85)
        a.evaluate('v=>{window.webkit.messageHandlers.readCell.postMessage=async()=>v}',vision)
        a.set_input_files('#scanner input[type=file]',{'name':'board.jpg','mimeType':'image/jpeg','buffer':buf.getvalue()})
        a.wait_for_selector('#recognize')
        a.wait_for_selector('#applyScan',state='detached')
        pitch=591*float(a.input_value('#crop-width'))/700
        centre=(height-pitch)*float(a.input_value('#crop-y'))/100+pitch/2
        assert abs(centre-row)<1.5 and abs(pitch-81.2)<.8,(centre,pitch)
        a.click('#recognize')
        a.wait_for_selector('#applyScan')
        observed=a.locator('#review .seven input').evaluate_all('els=>els.map(el=>el.value)')
        assert observed[3]=='ょ' and observed[6]=='よ',observed
    a.evaluate("window.webkit.messageHandlers.readCell.postMessage=async()=>''")
    # A grid and blue haze can look like navy ink and a water unit.
    # Reject the empty tiles even if Vision would confidently guess kana.
    sample=Image.new('RGB',(591,1280),'#472d42')
    ink=ImageDraw.Draw(sample)
    for i,c in enumerate(' んけ   ち'):
        x=round(295.5+(i-3)*81.2)
        if c!=' ':
            ink.ellipse((x-34,584,x+34,652),fill='#aaaab2',outline='white',width=3)
            ink.text((x,614),c,anchor='mm',font=font,fill='#0a1946',stroke_width=2,stroke_fill='white')
        elif i in (0,4):
            ink.ellipse((x-34,584,x+34,652),fill='#302858',outline='#af86ee',width=3)
            for d in range(-20,21,10):
                ink.line((x+d,596,x+d,640),fill='#9078d4',width=2)
                ink.line((x-22,618+d,x+22,618+d),fill='#9078d4',width=2)
        else:
            ink.ellipse((x-34,584,x+34,652),fill='#5865a2',outline='#cbb5fd',width=3)
            ink.ellipse((x-20,596,x+18,635),fill='#384779')
            for tip in (598,610):
                points=(x+20,tip-6,x+27,tip,x+34,tip-6)
                ink.line(points,fill='white',width=6)
                ink.line(points,fill='#1dbbff',width=3)
    ink.ellipse((225,561,259,595),fill='#ae34cc',outline='white',width=2)
    ink.polygon([(241,566),(246,566),(243,576),(248,576),(240,590),(241,580),(237,580)],fill='white')
    buf=BytesIO()
    sample.save(buf,format='JPEG',quality=88)
    a.evaluate("""()=>{
        window.scannedSlots=[];
        window.webkit.messageHandlers.readCell.postMessage=async()=>{
            const slot=document.querySelector('#scanner [role=status]').textContent.split(' ')[0];
            scannedSlots.push(slot);
            return ({4:'ききき',6:'めめめ'})[slot]||'';
        };
    }""")
    a.set_input_files('#scanner input[type=file]',{'name':'effects.jpg','mimeType':'image/jpeg','buffer':buf.getvalue()})
    a.wait_for_selector('#applyScan',state='detached')
    a.click('#recognize')
    a.wait_for_selector('#applyScan')
    observed=a.locator('#review .seven input').evaluate_all('els=>els.map(el=>el.value)')
    assert observed==['','ん','け','','','','ち'],observed
    assert a.evaluate('scannedSlots')==['2','3','7']
    assert not a.locator('#placedList button, #review [data-element]').count()
    def effects():
        return a.locator('[data-effect][aria-pressed=true]').all_text_contents()
    assert effects()==['Copy','Shoc','Weak','Copy','Weak'],a.inner_text('#effectSummary')
    assert not a.locator('#applyBoth,#applyHand').count()
    for scale in (2,3):
        import base64
        scaled=BytesIO()
        sample.resize((591*scale,1280*scale)).save(scaled,format='JPEG',quality=82)
        detected=a.evaluate("""async data=>{
            const image=new Image();image.src='data:image/jpeg;base64,'+data;await image.decode();
            const width=image.width*.962;
            return scanGimmicks(image,(image.width-width)/2,image.height*618/1280-width/14,width/7);
        }""",base64.b64encode(scaled.getvalue()).decode())
        assert detected==['copy','','shock','weakening','copy','weakening',''],detected
    a.fill('[aria-label="OCR 1"]','し')
    assert a.get_attribute('[data-effect="0"]','aria-pressed')=='false'
    a.fill('[aria-label="OCR 1"]','')
    assert a.get_attribute('[data-effect="0"]','aria-pressed')=='true'
    a.click('[data-effect="3"]')
    assert not a.locator('[data-choice="shield"]').count()
    a.click('[data-choice="change"]')
    a.click('[data-effect="5"]')
    a.click('[data-choice=""]')
    a.click('[data-effect="1"]')
    assert not a.locator('[data-choice="copy"]').count()
    a.click('[data-choice="shield"]')
    a.click('#applyScan')
    assert a.evaluate("JSON.parse(localStorage.getItem('kd-battle-1')).tiles")==['copy','shield','shock','change','copy','','']
    a.click('#scan')
    a.evaluate("window.webkit.messageHandlers.readCell.postMessage=async()=>''")
    for i,c in enumerate('しん    し'):
        x=52+81*i
        draw.ellipse((x-34,584,x+34,652),fill='#aaaab2' if c!=' ' else '#242426',outline='white',width=3)
        draw.text((x,614),c,anchor='mm',font=font,fill='#0a1946',stroke_width=2,stroke_fill='white')
    screen.save(img,format='JPEG',quality=85)
    a.set_input_files('#scanner input[type=file]',{'name':'screen.jpg','mimeType':'image/jpeg','buffer':img.getvalue()})
    a.click('#recognize')
    a.wait_for_selector('#applyScan')
    expect=['し','ん','','','','','し']
    observed=a.locator('#review input').evaluate_all('els=>els.map(el=>el.value)')
    assert observed==expect,observed
    assert not effects()
    a.click('#applyScan')
    assert a.locator('#quickBoard input').evaluate_all('els=>els.map(el=>el.value)')==expect
    a.click('#resetBoard')
    for i,c in enumerate('いしようかい'):
        a.locator('#quickBoard input').nth(i+1).fill(c)
    a.click('[data-slot="0"]')
    a.fill('#handSearch','だしゅり')
    chosen=a.locator('.pick').first.get_attribute('data-unit')
    a.locator('.pick').first.click()
    a.click('[data-slot="1"]')
    a.fill('#handSearch','だしゅり')
    assert not a.locator(f'.pick[data-unit="{chosen}"]').count()
    a.click('[data-slot="1"]')
    assert a.locator('[data-page=battle]').get_attribute('aria-pressed')=='true'
    a.click(f'[data-hand-required="{chosen}"]')
    a.click('#requiredSummary')
    assert a.is_checked(f'[data-required="{chosen}"]')
    assert 'Must Include · A' in a.inner_text('#requiredSummary')
    a.click('#requiredSummary')
    a.click('#solve')
    assert 'すごわざ × 1' in a.locator('#moves article').first.inner_text()
    assert not a.locator('#moves details[open]').count()
    summary=a.locator('#moves article summary').first
    preview=summary.locator('.resultBoard')
    cells=preview.locator('span')
    assert cells.count()==7
    assert cells.evaluate_all("els=>els.slice(1).map(e=>e.firstChild.data).join('')")=='いしようかい'
    assert preview.locator('.unitTile small').all_text_contents()==['A']
    assert cells.first.evaluate("e=>getComputedStyle(e).color!==getComputedStyle(e.nextElementSibling).color")
    for width in [320,390]:
        a.set_viewport_size({'width':width,'height':844})
        assert cells.evaluate_all("els=>els.every(e=>e.scrollWidth<=e.clientWidth)")
        no_overflow()
    summary.click()
    assert preview.is_hidden()
    assert a.locator('.played').first.is_visible()
    assert cells.all_text_contents()==a.locator('#moves article').first.locator('.seven > *').all_text_contents()
    summary.click()
    assert preview.is_visible()
    assert not a.locator('.played').first.is_visible()
    summary.click()
    a.locator('[data-range]').first.click()
    assert a.locator('.lit').count()>=2
    assert 'Hand A' in a.locator('.source').first.inner_text()
    assert a.locator('.requiredMark').count()==a.locator('#moves article').count()
    assert '+ 1 bonus' in a.locator('.origin').first.inner_text()
    assert 'Themes' in a.locator('.unit-themes').first.inner_text()
    a.locator('[data-range]').first.click()
    assert not a.locator('.lit').count()
    assert a.locator('[data-range]').first.get_attribute('aria-pressed')=='false'
    assert not a.locator('.word-info').first.inner_text()
    assert a.is_hidden('#raidRow')
    a.click('#requiredSummary')
    a.click('#clearRequired')
    assert not a.locator('[data-required]:checked').count()
    a.click('#requiredSummary')
    a.click('[data-slot="1"]')
    a.fill('#handSearch','ちかげ(偶像)')
    a.locator('.pick[data-unit="4268"]').click()
    assert a.is_visible('#raidRow') and not a.is_checked('#raid')
    a.check('#raid')
    a.click('[data-slot="1"]')
    a.click('#unset')
    assert a.is_hidden('#raidRow')
    a.click('[data-mode="1"]')
    # A distant Wall cannot invalidate the words made by slot A.
    a.click('[data-tile="6"]')
    a.click('[data-gimmick="wall"]')
    a.click('#solve')
    a.wait_for_selector('#moves article')
    assert 'Wall × 0' in a.locator('#moves article summary').first.inner_text()
    a.locator('#moves article summary').first.click()
    assert '7 · Wall · No breaker hit' in a.locator('#moves article').first.inner_text()
    a.click('[data-tile="6"]')
    a.click('[data-gimmick=""]')
    a.click('[data-tile="0"]')
    assert 'Shield' not in a.inner_text('#tilePicker')
    a.click('[data-gimmick="change"]')
    a.click('#solve')
    assert 'No matching move' in a.inner_text('#moves')
    a.click('#rules summary')
    a.fill('#questName','Test <b>')
    a.click('#saveQuest')
    a.click('#resetBoard')
    a.click('#rules summary')
    a.locator('#quickBoard input').first.fill('か')
    a.click('[data-mode="1"]')
    a.click('[data-tile="0"]')
    assert 'Change' not in a.inner_text('#tilePicker')
    a.click('[data-gimmick="shield"]')
    a.click('#addStage')
    a.click('[data-stage="0"]')
    assert a.locator('.boardCell .marked').first.inner_text()=='Chan'
    a.click('[data-stage="1"]')
    assert a.locator('.boardCell .marked').first.inner_text()=='Shie'
    a.click('[data-stage="0"]')
    tab('units')
    a.click('#questSummary')
    a.fill('#questSearch','neiro')
    a.click('[data-quest="neiro"]')
    assert 'ネイロ' in a.inner_text('#questSummary')
    a.select_option('#questRole','leader')
    assert a.locator('.unit-card').count()==1
    assert 'Leader' in a.inner_text('#catalog')
    a.select_option('#scope','owned')
    assert not a.locator('.unit-card').count()
    a.select_option('#scope','all')
    a.select_option('#questRole','jujutsu')
    assert 'Jujutsu Kaisen deck' in a.inner_text('#catalog')
    a.fill('#questSearch','しれん')
    assert a.locator('#questChoices button').count()==5
    a.fill('#questSearch','熾練21')
    assert a.locator('#questChoices button').count()==1
    a.select_option('#questRole','sub')
    assert '熾練21階 · Sub' in a.inner_text('#catalog')
    a.fill('#questSearch','no such quest')
    assert not a.locator('.unit-card').count()
    a.fill('#questSearch','ねいろ')
    assert a.locator('#questChoices button').count()==1
    a.click('#clearQuest')
    assert a.input_value('#unitSort')=='newest'
    def dates():
        return a.evaluate('''()=>[...document.querySelectorAll('.unit-card')].map(card=>
            KotoCatalog.find(u=>u.id===card.dataset.id).date)''')
    assert dates()==sorted(dates(),reverse=True)
    a.select_option('#unitSort','oldest')
    assert dates()==sorted(dates())
    for mode in ['idAsc','idDesc']:
        a.select_option('#unitSort',mode)
        ids=[int(s.split()[1]) for s in a.locator('.unit-id').all_text_contents()]
        assert ids==sorted(ids,reverse=mode=='idDesc')
    a.fill('#unitQuery','#1820')
    assert 'ID 1820' in a.inner_text('#catalog')
    a.select_option('#unitSort','newest')
    a.fill('#unitQuery','だしゅり')
    a.locator('.unit-card .own').first.click()
    a.locator('.team').first.click()
    tab('battle')
    a.click('#colorModeToggle')
    for width in [320,375,390,430,768]:
        a.set_viewport_size({'width':width,'height':844})
        tab('battle')
        a.click('#rules summary')
        no_overflow()
        tab('units')
        a.select_option('#scope','owned')
        assert a.locator('.unit-card').count()==1
        a.click('.unit-card summary')
        a.click('.replace')
        assert a.locator('#unsort').count()==1
        tab('deck')
        a.click('#analysis summary')
        no_overflow()
        assert not a.locator('#exportDeck').count()
        assert 'Gimmick coverage' in a.inner_text('#report')
        tab('more')
        no_overflow()
    tab('deck')
    a.fill('#presetTitle','First deck')
    a.click('#savePreset')
    assert a.locator('#selectDeck option').count()==2
    a.evaluate('''()=>{
        const state=JSON.parse(localStorage.getItem('kd-battle-1'));
        state.decks.push({name:'Water',ids:'1820 1709 2769 3927 4160 4173 4387 4479 4565 4584 4596 4607'.split(' ')},
            {name:'Charge',ids:['1827','2015','1837']});
        localStorage.setItem('kd-battle-1',JSON.stringify(state));
    }''')
    tab('solver')
    a.fill('#textSearch','--')
    a.check('#useDeck')
    a.wait_for_function("document.querySelector('#resultCount').textContent==='No matches found'")
    a.check('#letterEx')
    a.wait_for_selector('.result-item')
    a.fill('#textSearch','---')
    a.wait_for_selector('.result-item',state='detached')
    a.reload()
    a.wait_for_selector('#companion nav')
    assert a.is_checked('#letterEx')
    a.uncheck('#letterEx')
    a.fill('#textSearch','--')
    tab('deck')
    a.select_option('#selectDeck','1')
    a.click('#loadPreset')
    assert a.locator('.deck-piece').count()==12
    tab('solver')
    assert a.is_checked('#useDeck')
    assert '12/12' in a.inner_text('#wordDeck')
    assert a.evaluate('new Set([...document.querySelectorAll("#wordDeck label")].map(l=>l.offsetTop)).size===1')
    a.wait_for_selector('.result-item')
    # Water has い but no さ. Only hyphens consume units in a pattern.
    a.fill('#textSearch','"sai"')
    a.wait_for_selector('.result-item',state='detached')
    a.check('#letterEx')
    a.wait_for_selector('.result-item')
    assert 'さい' in a.inner_text('#resultList')
    a.fill('#textSearch','"ささ"')
    a.wait_for_selector('.result-item',state='detached')
    a.uncheck('#letterEx')
    a.fill('#textSearch','sa-')
    a.wait_for_selector('.result-item')
    assert 'さい' in a.inner_text('#resultList')
    a.click('#clearBtn')
    a.wait_for_function("document.querySelector('#resultList').childElementCount===300")
    a.uncheck('#useDeck')
    a.wait_for_selector('.result-item',state='detached')
    tab('deck')
    def deck_state():
        return a.evaluate("JSON.parse(localStorage.getItem('kd-battle-1'))")
    before=deck_state()
    a.click('[data-swap-slot="4"]')
    a.fill('#replaceQuery','#1820')
    assert not a.locator('.replacement').count()
    a.click('#cancelReplace')
    assert deck_state()==before
    a.fill('#presetTitle','Draft name')
    a.click('[data-swap-slot="0"]')
    a.select_option('#replaceScope','owned')
    assert a.locator('.replacement').count()==1
    replacement=before['owned'][0]
    assert a.get_attribute('.replacement','data-id')==replacement
    a.click('.replacement')
    swapped=deck_state()
    assert swapped['squad']==[replacement]+before['squad'][1:]
    assert swapped['decks']==before['decks'] and swapped['hand']==before['hand']
    assert 'ダシュリ' in a.inner_text('#deckSkills')
    assert 'Unsaved changes' in a.inner_text('#deckNotice')
    assert a.input_value('#presetTitle')=='Draft name'
    a.click('[data-swap-slot="0"]')
    a.fill('#replaceQuery','#1820')
    a.click('.replacement[data-id="1820"]')
    assert deck_state()['squad']==before['squad']
    assert 'Unsaved changes' not in a.inner_text('#deckNotice')
    assert 'Leader skill · アズール' in a.inner_text('#deckSkills')
    assert 'Change' in a.locator('.counters').first.inner_text()
    assert 'Search × 2' in a.inner_text('#deckEX')
    a.click('.ex-type summary')
    assert 'アズール' in a.inner_text('#deckEX')
    a.click('[data-member="1"]')
    a.click('#promote')
    assert 'Leader skill · イィタル' in a.inner_text('#deckSkills')
    a.click('[data-member="2"]')
    a.click('#dropMember')
    a.fill('#presetTitle','Second')
    a.click('#updatePreset')
    a.reload()
    tab('deck')
    assert a.locator('.deck-piece').count()==11
    assert 'イィタル' in a.locator('.deck-piece').first.inner_text()
    a.select_option('#selectDeck','0')
    a.click('#loadPreset')
    assert a.locator('.deck-piece').count()==1
    a.select_option('#selectDeck','1')
    a.click('#loadPreset')
    a.click('#removePreset')
    a.click('#accept')
    assert a.locator('#selectDeck option').count()==3
    tab('units')
    a.select_option('#group','彩々のひと')
    group_count=a.inner_text('#matchCount')
    a.locator('.unit-card summary').first.click()
    assert '彩々のひと' in a.locator('.groups').first.inner_text()
    a.select_option('#group','')
    a.fill('#unitQuery','彩々の人')
    assert a.inner_text('#matchCount')==group_count
    a.fill('#unitQuery','')
    a.check('#onlyEX')
    assert a.eval_on_selector('#onlyEX', '''el=>{
        const s=getComputedStyle(el);
        return s.width===s.height&&s.padding==='0px'&&s.borderRadius==='5px'&&s.backgroundImage!=='none'
    }''')
    assert a.locator('.unit-card').count()>0
    assert 'Super Change' in a.inner_text('#trait')
    a.uncheck('#onlyEX')
    a.check('#onlyCharge')
    a.check('#onlyCombo')
    assert 'Charge' in a.locator('.unit-card summary').first.inner_text()
    a.uncheck('#onlyCharge')
    a.fill('#unitQuery','西尾錦')
    a.locator('.unit-card summary').first.click()
    a.fill('.manual-combo','2')
    a.locator('.manual-combo').blur()
    assert '+2 combo' in a.locator('.unit-card summary').first.inner_text()
    tab('more')
    tab('battle')
    a.click('#deckMode')
    a.click('#requiredSummary')
    a.click('[data-required="1820"]')
    assert '#' in a.inner_text('#requiredSummary')
    assert a.locator('[data-required]:disabled').count()>0
    a.click('#solve')
    a.wait_for_selector('#moves article')
    a.locator('#moves article summary').first.click()
    reserve=a.locator('#moves article .mine small').first.inner_text()
    assert reserve.startswith('#')
    assert a.locator('#moves article .resultBoard .unitTile small').first.text_content()==reserve
    assert a.locator('.source').first.inner_text().startswith('Deck #')
    assert a.locator('.requiredMark').count()==a.locator('#moves article').count()
    a.click('#handOnly')
    assert not a.locator('[data-required]:checked').count()
    a.select_option('#searchPick','1820')
    a.click('#solve')
    a.locator('#moves article summary').first.click()
    assert 'Swap A' in a.locator('.ex-note').first.inner_text()
    a.click('#nextTurn')
    assert a.input_value('#searchPick')==''
    tab('deck')
    a.select_option('#selectDeck','1')
    a.click('#loadPreset')
    if a.locator('#accept').count():a.click('#accept')
    assert '必要チャージ' in a.inner_text('#deckSkills')
    a.click('[data-member="1"]')
    a.check('#memberControls .combo-unlock')
    assert '+1 combo' in a.inner_text('[data-member="1"]')
    a.reload()
    tab('deck')
    a.click('[data-member="1"]')
    assert a.is_checked('#memberControls .combo-unlock')
    a.click('#memberControls details summary')
    no_overflow()
    tab('units')
    a.fill('#unitQuery','ハメツ(瑞陽)')
    a.locator('.unit-card summary').first.click()
    assert a.locator('.combo-unlock').first.is_checked()
    a.locator('.combo-unlock').first.uncheck()
    tab('deck')
    assert 'Blessing +1' in a.inner_text('[data-member="1"]')
    tab('battle')
    a.click('#handOnly')
    a.click('#solve')
    a.locator('#moves article summary').first.click()
    assert 'Grant All Guards' in a.locator('.ex-note').first.inner_text()
    assert '3 / 3' in a.inner_text('#exCount')
    a.select_option('#exUsed','1827-0')
    assert '2 / 3' in a.inner_text('#exCount')
    assert not a.locator('#moves article').count()
    a.click('#solve')
    assert 'No matching move' in a.inner_text('#moves')
    tab('deck')
    tab('battle')
    assert a.input_value('#exUsed')=='1827-0'
    a.click('#nextTurn')
    assert a.input_value('#exUsed')==''
    assert '2 / 3' in a.inner_text('#exCount')
    assert not a.locator('#exUsed option[value="1827-0"]').count()
    a.click('#solve')
    assert 'No matching move' in a.inner_text('#moves')
    a.select_option('#exUsed','2015-0')
    assert '1 / 3' in a.inner_text('#exCount')
    a.reload()
    tab('battle')
    assert '1 / 3' in a.inner_text('#exCount')
    a.click('#turnEX summary')
    a.click('[data-restore="2015-0"]')
    assert '2 / 3' in a.inner_text('#exCount')
    a.click('#resetEX')
    assert '3 / 3' in a.inner_text('#exCount')
    a.uncheck('[data-provider="1827-0"]')
    a.click('#solve')
    assert 'No matching move' in a.inner_text('#moves')
    a.click('[data-slot="1"]')
    a.click('[data-unit="1837"]')
    a.click('[data-mode="1"]')
    a.click('[data-tile="0"]')
    a.click('[data-gimmick="copy"]')
    a.click('#solve')
    a.locator('#moves article summary').first.click()
    assert 'All Letters' in a.locator('.ex-note').first.inner_text()
    assert 'B ましろ' in a.locator('.ex-note').first.inner_text()
    for width in [320,390,768]:
        a.set_viewport_size({'width':width,'height':844})
        no_overflow()
    tab('more')
    a.check('#auto')
    a.emulate_media(color_scheme='dark')
    a.wait_for_selector('html[data-theme=dark]')
    a.click('#ja')
    a.wait_for_selector('html[lang=ja]')
    tab('battle')
    assert 'ダシュリ' in a.inner_text('.hand')
    assert '手札' in a.inner_text('#content')
    # A four-opening board with interchangeable readings and an EX guard.
    a.evaluate("""()=>{
        const state=JSON.parse(localStorage.getItem('kd-battle-1'));
        Object.assign(state,{lang:'en',hand:['1820','1709','2769','3927'],squad:['1827','1837'],
            board:['し','ん','','','','','し'],tiles:['','','copy','','','',''],exOff:[],exUsed:false,fullDeck:false});
        localStorage.setItem('kd-battle-1',JSON.stringify(state));
    }""")
    a.reload()
    a.set_viewport_size({'width':390,'height':844})
    tab('battle')
    a.click('#requiredSummary')
    a.click('[data-required="1709"]')
    a.click('[data-place="2"]')
    a.click('[data-trial-unit="1"]')
    assert 'しんよ' in a.inner_text('[data-letter="よ"]')
    a.click('[data-letter="よ"]')
    a.wait_for_selector('#moves article')
    assert not a.locator('#trial .seven').count()
    assert 'しんよ' in a.inner_text('.formed')
    assert a.is_checked('[data-required="1709"]')
    assert 'Placed' in a.inner_text('#requiredUnits')
    assert a.locator('.requiredMark').count()==a.locator('#moves article').count()
    a.click('#clearRequired')
    a.wait_for_selector('#moves article')
    assert all(x.startswith('B') for x in a.locator('#moves article .mine:first-of-type small').all_text_contents())
    assert a.get_attribute('[data-place="3"]','aria-pressed')=='true'
    assert 'Draw unit' in a.inner_text('[data-slot="1"]')
    assert not a.locator('[data-trial-unit="1"]').count()
    a.click('[data-draw="1"]')
    a.select_option('#handScope','all')
    a.fill('#handSearch','イィタル')
    assert not a.locator('[data-unit="1709"]').count()
    a.select_option('#handScope','deck')
    a.fill('#handSearch','')
    a.click('[data-unit="1837"]')
    assert 'ましろ' in a.inner_text('[data-slot="1"]')
    assert not a.locator('#trial .seven').count()
    assert 'しんよ' in a.inner_text('.formed')
    assert 'ましろ' in a.inner_text('[data-trial-unit="1"]')
    assert a.evaluate("JSON.parse(localStorage.getItem('kd-battle-1')).hand[1]")=='1709'
    a.click('[data-trial-unit="0"]')
    assert 'しんよう' in a.inner_text('[data-letter="う"]')
    a.click('[data-letter="う"]')
    a.wait_for_selector('#moves article')
    assert 'しんよう' in a.inner_text('.formed')
    assert a.locator('#moves article').first.locator('[data-pin]:disabled').count()==2
    a.locator('#moves article summary').first.click()
    a.locator('[data-pin="0,2"]').click()
    a.wait_for_selector('#moves article')
    assert a.locator('#quickBoard .mine').count()==3
    a.click('#undoPin')
    assert a.locator('#quickBoard .mine').count()==2
    a.click('[data-place="3"]')
    a.click('#removePin')
    assert a.locator('#quickBoard .mine').count()==1
    a.click('#clearPins')
    assert not a.locator('#quickBoard .mine').count()
    assert 'イィタル' in a.inner_text('[data-slot="1"]')
    assert a.locator('#quickBoard input').nth(2).input_value()==''
    assert a.locator('.boardCell .marked').first.inner_text()=='Copy'
    a.click('[data-place="3"]')
    a.click('#trialKana summary')
    for width in [320,390,768]:
        a.set_viewport_size({'width':width,'height':844})
        no_overflow()
    assert not errors,errors
    a.evaluate("""localStorage.setItem('kd-battle-1',JSON.stringify({
        owned:['3446','2883','1913','1627','1564','1725','1938','26'],squad:['26','1827','1837','5374'],hand:['','','','']}))""")
    a.reload()
    tab('battle')
    a.click('#scan')
    for i,c in enumerate('たむまう'):
        x=round(591*(i+.5)/4)
        draw.ellipse((x-41,973,x+41,1055),fill='#eeeeff',outline='white',width=3)
        draw.text((x,1010),c,anchor='mm',font=font,fill='#0a1946',stroke_width=2,stroke_fill='white')
    img=BytesIO()
    screen.save(img,format='JPEG',quality=85)
    a.set_input_files('#scanner input[type=file]',{'name':'screen.jpg','mimeType':'image/jpeg','buffer':img.getvalue()})
    a.click('#recognize')
    a.wait_for_selector('#applyBoth')
    observed=a.locator('.scan-letter').evaluate_all('els=>els.map(el=>el.value)')
    assert observed==list('たむまう'),observed
    for width in [320,390]:
        a.set_viewport_size({'width':width,'height':844})
        no_overflow()
    a.fill('[aria-label="OCR 3"]','し')
    a.click('[data-mark="2"]')
    a.click('[data-placed-id="1837"]')
    assert not a.locator('.scan-unit option[value="1837"]').count()
    a.click('[data-unmark="2"]')
    a.click('[data-mark="2"]')
    a.fill('#placedQuery','ダセット')
    a.click('[data-placed-id="28"]')
    assert 'ダセット' in a.inner_text('#placedList')
    a.click('#applyBoth')
    assert 'ダセット' in a.inner_text('#trial')
    assert 'し' in a.inner_text('[data-place="2"]')
    a.wait_for_selector('#moves article')
    a.locator('#moves article summary').first.click()
    assert 'Board' in a.locator('#moves article .source').first.inner_text()
    a.select_option('#exUsed','1827-0')
    assert 'ダセット' in a.inner_text('#trial')
    a.click('#deckMode')
    assert 'ダセット' in a.inner_text('#trial')
    a.click('[data-place="2"]')
    a.click('#removePin')
    assert not a.locator('#quickBoard .mine').count()
    assert a.evaluate("JSON.parse(localStorage.getItem('kd-battle-1')).hand")==['26','1827','1837','5374']
    tab('units')
    a.select_option('#tier','collab')
    a.select_option('#unitSort','tier')
    assert a.locator('#tier option').all_text_contents()[1:]==['Standard','Special','Legend','Grand','Collab','Dream','Miracle']
    assert 'Collab' in a.locator('.tier-label').first.inner_text()
    assert not any('Miracle' in label or 'Dream' in label for label in a.locator('.tier-label').all_text_contents())
    a.select_option('#tier','')
    a.select_option('#scope','owned')
    assert a.locator('.tier-label').all_text_contents()==['Standard','Special','Legend','Grand','Collab · Special','Collab','Collab · Dream','Collab · Miracle']
    for _ in range(2):
        colours=a.eval_on_selector_all('.tier-label b','els=>els.map(el=>getComputedStyle(el).color)')
        assert len(set(colours))==7,colours
        assert a.locator('.element-label').count()==8
        assert a.eval_on_selector('[data-element="火"]','el=>getComputedStyle(el).color')!=a.eval_on_selector('[data-element="天"]','el=>getComputedStyle(el).color')
        a.click('#colorModeToggle')
    a.select_option('#scope','all')
    a.fill('#unitQuery','イィタル＆ヨヨヨミ')
    card=a.locator('[data-family="1707"]')
    assert card.count()==1
    card.locator('.switch-form').click()
    assert 'イィタル＆ヨヨヨミ' in card.inner_text()
    card.locator('summary').first.click()
    assert not a.locator('.translate,[data-ja]').count()
    card.locator('.team').click()
    tab('deck')
    a.click('[data-member="4"]')
    a.click('#memberControls .switch-form')
    assert 'ヨヨヨミ＆イィタル' in a.inner_text('[data-member="4"]')
    a.reload()
    tab('units')
    a.select_option('#scope','squad')
    assert 'ヨヨヨミ＆イィタル' in card.inner_text()
    assert not errors,errors
    # A 591×1280 reference layout with two choices per kana, including
    # same-element ties and a transformed unit with repeated sub-letters.
    a.evaluate("""localStorage.setItem('kd-battle-1',JSON.stringify({
        squad:'4159 3751 2251 3554 2516 5459 2424 3743'.split(' ')}))""")
    a.reload()
    tab('battle')
    a.click('#scan')
    photo=a.evaluate("""()=>{
        const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
        canvas.width=591;canvas.height=1280;
        ctx.fillStyle='#43536a';ctx.fillRect(0,0,591,1280);
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
        function circle(x,y,r,color){
            ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();
            ctx.lineWidth=3;ctx.strokeStyle='white';ctx.stroke();
        }
        function letter(c,x,y){
            ctx.fillStyle='#101944';ctx.strokeStyle='white';ctx.lineWidth=4;
            ctx.font='900 48px "Noto Sans CJK JP"';ctx.strokeText(c,x,y);ctx.fillText(c,x,y)
        }
        [...'  こう  う'].forEach((c,i)=>{
            const x=52+81*i;circle(x,618,33,c===' '?'#242428':'#abaebd');letter(c,x,618)
        });
        ['そさしじすせ','んおたすけと','けいうけいう','しきういかこ'].forEach((line,i)=>{
            const x=76+146.3*i,y=1014;
            const colors=[['#ffdbf0','#f4fcff','#d9eaff'],['#00a4ff','#25e487','#ffe543','#fc607e','#8636da'],['#d019dc','#841182'],['#210120','#5a1247']];
            const gradient=ctx.createLinearGradient(x-36,y-20,x+36,y+20);
            colors[i].forEach((c,j)=>gradient.addColorStop(j/(colors[i].length-1),c));
            circle(x,y,41,gradient);letter(['し','と','う','き'][i],x,y);
            [...line].forEach((c,j)=>{
                const angle=(j-2.5)*.32;
                ctx.save();ctx.translate(x+55*Math.sin(angle),y+14-55*Math.cos(angle));ctx.rotate(angle);
                ctx.font='900 16px "Noto Sans CJK JP"';ctx.lineWidth=4;ctx.strokeStyle='#151f3d';ctx.fillStyle='#e5f6ff';
                ctx.strokeText(c,0,0);ctx.fillText(c,0,0);ctx.restore();
            });
        });
        return canvas.toDataURL('image/jpeg',.89).split(',')[1]
    }""")
    import base64
    # A false row at 671px dragged both guides down in the reported scan.
    # Add strong decoy rims and a white damage banner below dark tiles.
    banner=Image.new('RGB',(591,1280),'#352440')
    ink=ImageDraw.Draw(banner)
    for i in range(7):
        x=round(295.5+(i-3)*81.2)
        ink.ellipse((x-34,584,x+34,652),fill='#463d58',outline='#624873')
        ink.ellipse((x-31,640,x+31,702),outline='white',width=3)
    ink.rectangle((32,655,580,684),fill='white')
    for w,h in [(591,1280),(1179,2556)]:
        buf=BytesIO()
        banner.resize((w,h)).save(buf,format='PNG')
        a.set_input_files('#scanner input[type=file]',{'name':'banner.png','mimeType':'image/png','buffer':buf.getvalue()})
        a.wait_for_function("w=>document.querySelector('#scanner canvas').width===w",arg=min(900,w))
        pitch=591*float(a.input_value('#crop-width'))/700
        centre=(1280-pitch)*float(a.input_value('#crop-y'))/100+pitch/2
        hand=1280*float(a.input_value('#handY'))/100
        assert abs(centre-618)<1 and abs(hand-1014)<1 and abs(pitch-81.2)<.2,(centre,hand,pitch)
    a.set_input_files('#scanner input[type=file]',{'name':'hand.jpg','mimeType':'image/jpeg','buffer':base64.b64decode(photo)})
    a.wait_for_function("document.querySelector('#scanner canvas').width===591")
    a.click('#recognize')
    a.wait_for_selector('#applyBoth')
    assert not a.locator('#applyScan,#applyHand').count()
    def values(selector):return a.eval_on_selector_all(selector,'els=>els.map(el=>el.value)')
    assert values('#review .seven input')==['','','こ','う','','','う']
    assert a.locator('.scan-clues b').all_text_contents()==list('天虹闇冥')
    assert values('.scan-mini')==['そさしじすせ','んおたすけと','けいうけいう','しきういかこ'],values('.scan-mini')
    for width in [320,390]:
        a.set_viewport_size({'width':width,'height':844})
        no_overflow()
    assert values('.scan-letter')==list('しとうき'),values('.scan-letter')
    assert values('.scan-unit')==['3751','3554','5459','3743'],values('.scan-unit')
    a.fill('[aria-label="Mini letters A"]','そぞ')
    assert values('.scan-unit')[0]=='4159'
    a.fill('[aria-label="Kana A"]','さ')
    assert values('.scan-unit')[0]=='3751'
    for slot in a.locator('.scan-unit').all():
        slot.select_option('')
    assert a.is_enabled('#applyBoth')
    a.click('#applyBoth')
    assert a.evaluate("JSON.parse(localStorage.getItem('kd-battle-1')).board")==['','','こ','う','','','う']
    assert not errors,errors
    # Two played units, two empty slots, three fixed letters and a replacement hand.
    a.evaluate("""localStorage.setItem('kd-battle-1',JSON.stringify({
        squad:'3059 3751 2251 3554 2516 5459 2675 3743 5115 4337'.split(' ')}))""")
    a.reload()
    tab('battle')
    a.click('#scan')
    updated=a.evaluate("""async data=>{
        const image=new Image();image.src='data:image/jpeg;base64,'+data;await image.decode();
        const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
        canvas.width=591;canvas.height=1280;ctx.drawImage(image,0,0);
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
        for(const [x,y,c] of [[52,618,'そ'],[376,618,'し'],[76,1014,'つ'],[515,1014,'と']]){
            const board=y===618,r=board?33:41;
            // Clear outgoing units' mini letters before drawing replacements.
            if(!board){ctx.fillStyle='#43536a';ctx.fillRect(x-63,y-64,126,116)}
            const gradient=ctx.createLinearGradient(x,y-r,x,y+r);
            const colors=x<100?['#fffffa','#e3f7ff','#ffd5ec']:['#6c1749','#240024','#762150'];
            colors.forEach((color,i)=>gradient.addColorStop(i/2,color));
            ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=gradient;ctx.fill();
            ctx.lineWidth=3;ctx.strokeStyle='#ffda70';ctx.stroke();
            ctx.fillStyle='#101944';ctx.strokeStyle='white';ctx.lineWidth=4;
            ctx.font='900 '+(board?43:48)+'px "Noto Sans CJK JP"';ctx.strokeText(c,x,y);ctx.fillText(c,x,y)
        }
        return canvas.toDataURL('image/jpeg',.91).split(',')[1]
    }""",photo)
    a.set_input_files('#scanner input[type=file]',{'name':'played.jpg','mimeType':'image/jpeg','buffer':base64.b64decode(updated)})
    a.click('#recognize')
    a.wait_for_selector('#applyBoth')
    assert values('#review .seven input')==['そ','','こ','う','し','','う'],values('#review .seven input')
    assert a.locator('#placedList b[data-element]').all_text_contents()==['天','冥'],a.inner_text('#placedList')
    assert 'ソフィスト' in a.inner_text('#placedList') and 'シンジツ' in a.inner_text('#placedList'),a.inner_text('#placedList')
    # Without an arc both 冥 units can use と. The first listed letter no
    # longer breaks this tie. Correcting the arc identifies the replacement.
    assert values('.scan-unit')[3]==''
    a.fill('[aria-label="Mini letters D"]','としじおうさ')
    assert values('.scan-unit')==['5115','3554','5459','4337'],values('.scan-unit')
    assert not a.locator('.scan-unit option[value="3751"],.scan-unit option[value="3743"]').count()
    for width in [320,390]:
        a.set_viewport_size({'width':width,'height':844})
        no_overflow()
    a.click('[data-unmark="0"]')
    assert a.locator('.scan-unit option[value="3751"]').count()==4
    a.click('[data-mark="0"]')
    a.click('[data-placed-id="3751"]')
    a.check('[data-scan-required="0"]')
    chosen=values('.scan-unit')[0]
    a.click('#applyBoth')
    assert a.is_checked(f'[data-hand-required="{chosen}"]')
    assert 'Must Include · A' in a.inner_text('#requiredSummary')
    assert a.locator('#quickBoard .mine').count()==2
    assert 'ソフィスト' in a.inner_text('#trial') and 'シンジツ' in a.inner_text('#trial')
    # A unit cannot satisfy its own group passive. Overrides belong to the preset.
    a.evaluate("""localStorage.setItem('kd-battle-1',JSON.stringify({
        board:['','い','し','よ','う','か','い'],hand:['1725','','',''],squad:['1725'],
        activeDeck:0,decks:[{name:'Solo',ids:['1725']},{name:'Pair',ids:['1725','1712']}]
    }))""")
    a.reload()
    tab('deck')
    a.click('[data-member="0"]')
    mode='#memberControls .passive-mode'
    assert a.input_value(mode)=='auto'
    assert 'Needs another group member' in a.inner_text('.passive-condition')
    assert 'Auto · +0' in a.inner_text('[data-member="0"]')
    a.select_option(mode,'on')
    assert '+2 combo' in a.inner_text('[data-member="0"]')
    assert 'Unsaved changes' in a.inner_text('#deckNotice')
    a.click('#updatePreset')
    def battle_bonus():
        tab('battle')
        a.click('#solve')
        a.locator('#moves article summary').first.click()
        return a.locator('.origin').first.inner_text()
    assert '+ 2 bonus' in battle_bonus()
    tab('deck')
    a.select_option('#selectDeck','1')
    a.click('#loadPreset')
    a.click('[data-member="0"]')
    assert a.input_value(mode)=='auto'
    assert '+2 combo' in a.inner_text('[data-member="0"]')
    assert 'リンフニール' in a.inner_text('.passive-condition')
    a.select_option(mode,'off')
    assert 'Passive off' in a.inner_text('[data-member="0"]')
    a.click('#updatePreset')
    a.reload()
    assert '+ 0 bonus' in battle_bonus()
    tab('deck')
    a.select_option('#selectDeck','0')
    a.click('#loadPreset')
    a.click('[data-member="0"]')
    assert a.input_value(mode)=='on'
    a.select_option(mode,'auto')
    assert 'Auto · +0' in a.inner_text('[data-member="0"]')
    no_overflow()
    assert not errors,errors
    print('Battle, profile, preset, OCR bridge, theme, localization, and responsive checks passed')
