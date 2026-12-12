"""Run against the extracted app. Mock only the native bridge, including OCR."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
from io import BytesIO

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium')
    a=browser.new_page(offline=True,viewport={'width':390,'height':844})
    a.set_default_timeout(10000)
    errors=[]
    a.on('pageerror',lambda e:errors.append(e))
    a.route('**/*',lambda r:r.fulfill(path=Path(r.request.url.split('test/')[1])) if r.request.url.startswith('https://app.test/') else r.abort())
    a.add_init_script("""let n=0; window.webkit={messageHandlers:{
        readCell:{postMessage:async()=>''},
        feedback:{postMessage:async()=>true}
    }}""")
    a.goto('https://app.test/index.html')
    def tab(key):a.click('[data-page='+key+']')
    def no_overflow():
        bad=a.evaluate("""[...document.querySelectorAll('#companion *')].filter(
           el=>el.getBoundingClientRect().right>innerWidth+1).map(el=>el.outerHTML.slice(0,95))""")
        assert not bad,bad[:3]
    tab('battle')
    a.click('#scan')
    img=BytesIO()
    # Seven 68px circles at the locations in the reported 591x1280 screenshot.
    from PIL import ImageDraw,ImageFont
    screen=Image.new('RGB',(591,1280),'#19354d')
    draw=ImageDraw.Draw(screen)
    font=ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',46)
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
    a.click('#applyScan')
    assert a.locator('#quickBoard input').evaluate_all('els=>els.map(el=>el.value)')==expect
    a.click('#resetBoard')
    for i,c in enumerate('いしようかい'):
        a.locator('#quickBoard input').nth(i+1).fill(c)
    a.click('[data-slot="0"]')
    a.fill('#handSearch','だしゅり')
    a.locator('.pick').first.click()
    assert a.locator('[data-page=battle]').get_attribute('aria-pressed')=='true'
    a.click('#solve')
    assert 'すごわざ × 1' in a.locator('#moves article').first.inner_text()
    a.locator('[data-range]').first.click()
    assert a.locator('.lit').count()>=2
    a.click('[data-tile="0"]')
    assert 'Shield' not in a.inner_text('[data-cell="0"]')
    a.select_option('[data-cell="0"]','change')
    a.click('#solve')
    assert 'No matching move' in a.inner_text('#moves')
    a.click('#rules summary')
    a.fill('#questName','Test <b>')
    a.click('#saveQuest')
    a.click('#resetBoard')
    a.click('#rules summary')
    a.locator('#quickBoard input').first.fill('か')
    a.click('[data-tile="0"]')
    assert 'Change' not in a.inner_text('[data-cell="0"]')
    a.select_option('[data-cell="0"]','shield')
    a.click('#addStage')
    a.click('[data-stage="0"]')
    assert a.inner_text('[data-tile="0"]')=='Cha'
    a.click('[data-stage="1"]')
    assert a.inner_text('[data-tile="0"]')=='Shi'
    a.click('[data-stage="0"]')
    tab('units')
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
        a.click('#exportDeck')
        assert a.input_value('#deckUnit0')=='ただ'
        tab('more')
        no_overflow()
    tab('deck')
    a.fill('#presetTitle','First deck')
    a.click('#savePreset')
    a.select_option('#selectDeck','starter1')
    a.click('#loadPreset')
    assert a.locator('.deck-piece').count()==12
    assert 'Search × 2' in a.inner_text('#deckEX')
    a.click('.ex-type summary')
    assert 'アズール' in a.inner_text('#deckEX')
    a.click('#savePreset')
    a.click('[data-member="1"]')
    a.click('#promote')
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
    assert a.locator('#selectDeck option').count()==5
    tab('units')
    a.check('#onlyEX')
    assert a.locator('.unit-card').count()>0
    assert 'Super Change' in a.inner_text('#trait')
    tab('more')
    tab('battle')
    a.click('#deckMode')
    a.click('#solve')
    a.wait_for_selector('#moves article')
    assert a.locator('#moves article .mine small').first.inner_text().startswith('D')
    tab('more')
    a.check('#auto')
    a.emulate_media(color_scheme='dark')
    a.wait_for_selector('html[data-theme=dark]')
    a.click('#ja')
    a.wait_for_selector('html[lang=ja]')
    tab('battle')
    assert 'ダシュリ' in a.inner_text('.hand')
    assert '手札' in a.inner_text('#content')
    assert not errors,errors
    print('Battle, profile, preset, OCR bridge, theme, localization, and responsive checks passed')
