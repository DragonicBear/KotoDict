"""Run in the extracted IPA. Exercise WebKit messages with a simulated native store."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import base64, hashlib, json

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium')
    context=browser.new_context(viewport={'width':390,'height':844})
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(e))
    page.route('**/*',lambda r:r.fulfill(path=Path(r.request.url.split('test/')[1])) if r.request.url.startswith('https://app.test/') else r.abort())
    page.add_init_script("""window.webkit={messageHandlers:{}};
        window.calls=[];
        const native=window.webkit.messageHandlers;
        const read=url=>localStorage.getItem(url)||'';
        native.portraitIndex={postMessage:async urls=>{
            window.urls=urls;
            return urls.filter((url,i)=>read(url)||i>=8);
        }};
        native.cachedPortrait={postMessage:async url=>{calls.push('cached');return read(url)}};
        native.portrait={postMessage:async url=>{
            calls.push('view');
            localStorage.setItem(url,window.png);
            return window.png;
        }};
        native.savePortrait={postMessage:async url=>{
            calls.push('save');
            if(window.fail&&url===urls[4])throw Error('HTTP 404');
            localStorage.setItem(url,window.png);
            return 'saved';
        }};
        native.github={postMessage:async url=>{
            calls.push(url);
            if(url.includes('api.github.com'))throw Error('HTTP 403');
            if(url.includes('kotodaman-db.com'))return await getData('feed');
            const key=url.split('/').pop().split('.')[0];
            if(key==='catalog'&&window.fail)throw Error('HTTP 503');
            return await getData(key);
        }};
        for(const key of ['words','characters','catalog','feed']){
            native[key]={postMessage:async data=>{if(data)window[key+'Saved']=data.slice(0,40);return data?'saved':''}};
        }
    """)
    files={key:Path(key+'.js').read_text().split('=',2)[2][:-1] for key in ['characters','words','catalog']}
    files['feed']=files['catalog']
    files['characters']+=' '
    page.expose_function('getData',lambda key:files[key])
    page.goto('https://app.test/index.html')
    page.wait_for_selector('#companion nav')
    png=base64.b64encode(Path('Icon60@2x.png').read_bytes()).decode()
    page.evaluate('value=>window.png=value',png)
    page.click('[data-page=more]')
    page.wait_for_selector('#portraitPanel button:enabled')
    assert page.evaluate('calls.length')==0
    page.evaluate('window.fail=true')
    page.click('#portraitPanel button')
    page.click('#portraitPanel button')
    page.wait_for_function("document.querySelector('#portraitPanel button').textContent==='Resume download'")
    page.click('#portraitPanel button')
    page.wait_for_function("document.querySelector('#portraitPanel button').textContent==='Retry missing portraits'")
    assert page.evaluate("calls.filter(c=>c==='save').length")==8
    page.evaluate('window.fail=false')
    page.click('#portraitPanel button')
    page.wait_for_function("document.querySelector('#portraitPanel button').textContent==='All portraits saved'")
    assert page.evaluate("calls.filter(c=>c==='save').length")==9
    page.evaluate('window.fail=true')
    page.click('#checkSync')
    page.wait_for_function("!document.querySelector('#checkSync').disabled")
    status=page.inner_text('#syncResult')
    assert 'HTTP 503' in status and 'Words · Up to date' in status and 'Characters · Saved' in status,status
    data=files['characters'].encode()
    assert page.evaluate('window.charactersSaved')==hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()
    assert page.is_visible('#applySync')
    page.evaluate('window.fail=false')
    page.click('#checkSync')
    page.wait_for_function("!document.querySelector('#checkSync').disabled")
    assert page.inner_text('#syncResult').count('Up to date')==4,page.inner_text('#syncResult')
    assert page.inner_text('#lastCheck')!='Not checked yet'
    page.click('[data-page=units]')
    page.wait_for_selector('img.portrait')
    assert page.evaluate("calls.includes('view')")
    context.set_offline(True)
    page.reload()
    page.click('[data-page=units]')
    page.wait_for_selector('img.portrait')
    assert page.evaluate("calls.includes('cached')&&!calls.includes('view')")
    assert page.evaluate("document.querySelector('img.portrait').naturalWidth>0")
    assert not errors,errors
    print('Native fallback, partial sync, portrait pause/resume, retry and offline display passed')
