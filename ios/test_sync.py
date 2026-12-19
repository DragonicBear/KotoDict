"""Run from an extracted KotoDict.app with Playwright and Chromium."""
from pathlib import Path
import hashlib, json
from playwright.sync_api import sync_playwright

files = {k: Path(k+'.js').read_text().split('=',2)[2][:-1]+' ' for k in ['characters','words','catalog']}
live=json.loads(files['catalog'])
live.append(dict(live[-1],id='99999',name='テスト',quests=['neiro-sub'],date='2026-12-19'))
legacy=json.loads(files['catalog'])
for unit in legacy:
    for field in ['questLabels','quests','fullName','rar_d','shiftNames','shiftTags','collab','ex','leader','charge','traits','passiveCombo','blessingCombo']:
        unit.pop(field,None)
saved = {'catalog':'0'*40+'\n'+json.dumps(legacy,ensure_ascii=False)}
errors = []
requests = []
def handle(route):
    url = route.request.url
    if url.startswith('https://app.test/'):
        return route.fulfill(path=Path(url.split('test/')[1]))
    requests.append(url)
    if 'kotodaman-db.com' in url:
        return route.fulfill(json=live)
    if '/git/ref/heads/' in url:
        return route.fulfill(json={'object':{'sha':'f'*40}})
    if 'api.github.com' in url:
        tree = []
        for k,body in files.items():
            data = body.encode()
            sha = hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()
            tree.append(dict(path=k+'.json',sha=sha,size=len(data)))
        return route.fulfill(json=dict(sha='a'*40,tree=tree))
    for k,body in files.items():
        if k+'.json?' in url:
            return route.fulfill(body=body)
    route.abort()

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium')
    context = browser.new_context(offline=True)
    page = context.new_page()
    page.on('pageerror', lambda error: errors.append(error))
    page.route('**/*',handle)
    page.expose_function('cache',lambda k,v: saved.update({k:v}) if v else saved.get(k,''))
    page.add_init_script("""window.webkit={messageHandlers:Object.fromEntries(['words','characters','catalog','feed']
        .map(k=>[k,{postMessage:v=>cache(k,v)}]))}""")
    page.goto('https://app.test/index.html')
    page.wait_for_selector('#mainContent')
    assert not requests
    assert page.evaluate("KotoCatalog.some(u=>u.quests?.includes('neiro-sub')&&u.questLabels.neiro)")
    assert page.evaluate("KotoCatalog.some(u=>u.ex?.length)")
    assert page.evaluate("KotoCatalog.some(u=>u.charge?.length&&u.leader&&u.traits?.length&&u.blessingCombo)")
    assert page.evaluate("KotoCatalog.some(u=>u.passiveCombo)")
    assert page.evaluate("KotoCatalog.some(u=>u.shiftNames?.length&&u.fullName) && KotoCatalog.some(u=>u.collab&&u.rar_d==='special')")
    context.set_offline(False)
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    page.wait_for_timeout(400)
    assert not requests
    page.reload()
    page.wait_for_selector('#mainContent')
    page.wait_for_timeout(400)
    assert not requests
    page.click('[data-page=more]')
    page.click('#checkSync')
    page.wait_for_function("!KotoSync || document.querySelector('.app-header').nextElementSibling.hidden===false")
    for _ in range(100):
        if len(saved)==4 and not saved["catalog"].startswith("0"*40): break
        page.wait_for_timeout(100)
    assert all(saved[k][41:]==v for k,v in files.items())
    assert all('/'+'f'*40+'/' in url for url in requests if 'raw.githubusercontent.com' in url)
    context.set_offline(True)
    page.reload()
    page.wait_for_selector('#mainContent')
    assert page.evaluate("KotoCatalog.some(u=>u.id==='99999'&&u.name==='テスト'&&u.quests.includes('neiro-sub'))")
    before = saved.copy()
    live.clear()
    files['characters']='[{}]'
    files['words']='broken'
    files['catalog']='[{}]'
    requests.clear()
    context.set_offline(False)
    page.click('[data-page=more]')
    assert not requests
    page.click('#checkSync')
    for _ in range(100):
        if len(requests)>=8: break
        page.wait_for_timeout(100)
    page.wait_for_timeout(500)
    assert len(requests)==8 and saved==before and not errors, (requests,errors)
    print('Offline startup, reconnect, manual-only sync, offline reload and invalid update checks passed')
