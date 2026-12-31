"""Run with Python, Pillow, ziglang 0.13, Noto CJK and ld64.lld 19."""
from pathlib import Path
from tempfile import TemporaryDirectory
import hashlib, os, plistlib, shutil, subprocess, sys, zipfile
from PIL import Image, ImageDraw, ImageFont

root = Path(__file__).resolve().parents[1]
tmp = TemporaryDirectory()
work = Path(tmp.name)
app = work/'Payload/KotoDict.app'
app.mkdir(parents=True)
# Link only the system APIs used by main.m. All implementations come from iOS.
libs = {
    '/usr/lib/libSystem.B.dylib': ('dyld_stub_binder _dispatch_async _dispatch_get_global_queue __dispatch_main_q __NSConcreteStackBlock __Block_object_assign __Block_object_dispose', ''),
    '/usr/lib/libobjc.A.dylib': ('__objc_empty_cache _objc_alloc _objc_alloc_init _objc_autoreleasePoolPop _objc_autoreleasePoolPush _objc_msgSend _objc_release _objc_setProperty_nonatomic', ''),
    'CoreFoundation': ('___CFConstantStringClassReference', ''),
    'Foundation': ('_NSHomeDirectory', 'NSObject NSBundle NSString NSData NSArray NSDictionary NSURL NSURLRequest NSURLSession NSFileManager NSMutableArray'),
    'Vision': ('', 'VNRecognizeTextRequest VNImageRequestHandler'),
    'UIKit': ('_UIApplicationMain _UIImagePNGRepresentation', 'UIImage UIPasteboard UIResponder UIScreen UIViewController UIWindow UISelectionFeedbackGenerator'),
    'WebKit': ('', 'WKWebView WKWebViewConfiguration WKContentWorld')
}
stubs = []
for name, (symbols, classes) in libs.items():
    path = name if name.startswith('/') else f'/System/Library/Frameworks/{name}.framework/{name}'
    stub = work / (Path(name).stem+'.tbd')
    data = f"""--- !tapi-tbd
tbd-version: 4
targets: [ arm64-ios ]
install-name: {path}
exports:
  - targets: [ arm64-ios ]
"""
    for key, names in [('symbols',symbols),('objc-classes',classes)]:
        if names:
            data += f"    {key}: [ {', '.join(names.split())} ]\n"
    stub.write_text(data+'...\n')
    stubs.append(stub)
subprocess.run([sys.executable,'-m','ziglang','cc','-target','aarch64-ios.15.0','-O2','-fblocks','-c',root/'ios/main.m','-o',work/'main.o'],check=True)
subprocess.run([os.getenv('LD64','ld64.lld'),'-arch','arm64','-platform_version','ios','15.0','17.0','-no_adhoc_codesign','-o',app/'KotoDict',work/'main.o',*stubs],check=True)
info = dict(CFBundleIdentifier='io.github.dragonicbear.kotodict',CFBundleExecutable='KotoDict',
    CFBundleName='KotoDict',CFBundleDisplayName='KotoDict',CFBundlePackageType='APPL',
    CFBundleShortVersionString='1.27.0',CFBundleVersion='35',MinimumOSVersion='15.0',
    CFBundleSupportedPlatforms=['iPhoneOS'],UIDeviceFamily=[1,2],LSRequiresIPhoneOS=True,
    NSPhotoLibraryUsageDescription='Choose a Kotodaman screenshot to read the board on this device.',
    NSCameraUsageDescription='Capture a board to read its letters on this device.',
    UILaunchScreen={},UIRequiresFullScreen=True,CFBundleIconFiles=['Icon60','Icon76','Icon83'])
(app/'Info.plist').write_bytes(plistlib.dumps(info))
icon = Image.new('RGB',(512,512),'#ffdf72')
font = ImageFont.truetype('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',400)
ImageDraw.Draw(icon).text((256,234),'こ',font=font,anchor='mm',fill='#54401a')
for name,size in [('Icon60@2x',120),('Icon60@3x',180),('Icon76@2x',152),('Icon83@2x',167)]:
    icon.resize((size,size),Image.Resampling.LANCZOS).save(app/(name+'.png'))
shutil.copytree(root/'vendor',app/'vendor')
shutil.copy(root/'ui.css',app)
shutil.copy(root/'ios/glass.css',app)
shutil.copy(root/'pattern-history.js',app)
shutil.copy(root/'ios/sync.js',app)
html = (root/'index.html').read_text().replace('</head>','<style>#app {padding-top:calc(12px + env(safe-area-inset-top))}</style><link rel="stylesheet" href="glass.css"></head>')
# Lock the guest web view to device width, keeping safe-area insets on rotation.
viewport='width=device-width, initial-scale=1.0, viewport-fit=cover'
assert html.count(viewport)==1
html=html.replace(viewport,'width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover')
# Classic scripts work under file:// without enabling cross-origin file access.
for key,request in [('words',"fetch('https://raw.githubusercontent.com/DragonicBear/KotoDict/refs/heads/main/words.json')"),('characters',"fetch('characters.json',{cache:'no-cache'})")]:
    expr = request+".then(r=>{if(!r.ok)throw Error('e');return r.json();})"
    assert html.count(expr)==1
    html = html.replace(expr,f'KotoSync.load("{key}")' )
    html = html.replace('</head>',f'<script src="{key}.js"></script></head>')
    data = (root/(key+'.json')).read_bytes()
    sha = hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()
    (app/(key+'.js')).write_bytes(f'window.sha_{key}="{sha}";window.koto_{key}='.encode()+data+b';')
assert 'fetch(' not in html
# Keep the website's dictionary, theme helpers, kana conversion and popup.
# The app has its own word-only UI and storage, independent of old board filters.
def section(start,end):
    first=html.index(start)
    return html[first:html.index(end,first)]

search_markup=(section('<div class="text-filter-container">','<div class="results">')
               + '<div id="wordDeck"><label><input type="checkbox" id="useDeck" aria-describedby="deckHint"><span id="deckLabel"></span></label><label><input type="checkbox" id="letterEx" disabled><span id="letterExLabel"></span></label><small id="deckHint" hidden></small></div>'
               +section('<details id="filtersSection"','<div class="text-filter-container">')
               +section('<div class="results">','let pi,ri,ss,ts,')
               +section('let themeToggleBtn,','let friendInput;')
               +section('function getAllThemes()', '// Maximum one-to-one matching')
               +section('function createUnitCounter(', 'function gm(')
               +section('function normalizeUnitSearch(', 'function setupCharAutocomplete(')
               +section('function swp(bs)', '\n')
               +'\n'+(root/'ios/word-search.js').read_text()+'\n')
html=(html[:html.index('<details id="boardSection"')]+search_markup
      +html[html.index("document.getElementById('loadingMsg').style.display='block';"):])
html=html.replace('<span class="section-number" aria-hidden="true">03</span>', '')
html=html.replace('id="textSearch" class=', 'id="textSearch" enterkeyhint="search" class=')
html=html.replace(section('<p class="section-help" id="patternHelp">','<span id="patternHistoryStatus"'),'')
html=html.replace('aria-describedby="patternHelp">','''>
<button id="clearBtn" type="button" aria-label="Clear search">×</button>
<button type="button" id="savePattern" aria-label="Save pattern" title="Save pattern" disabled>
<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4Q5 2 7 2H17Q19 2 19 4V21L12 16Z M9 9H15 M12 6V12"/></svg></button>''')
html=html.replace('<span id="patternHistoryStatus"', '<div class="pattern-save-row"><span id="patternHistoryStatus"')
html=html.replace('>Pattern</label>', '>Word search</label>')
assert html.count('init();})')==1 and html.count('    ld(),')==1
html=html.replace('    ld(),','    ld(), KotoSync.load("catalog").then(rows=>window.KotoCatalog=rows),')
html=html.replace('init();})','''const known=new Set(characters.map(c=>c.name+'|'+c.hiragana));
for(const c of window.KotoCatalog){
    if(!known.has(c.name+'|'+c.hiragana))characters.push({name:c.name,hiragana:c.hiragana});
}
init();
startCompanion({updateWordDeck,characters,words:d,find:fw,map:wordThemeMap,kana:normalizeKanaInput,
    themes:getAllThemes()});
})''')
data=(root/'ios/catalog.json').read_bytes()
sha=hashlib.sha1(f'blob {len(data)}\0'.encode()+data).hexdigest()
(app/'catalog.js').write_bytes(f'window.sha_catalog="{sha}";window.koto_catalog='.encode()+data+b';')
shutil.copy(root/'ios/companion.css',app)
html=html.replace('</head>', '<link rel="stylesheet" href="companion.css"><script src="catalog.js"></script></head>')
for script in ['engine','decks','quests','recommendations','glyphs','forms','hand-reader','hand-vision','gimmick-vision','scanner','japanese','portraits','companion']:
    shutil.copy(root/('ios/'+script+'.js'),app)
    html=html.replace('</head>', f'<script src="{script}.js"></script></head>')
html = html.replace('</head>', '<script src="sync.js"></script></head>')
(app/'index.html').write_text(html)
with zipfile.ZipFile('KotoDict.ipa','w',zipfile.ZIP_DEFLATED) as archive:
    for file in app.rglob('*'):
        if file.is_file():
            archive.write(file,file.relative_to(work))
