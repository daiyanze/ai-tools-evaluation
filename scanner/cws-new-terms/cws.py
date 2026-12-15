import re,json,sys,urllib.request,urllib.parse,gzip,time
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131 Safari/537.36"
def get(u):
    r=urllib.request.Request(u,headers={"User-Agent":UA,"Accept-Encoding":"gzip","Accept-Language":"en-US"})
    with urllib.request.urlopen(r,timeout=40) as f:
        b=f.read()
        if f.headers.get("Content-Encoding")=="gzip": b=gzip.decompress(b)
    return b.decode("utf8","ignore")
def blobs(h):
    out=[]
    for m in re.finditer(r"AF_initDataCallback\(\{key: '(ds:\d+)'.*?data:(.*?), sideChannel: \{\}\}\);",h,re.S):
        try: out.append(json.loads(m.group(2)))
        except Exception as e: pass
    return out
def items(o,acc):
    if isinstance(o,list):
        if len(o)>15 and isinstance(o[0],str) and re.fullmatch(r'[a-p]{32}',o[0]) and isinstance(o[2],str):
            acc[o[0]]=dict(id=o[0],name=o[2],rating=o[3],nr=o[4],desc=o[6],site=o[7],cat=(o[11] or [None])[0] if len(o)>11 else None,users=o[14] if len(o)>14 else None,created=(o[17] or [None])[0] if len(o)>17 and isinstance(o[17],list) else None)
            return
        for x in o: items(x,acc)
if __name__=="__main__":
    acc={}
    h=get(sys.argv[1])
    for b in blobs(h): items(b,acc)
    print(len(acc))
    for v in list(acc.values())[:5]: print({k:v[k] for k in ('name','rating','nr','users','cat','created')})
    # look for continuation tokens
    print(re.findall(r'"([A-Za-z0-9_\-=]{40,200})"',h)[:5])
