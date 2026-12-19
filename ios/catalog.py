"""Build the app-only Kotodaman DB index, caching details by stable unit ID."""
from scripts.update_characters import URL, clean_units
from urllib.request import urlopen, Request
from html import unescape
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
import gzip, json, re, time, subprocess, os

SITE = 'https://www.kotodaman-db.com/'
def read(url):
    req = Request(url,headers={'User-Agent':'Mozilla/5.0','Referer':SITE+'?post_type=character','Accept-Encoding':'gzip'})
    with urlopen(req,timeout=35) as response:
        data = response.read()
        if response.headers.get('Content-Encoding') == 'gzip':
            data=gzip.decompress(data)
        return data.decode()

def plain(text):
    text=re.sub(r'<img[^>]*?alt="([^"]*)"[^>]*>',r'\1',text)
    return ' '.join(unescape(re.sub('<[^>]*>','',text)).split())

def git(*args):
    return subprocess.check_output(['git',*args],text=True).strip()

def publish(units):
    path=Path('/tmp/catalog.json')
    path.write_text(json.dumps(units,ensure_ascii=False,separators=(',',':')))
    blob=git('hash-object','-w',str(path))
    tree=subprocess.check_output(['git','mktree'],input=f'100644 blob {blob}\tcatalog.json\n',text=True).strip()
    base=os.getenv('BASE')
    if base and git('rev-parse',base+'^{tree}')==tree:
        return
    commit=git('-c','user.name=github-actions[bot]','-c','user.email=41898282+github-actions[bot]@users.noreply.github.com',
               'commit-tree',tree,*(['-p',base] if base else []),'-m','Refresh iOS character data')
    git('push','origin',commit+':refs/heads/ios-catalog')
    os.environ['BASE']=commit

def details(html):
    def field(pattern,body=html):
        match=re.search(pattern,body,re.S)
        return plain(match[1]) if match else ''
    card=html.split('class="skill-card card-sugo"',1)[-1].split('class="skill-card ',1)[0]
    conditions=[plain(c.replace('<span class="cond-and">',' + <span>')) for c in re.findall(r'class="condition-line">(.*?)</div>',card,re.S)]
    if 'class="skill-card card-sugo"' not in html:
        # Special units may have stats with no Sugowaza card at all.
        race=field(r'<dt>種族</dt>.*?<dd>(.*?)</dd>')
        attribute=field(r'<dt>属性</dt>.*?<dd>(.*?)</dd>')
        if not (race or attribute):
            raise ValueError('Unrecognized detail page')
        return dict(attribute=attribute,race=race,conditions=[],effects=[],checked=int(time.time()))
    # Some cards list effects without a trigger. Keep the trigger unknown.
    headings=[plain(h) for h in re.findall(r'<li class="tab-btn[^"]*"[^>]*>(.*?)</li>',card,re.S)]
    effects=[]
    panel=-1
    for hit in re.finditer(r'<div class="tab-panel[^"]*"|class="skill-effect-line[^"]*">(.*?)</div>',card,re.S):
        if hit[1] is None:
            panel+=1
            continue
        label=headings[panel]+' · ' if 0<=panel<len(headings) else ''
        effects.append(label+plain(hit[1]).replace('（詳細はこちら）','').strip())
    if not effects and not conditions:
        raise ValueError('Empty skill')
    return dict(attribute=field(r'<dt>属性</dt>.*?<dd>(.*?)</dd>'),
                race=field(r'<dt>種族</dt>.*?<dd>(.*?)</dd>'),
                leader=field(r'badge-leader">.*?class="skill-text[^"]*">(.*?)</div>'),
                skill=field(r'skill-proper-name">(.*?)</span>',card),
                conditions=conditions,
                effects=effects,checked=int(time.time()))

def ex_skills(html):
    """Keep each EX accordion separate, including its conditional description."""
    if '<dt>種族</dt>' not in html and '<dt>属性</dt>' not in html:
        raise ValueError('Unrecognized character page')
    result=[]
    for section in re.split(r'class="skill-card card-ex"',html)[1:]:
        card=section.split('class="skill-card ',1)[0]
        for part in re.split(r'class="ex-accordion-container"',card)[1:] or [card]:
            def value(cls):
                hit=re.search(r'class="'+cls+r'"[^>]*>(.*?)</(?:span|div)>',part,re.S)
                return plain(hit[1]).strip('<>') if hit else ''
            detail=[plain(re.sub(r'<br\s*/?>',' ',d)) for d in
                    re.findall(r'class="ex-detail-text"[^>]*>(.*?)</div>',part,re.S)]
            skill=dict(name=value('skill-proper-name'),kind=value('ex-skill-name'),
                       priority=value('ex-priority-text'),effect=value('ex-description'),details=detail)
            if not (skill['kind'] or skill['name']):
                raise ValueError('Unknown EX layout')
            result.append(skill)
    if len(result)!=html.count('class="ex-skill-name"'):
        raise ValueError('EX count mismatch')
    return result

def deck_skills(html):
    def lines(name,body):
        return [plain(line) for line in re.findall(
            r"""class=["']"""+name+r"""["'][^>]*>(.*?)</div>""",body,re.S)]
    leader=' '.join(lines('leader-effect-line',html))
    charges=[]
    traits=[]
    for card in html.split('class="skill-card ')[1:]:
        if card.startswith('card-charge"'):
            header=lines('ex-header-line',card)
            charges.append(' '.join(header+lines('skill-effect-line',card)))
        elif card.startswith('card-trait '):
            traits.extend(lines('skill-effect-line',card))
    return dict(leader=leader,charge=charges,traits=traits)

def combo(tags):
    values=[int(tag[4:]) for tag in tags if re.fullmatch(r'コンボ＋\d+',tag)]
    return max(values,default=None if 'コンボ＋' in tags else 0)

def shift_names(page):
    names=[]
    for section in re.split(r'モードシフト先[：:]',page)[1:]:
        name=plain(re.split(r'</div>|</li>|<br',section)[0]).strip()
        if name and len(name)<100:names.append(name)
    return list(dict.fromkeys(names))

def collaboration(item):
    from urllib.parse import unquote
    series=set('kamen-rider monster-strike jujutsu-kaisen demon-slayer evangelion bluelock dandadan tensura kingdom hagaren one-punch-man tokyo-ghoul 推しの子 sanrio the-apothecary-diaries the-seventh-prince daemons-of-the-shadow-realm mushijingi tenipri chainsaw-man'.split())
    return any(unquote(event) in series or 'コラボ' in unquote(event) for event in item.get('events',[]))

def fetch(uid):
    time.sleep(1)
    try:
        page=read(SITE+'character/'+uid+'/')
        return uid,{**details(page),**deck_skills(page),'shiftNames':shift_names(page),'ex':ex_skills(page)}
    except Exception as error:
        print(uid,str(error)[:100])
        return uid,None

def quest_labels(page):
    return {key:plain(label) for key,label in re.findall(
        r'<input[^>]*name="tx_quest\[\]"[^>]*value="([^"]+)"[^>]*>\s*<span class="term-name">(.*?)</span>',
        page,re.S)}

def main():
    labels={}
    try:
        labels=quest_labels(read(SITE+'?post_type=character'))
        if not labels: raise ValueError('Quest labels unavailable')
    except (ValueError,OSError) as error:
        print(f'::warning::Keeping cached quest labels: {error}')
    for attempt in range(3):
        try:
            data=json.loads(read(URL))
            break
        except (OSError,ValueError) as error:
            print(f"::warning::Kotodaman DB feed attempt {attempt+1} failed: {type(error).__name__} {str(error)[:100]}")
            if attempt==2: raise
            time.sleep(5*(attempt+1))
    print(f"::notice::Kotodaman DB supplied {len(data)} records")
    previous=Path('/tmp/previous.json')
    cache={u['id']:u for u in json.loads(previous.read_text())} if previous.exists() else {}
    for unit in cache.values():
        for key,name in unit.get('questLabels',{}).items():
            labels.setdefault(key,name)
    if len(data)<len(cache): raise ValueError('Feed shrank')
    units={}
    for item,basic in zip(data,clean_units(data)):
        uid=str(int(item['id']))
        for key in ('rar_t','events','acq','pre_name','ano_name'):
            cache.get(uid,{}).pop(key,None)
        quests=item.get('quests',cache.get(uid,{}).get('quests',[]))
        if not isinstance(quests,list) or not all(isinstance(q,str) for q in quests):
            raise ValueError('Unexpected quest data')
        keys={key for q in quests for key in (q,q.rsplit('-',1)[0])}
        units[uid]={**cache.get(uid,{}),'quests':quests,
            'questLabels':{key:labels[key] for key in sorted(keys) if key in labels},
            'collab':collaboration(item),**basic,'id':uid,
            'fullName':unescape(item['name']),'shiftTags':[x for k in ('trait1_jp','trait2_jp','blessing_jp') for x in item.get(k,[]) if 'シフト' in x],
            'passiveCombo':sum(combo(item.get(key) or []) or 0 for key in ('trait1_jp','trait2_jp')),
            'blessingCombo':combo(item.get('blessing_jp') or []),**{k:item.get(k) for k in
            ['date','rar_d','thumb_url','name_ruby','group_jp','rar','hp99','atk99','gimmick_en','gimmick_jp','ls_hp','ls_atk','chars']}}
    missing=[k for k,u in units.items() if 'conditions' not in u or 'effects' not in u or 'ex' not in u or 'charge' not in u or (u['shiftTags'] and 'shiftNames' not in u)]
    missing.sort(key=lambda uid: {'grand':0,'dream':0,'miracle':1,'legend':2,'special':3}.get(units[uid]['rar_d'],4))
    # Keep new names and playable letters available even during a detail-page outage.
    publish(list(units.values()))
    # Revisit a bounded batch of older cards on each update.
    stale=sorted((k for k,u in units.items() if k not in missing and time.time()-u.get('checked',0)>30*86400),
                 key=lambda k:units[k].get('checked',0))
    missing.extend(stale[:15])
    # Small parallelism, pause between requests and checkpoint for incremental updates.
    with ThreadPoolExecutor(max_workers=3) as pool:
        for i in range(0,len(missing),45):
            batch=missing[i:i+45]
            successes=0
            for uid,result in pool.map(fetch,batch):
                if result:
                    # If a redesigned page loses a field, preserve its previous data.
                    units[uid].update({k:v for k,v in result.items() if v or not units[uid].get(k)})
                    successes+=1
            if not successes: raise ValueError('No detail pages parsed')
            publish(list(units.values()))

if __name__=='__main__':
    try:
        main()
    except Exception as error:
        print(f"::error::Catalog refresh failed: {type(error).__name__} {str(error)[:150]}")
        raise
