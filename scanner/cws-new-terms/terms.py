"""Find terms concentrated in recently launched extensions.
Usage: python3 terms.py items.json [more_items.json ...] > terms.json"""
import sys,json,time,re,collections
STOP=set("for the and with your to of in on by a an ai - & pro free extension chrome tool tools new best easy simple app web browser online page tab".split())
SPAM=('theme','wallpaper','new tab','vpn','adblock','ad block','game','hd ')
def load(paths):
    acc={}
    for p in paths:
        for k,v in json.load(open(p)).items(): acc.setdefault(k,v)
    return list(acc.values())
def grams(n):
    t=re.findall(r'[a-z0-9][a-z0-9\.]*',(n or '').lower())
    g=set(w for w in t if w not in STOP and len(w)>3)
    for k in (2,3):
        for i in range(len(t)-k+1):
            w=t[i:i+k]
            if w[0] in STOP or w[-1] in STOP: continue
            g.add(' '.join(w))
    return g
def find(its,now=None,new_days=45,old_days=90,min_items=3):
    now=now or time.time()
    old=collections.Counter(); new=collections.defaultdict(list)
    for x in its:
        if not x.get('created'): continue
        n=(x['name'] or '').lower()
        if any(s in n for s in SPAM): continue
        if (x.get('cat') or '').split('/')[0] not in('productivity','make_chrome_yours','lifestyle'): continue
        age=(now-x['created'])/86400
        g=grams(x['name'])
        if age>old_days:
            for k in g: old[k]+=1
        elif age<=new_days:
            for k in g: new[k].append(x)
    res=[]
    for k,v in new.items():
        pubs=set((a.get('site') or a['id']) for a in v)
        if len(v)>=min_items and len(pubs)>=min(3,min_items) and old[k]<=len(v)/3:
            ages=sorted(int((now-a['created'])/86400) for a in v)
            res.append(dict(term=k,n_new=len(v),n_old=old[k],users=sum(a['users'] or 0 for a in v),top=max(a['users'] or 0 for a in v),
                first_days_ago=ages[-1],last_days_ago=ages[0],examples=[a['name'][:60] for a in sorted(v,key=lambda a:-(a['users'] or 0))[:3]]))
    res.sort(key=lambda r:(-r['users'],-r['n_new']))
    # drop n-grams subsumed by a longer/shorter one with the same item count
    return res
if __name__=="__main__":
    r=find(load(sys.argv[1:]))
    json.dump(r,sys.stdout,ensure_ascii=False,indent=0)
