import subprocess,sys,os,re,json
import numpy as np
from concurrent.futures import ThreadPoolExecutor
root=sys.argv[1]; files=[os.path.join(d,f) for r in ('v','c') for d,_,fs in os.walk(f'{root}/{r}') if '.git' not in d for f in fs if f.endswith('.wav')]
def one(p):
    raw=subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','1','-ar','22050','-f','f32le','-'],capture_output=True).stdout
    x=np.frombuffer(raw,np.float32); n=16384; sec=len(x)/22050
    hz=0
    if len(x)>n*1.3:
        s=x[len(x)//3:][:n]; s=s if len(s)==n else x[-n:]
        F=np.abs(np.fft.rfft(s*np.hanning(n),4*n))
        m=re.search(r'_([A-G]#?)(\d)[_.]',p)
        if m:
            k='C C# D D# E F F# G G# A A# B'.split().index(m[1]); best=0
            for o in (int(m[2])+1,int(m[2])+2,int(m[2])):   # octave names differ: find the one whose overtones are there
                f=440*2**((12*o+k-69)/12)
                score=0
                for cents in range(-60,61,3):
                    g=f*2**(cents/1200); bins=[int(round(g*h*4*n/22050)) for h in range(1,9)]
                    v=sum(np.sqrt(F[b]) for b in bins if b<len(F)); odd=sum(np.sqrt(F[bins[h]]) for h in (0,2,4) if bins[h]<len(F))
                    v=v+odd
                    if v>best: best=v; hz=g
    return p,dict(sec=round(sec,2),hz=round(float(hz),2),peak=round(float(np.abs(x).max()),3) if len(x) else 0)
with ThreadPoolExecutor(6) as ex: out=dict(ex.map(one,files))
json.dump(out,open(root+'/scan.json','w'))
import collections
g=collections.defaultdict(list)
for p,i in sorted(out.items()): g[os.path.dirname(p)[len(root)+1:]].append(f"{os.path.basename(p)[-24:-4]}:{i['sec']}s/{i['hz']}/{i['peak']}")
for d,l in g.items(): print(d,len(l),' '.join(l[:9]))
