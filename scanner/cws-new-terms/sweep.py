"""Run seed queries (and any extra terms file) on the store search and merge items into items.json.
Usage: python3 sweep.py DATA_DIR [extra_terms.txt] [max_seconds]"""
import sys,json,time,os,urllib.parse,concurrent.futures as cf
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from cws import get,blobs,items
from seeds import queries
D=sys.argv[1]; os.makedirs(D,exist_ok=True)
qs=queries()
if len(sys.argv)>2 and os.path.exists(sys.argv[2]): qs+=[l.strip() for l in open(sys.argv[2]) if l.strip()]
budget=int(sys.argv[3]) if len(sys.argv)>3 else 1500
P=D+'/items.json'; Q=D+'/done.json'
acc=json.load(open(P)) if os.path.exists(P) else {}
done=set(json.load(open(Q))) if os.path.exists(Q) else set()
todo=[q for q in dict.fromkeys(qs) if q not in done]
t0=time.time(); errs=0
def run(q):
    for t in range(3):
        try:
            a={}
            for b in blobs(get("https://chromewebstore.google.com/search/"+urllib.parse.quote(q)+"?hl=en")): items(b,a)
            return q,a
        except Exception: time.sleep(2+4*t)
    return q,None
with cf.ThreadPoolExecutor(6) as ex:
    for q,a in ex.map(run,todo):
        if a is None: errs+=1
        else:
            done.add(q)
            for k,v in a.items():
                v['seen']=int(time.time()); v.setdefault('qs',[]); o=acc.get(k)
                v['qs']=sorted(set((o or {}).get('qs',[])+[q]))[:8]; acc[k]=v
        if time.time()-t0>budget: break
json.dump(acc,open(P,'w')); json.dump(sorted(done),open(Q,'w'))
print("done",len(done),"/",len(set(qs)),"items",len(acc),"errs",errs,"sec",int(time.time()-t0))
