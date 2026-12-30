"""Music for the opening, from CC0 recordings (github.com/sgossner/VSCO-2-CE and /VCSL, Versilian Studios).
python3 -I scan.py DIR/vsco, then python3 -I arrange.py DIR SITE_PACKAGES 1..8 | rest | nova | novarest | out | novaout. DIR/vsco/v and /c hold the two libraries (their paths are in scan.json);
DIR/raw and DIR/intros take the results: 2-trembling is src/opening/crescendo.mp3, the named ones are there under their own names. Needs ffmpeg, numpy, scipy."""
import sys; sys.path.append(sys.argv[2])
import json,os,re,subprocess,collections
import numpy as np
from scipy.signal import fftconvolve,resample_poly,butter,sosfilt
S=sys.argv[1]; R=44100; TOP=6.4; LONG=13.95; N=int(LONG*R); T=np.arange(N)/R
scan=json.load(open(S+'/vsco/scan.json')); K='C C# D D# E F F# G G# A A# B'.split()
hz=lambda m:440*2**((m-69)/12)
def load(p):
    raw=subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','2','-ar',str(R),'-f','f32le','-'],capture_output=True).stdout
    x=np.frombuffer(raw,np.float32).reshape(-1,2).astype(np.float64); e=np.abs(x).max(1); k=np.argmax(e>e.max()*.04); return x[max(0,k-400):]
def bank(sub,soft,loud,pat=r'_([A-G]#?)(\d)[_.]'):
    rows=[]
    for p,i in scan.items():
        if os.path.dirname(p).endswith(sub):
            m=re.search(pat,p); n=K.index(m[1])+12*int(m[2])
            if i['hz']: rows.append((p,n,69+12*np.log2(i['hz']/440)))
    off=collections.Counter(round((d-n)/12)*12 for _,n,d in rows).most_common(1)[0][0]
    out={'s':[],'l':[]}
    for p,n,d in rows:
        true=n+off+((d-n+6)%12-6)
        if 'rem' in sub.split('/')[-1].lower():
            if abs(true-n-off)>.3: continue
            d=true
        if abs(true-d)<.01 or abs(abs(true-d)-12)<.01:
            for k,t in (('s',soft),('l',loud)):
                if t in p: out[k].append((true,p))
    return out
B=dict(cello=bank('Cello Section/susvib','_v1','_v3'),viola=bank('Viola Section/susvib','_v1','_v2'),violin=bank('Violin Section/susVib','_v1','_v2'),bass=bank('Solo Contrabass/SusVib','_v1','_v3'),
 celloT=bank('Cello Section/trem','_v1','_v2'),violaT=bank('Viola Section/trem','_v1','_v2'),violinT=bank('Violin Section/Trem','_v1','_v2'),bassT=bank('Solo Contrabass/Trem','_v1','_v2'),
 horn=bank('F Horn/sus','_v1','_v2'),clar=bank('susLong','_v1','_v3'),flute=bank('Flute/susNV','_v1','_v3'),bassoon=bank('Bassoon/sus','_v1','_v2'),
 organ=bank('Pipe Organ/Quiet','_','Man3'),pedal=bank('Pipe Organ/Quiet Pedal','_','_'),vib=bank('Vibraphone/Bowed','_','_'),psal=bank('LongBow','_','_'),chime=bank('Hand Chimes','_','_'),harp=bank('Strings/Harp','_','_'))
organL=bank('Pipe Organ/Loud','_','_'); B['organ']['l']=organL['l']; B['pedal']['l']=bank('Pipe Organ/Loud Pedal','_','_')['l']
G=[]  # wine glasses: named loosely, so go by what they sound
for p in scan:
    if 'Wine Glasses' in p and 'Slow' in p:
        x=load(p)[:,0][R:R+65536]; F=np.abs(np.fft.rfft(x*np.hanning(65536),4*65536)); G.append((69+12*np.log2((np.argmax(F[1000:])+1000)*R/(4*65536)/440),p))
B['glass']={'s':G,'l':G}
cache={}
def tone(inst,layer,midi,long):
    """one recorded player holding a note for as long as wanted: takes joined under slow crossfades"""
    m,p=min(B[inst][layer],key=lambda q:abs(q[0]-midi))
    if p not in cache: cache[p]=load(p)
    x=cache[p]; r=2**((midi-m)/12)
    t=np.arange(0,len(x)-2,r); i=t.astype(int); f=(t-i)[:,None]; x=x[i]*(1-f)+x[i+1]*f
    e=np.sqrt(np.convolve((x**2).mean(1),np.ones(4410)/4410,'same')); body=np.nonzero(e>e.max()*.35)[0]; ref=np.sqrt((x[body[0]:body[-1]]**2).mean()); x=x/ref
    a,b=body[0]+int(.4*R),body[-1]-int(.15*R); want=round(long*R)
    if b-a<2.2*R or len(x[:b])>=want: return x[:want] if len(x)>=want else np.pad(x,((0,want-len(x)),(0,0)))
    out=np.zeros((want+len(x),2)); out[:b]=x[:b]; end=b; c=int(.9*R); up=np.sin(np.linspace(0,np.pi/2,c))[:,None]; dn=up[::-1]
    while end<want:
        out[end-c:end]*=dn; piece=x[a:b].copy(); piece[:c]*=up; out[end-c:end-c+len(piece)]+=piece; end+=len(piece)-c
    return out[:want]
X=np.clip(T/TOP,0,1)
def loud(depth=30,fall=3.6,pow=1.2): return 10**((-depth*(1-X)**pow-fall*np.maximum(0,T-TOP-.35))/20)*np.minimum(1,T/1.2)*np.minimum(1,(LONG-T)/1.8)
def pan(x,p):
    th=(p+1)*np.pi/4; m=x.mean(1,keepdims=True); w=.55*(x-m); return (m+w)*np.array([np.cos(th),np.sin(th)])*1.41
def held(mix,inst,midi,at,level,p,then=None,rise=1.6,bright=1.6):
    """at: when it comes in, in seconds. The players themselves go from soft to loud, not just the volume"""
    def lay(m,s,e,rise):
        n0,n1=int(s*R),min(N,int(e*R)); L=n1-n0; k=np.clip(X[n0:n1]**bright*1.0,0,1)[:,None]
        y=tone(inst,'s',m,L/R)[:L]*np.cos(k*np.pi/2)+tone(inst,'l',m,L/R)[:L]*np.sin(k*np.pi/2)
        g=np.minimum(1,np.arange(L)/(rise*R))*np.minimum(1,(L-np.arange(L))/(.5*R)); mix[n0:n1]+=pan(y*g[:,None]*level,p)
    if then: lay(midi,at,TOP+.35,rise); lay(then,TOP-.1,LONG,.45)
    else: lay(midi,at,LONG,rise)
def struck(mix,inst,midi,at,level,p):
    m,f=min(B[inst]['l'],key=lambda q:abs(q[0]-midi)); x=load(f); r=2**((midi-m)/12); t=np.arange(0,len(x)-2,r); i=t.astype(int); x=x[i]/np.abs(x).max()
    n0=int(at*R); L=min(len(x),N-n0); mix[n0:n0+L]+=pan(x[:L],p)*level
def once(mix,name,at,level,p=0,cut=None,peak=False):
    """a whole recording; with peak, `at` is where its loudest moment goes"""
    f=next(q for q in scan if q.endswith(name)); x=load(f); x=x/np.abs(x).max(); s=int(at*R)
    if peak: e=np.convolve((x**2).mean(1),np.ones(8820)/8820,'same'); s-=int(np.argmax(e))
    if s<0: x=x[-s:]; x[:R]*=np.linspace(0,1,R)[:,None]; s=0
    L=min(len(x),N-s); mix[s:s+L]+=pan(x[:L],p)*level
rng=np.random.default_rng(7)
def hall(sec=3.6,dark=2600):
    n=int(sec*R); t=np.arange(n)/R; ir=rng.standard_normal((n,2))*(np.exp(-t*6.9/sec)*np.minimum(1,t/.025))[:,None]
    ir=.75*sosfilt(butter(1,dark,fs=R,output='sos'),ir,axis=0); return ir/np.sqrt((ir**2).sum(0))
def finish(name,mix,wet=.5,sec=3.6,low=26):
    room=np.stack([fftconvolve(mix[:,c],h)[:N] for c,h in enumerate(hall(sec).T)],1); y=mix*(1-wet*.45)+room*wet
    y=sosfilt(butter(2,low,'high',fs=R,output='sos'),y,axis=0)*np.minimum(1,(LONG-T)/1.5)[:,None]; y=y/np.abs(y).max()*.5
    raw=f'{S}/raw/{name}.f32'; y.astype(np.float32).tofile(raw)
    src=['-f','f32le','-ar',str(R),'-ac','2','-i',raw]
    lv=subprocess.run(['ffmpeg',*src,'-af','loudnorm=print_format=json','-f','null','-'],capture_output=True,text=True).stderr; i=float(re.search(r'"input_i" : "(.*?)"',lv)[1])
    gain=min(-24.2-i, -2-20*np.log10(.5))
    subprocess.run(['ffmpeg','-v','error','-y',*src,'-af',f'volume={gain}dB','-b:a','160k','-map_metadata','-1',f'{S}/intros/{name}.mp3'],check=True)
    seg=[20*np.log10(np.sqrt((y[int(a*R):int((a+1)*R)]**2).mean())+1e-9) for a in range(0,13)]; e=np.convolve((y**2).mean(1),np.ones(R//2)/(R//2),'same')
    print(name,'gain %.1f'%gain,'fullest at %.1f s'%(np.argmax(e)/R),'loudness each second',[round(v-max(seg)) for v in seg],flush=True)
new=lambda:np.zeros((N,2))
def strings(m,t='',k=1.):
    for i,n,a,l,p,th in (('bass',38,0,.8,.25,0),('cello',45,.2,.6,.2,0),('cello',50,1,.6,-.3,0),('viola',57,1.8,.5,.35,0),('viola',64,2.5,.42,-.45,0),('viola',59,3.5,.45,.1,57),('violin',67,3.9,.4,.45,66),('violin',62,4.4,.4,-.25,0),('violin',74,5,.3,-.5,0),('violin',81,5.7,.13,.55,0),('bass',26,5.9,.55 if not t else 0,0,0)):
        if l: held(m,i+(t if i!='bass' else ''),n,a,l*k,p,th or None)
def a1(): m=new(); strings(m); finish('1-strings',m*loud()[:,None])
def a2(): m=new(); strings(m,'T'); finish('2-trembling',m*loud(32)[:,None],.45)
def a3():
    m=new()
    for i,n,a,l,p,th in (('pedal',38,0,.8,0,0),('organ',50,.1,.5,-.15,0),('organ',57,1.3,.45,.15,0),('organ',64,2.5,.4,-.2,0),('organ',59,3.5,.4,.1,57),('organ',67,4,.38,.2,66),('organ',62,4.6,.35,-.1,0),('organ',74,5.2,.3,0,0),('pedal',36+2-0,5.6,.5,0,0)): held(m,i,n,a,l,p,th or None)
    finish('3-organ',m*loud(24)[:,None],.35,4.6)
def a4():
    m=new()
    for i,n,a,l,p,th in (('bassoon',38,0,.7,.3,0),('horn',45,.3,.6,-.35,0),('horn',50,1,.55,-.2,0),('clar',57,1.8,.45,.2,0),('clar',64,2.6,.4,-.1,0),('horn',59,3.5,.45,-.4,57),('clar',67,4,.35,.35,66),('flute',74,4.8,.3,-.2,0),('flute',81,5.5,.18,.3,0),('horn',62,5,.5,-.3,0)): held(m,i,n,a,l,p,th or None)
    finish('4-horns-woodwinds',m*loud(28)[:,None],.5)
def a5():
    m=new()
    for i,n,a,l,p in (('glass',74,0,.5,-.3),('glass',69,.6,.5,.3),('vib',57,1.2,.6,-.1),('vib',62,2,.5,.25),('glass',76,3,.35,.5),('vib',66,3.6,.45,-.45),('psal',81,4.4,.2,.4),('vib',50,4,.6,0),('glass',81,5,.25,-.5)): held(m,i,n,a,l,p)
    m*=loud(22)[:,None]
    for j,n in enumerate((62,69,74,78)): struck(m,'chime',n,TOP-.05+.07*j,.8-.12*j,(-.4,.3,-.1,.5)[j])
    finish('5-glass',m,.5,4.2,60)
def a6():
    m=new(); r=new(); once(r,'Timpani2_Roll_v5_rr1_Sum.wav',0,.5,-.2); r*=loud(30,9)[:,None]; m+=r
    once(m,'susCymb1_cresc_7.5s.wav',TOP,.5,.25,peak=True); once(m,"gong_p.wav",TOP-.1,.5,-.1); once(m,'gong_p.wav',.2,.1,.3)
    finish('6-cymbal-gong',m*(10**(-3.2*np.maximum(0,T-TOP-.6)/20))[:,None],.35)
def a7():
    m=new()
    for i,n,a,l,p in (('bass',38,0,.6,.2),('cello',50,.8,.4,-.2),('viola',57,2.4,.3,.3),('violin',69,4.4,.2,-.4)): held(m,i,n,a,l,p)
    m*=loud(26)[:,None]*.8
    run=[38,45,50,54,57,62,64,66,69,74,76,78,81,86]
    for j,n in enumerate(run): x=(j/len(run)); struck(m,'harp',n,TOP*(1-(1-x)**1.25)*1.0,.25+.75*x**1.5,-.5+x)
    for j,n in enumerate((38,50,57,62,66,74,81,86)): struck(m,'harp',n,TOP+.045*j,.95,-.4+.1*j)
    finish('7-harp',m,.45)
def a8():
    m=new(); strings(m,'',.8)
    for i,n,a,l,p in (('horn',50,3,.4,-.4),('horn',57,3.8,.4,-.3),('horn',62,4.8,.4,-.45),('flute',81,5.2,.14,.2),('bassoon',38,2.5,.35,.3)): held(m,i,n,a,l,p)
    m*=loud()[:,None]; r=new(); once(r,'Timpani2_Roll_v5_rr1_Sum.wav',2.5,.35,.1); m+=r*(loud(30,9)*np.clip((T-2.5)/2,0,1))[:,None]*2
    once(m,'susCymb1_cresc_4s.wav',TOP,.35,.3,peak=True); once(m,'gong_p.wav',TOP,.3,-.2); finish('8-orchestra',m)

# What the game plays. The first screen is never left in silence: `rest` goes round for as long as it is up, `nova` and `novarest` are Cabeza Nova's, and the `out` ones close it.
def span(long,top):
    global LONG,TOP,N,T,X
    LONG=long; TOP=top; N=int(long*R); T=np.arange(N)/R; X=np.clip(T/top,0,1)
def soft(mix,inst,midi,s,e,level,p,rise=3.,fall=3.,layer='s'):
    """played quietly, from one moment to another"""
    n0,n1=int(s*R),min(N,int(e*R)); L=n1-n0; t=np.arange(L)/R
    g=np.sin(np.clip(t/rise,0,1)*np.pi/2)*np.sin(np.clip((L/R-t)/fall,0,1)*np.pi/2); mix[n0:n1]+=pan(tone(inst,layer,midi,L/R)[:L]*g[:,None]*level,p)
def room(mix,wet,sec=3.6): return mix*(1-wet*.45)+wet*np.stack([fftconvolve(mix[:,c],h)[:N] for c,h in enumerate(hall(sec).T)],1)
def keep(name,y,lufs,rate='112k'):
    y=sosfilt(butter(2,32,'high',fs=R,output='sos'),y,axis=0); y=y/np.abs(y).max()*.5; raw=f'{S}/raw/{name}.f32'; y.astype(np.float32).tofile(raw)
    src=['-f','f32le','-ar',str(R),'-ac','2','-i',raw]; lv=subprocess.run(['ffmpeg',*src,'-af','loudnorm=print_format=json','-f','null','-'],capture_output=True,text=True).stderr
    gain=lufs-float(re.search(r'"input_i" : "(.*?)"',lv)[1]); assert gain<4,gain
    subprocess.run(['ffmpeg','-v','error','-y',*src,'-af',f'volume={gain}dB','-b:a',rate,'-map_metadata','-1',f'{S}/intros/{name}.mp3'],check=True)
    v=[20*np.log10(np.sqrt((y[int(a*R):int((a+1)*R)]**2).mean())+1e-9) for a in range(len(y)//R)]; print(name,'gain %.1f'%gain,[round(q-max(v)) for q in v],flush=True)
ROUND=32; LAP=4; EDGE=.5
def ring(name,first,second,bass):
    """two chords, breathing in and out of each other; the end lies over the beginning, and half a second more on either side is the same again"""
    span(LAP+ROUND+LAP,1); m=new()
    for s,e,chord in ((0,21,first),(17,37,second),(33,40,first)):
        for i,n,l,p in chord: soft(m,i,n,s,e,l,p,3.6 if s else .5,3.6 if e<40 else .01)
    i,n,l,p=bass; soft(m,i,n,0,40,l,p,.5,.01)
    m=sosfilt(butter(2,4500,fs=R,output='sos'),room(m,.5),axis=0)[LAP*R:]; u=np.linspace(0,np.pi/2,LAP*R)[:,None]; y=m[:ROUND*R].copy(); y[:LAP*R]=y[:LAP*R]*np.sin(u)+m[ROUND*R:(ROUND+LAP)*R]*np.cos(u)
    k=int(EDGE*R); keep(name,np.concatenate([y[-k:],y,y[:k]]),-37,'96k')
def arest(): ring('rest',[('viola',57,.6,.3),('violin',62,.4,-.4),('viola',64,.45,-.2),('violin',69,.22,.45)],[('viola',59,.55,.3),('violin',62,.4,-.4),('violin',67,.35,.1),('violin',69,.18,.45)],('cello',50,.6,-.1))
def anovarest(): ring('novarest',[('horn',54,.5,-.35),('clar',62,.45,.25),('viola',57,.35,.4),('flute',69,.25,-.15)],[('horn',50,.5,-.35),('clar',59,.45,.25),('viola',55,.35,.4),('flute',66,.25,-.15)],('cello',47,.5,.1))
def anova():
    span(9,1.6); m=new()
    for i,n,a,l,p in (('cello',47,0,.6,.15),('horn',54,0,.6,-.35),('horn',59,.35,.5,-.25),('viola',62,.5,.4,.35),('clar',66,.7,.35,.2),('violin',69,.9,.35,-.4),('flute',74,1.1,.25,.1),('violin',73,1.2,.2,.5)): held(m,i,n,a,l,p,None,.5)
    c=new(); once(c,'susCymb1_cresc_1.5s.wav',TOP,.16,.25,peak=True)
    g=10**((-20*(1-X)**1.2-2.6*np.maximum(0,T-TOP-.2))/20)*np.minimum(1,T/.25)*np.minimum(1,(LONG-T)/2.5); keep('nova',room(m*g[:,None]+c*g[:,None],.5)*np.minimum(1,(LONG-T)/1.5)[:,None],-27)
def close(name,one,two,roll=()):
    span(7,1); m=new()
    for i,n,l,p in one: soft(m,i,n,0,1.9,l,p,.35,.9)
    for i,n,l,p in two: soft(m,i,n,1.0,7,l,p,.8,.5)
    m*=(10**(-3.4*np.maximum(0,T-2.0)/20))[:,None]
    for j,n in enumerate(roll): struck(m,'harp',n,1.15+.09*j,.5,-.4+.15*j)
    keep(name,room(m,.55)*np.minimum(1,(LONG-T)/2.5)[:,None],-30)
def aout(): close('out',[('cello',50,.6,-.1),('viola',59,.5,.3),('viola',64,.45,-.2),('violin',67,.35,.1)],[('bass',38,.6,.2),('cello',50,.5,-.1),('viola',57,.5,.3),('violin',62,.4,-.3),('violin',66,.35,.1)])
def anovaout(): close('novaout',[('cello',47,.5,.1),('horn',55,.5,-.35),('clar',62,.45,.25),('flute',66,.25,-.15)],[('cello',50,.5,.1),('horn',57,.5,-.35),('clar',62,.45,.25),('flute',66,.25,-.15)],(50,57,62,66,69,74))
# Cromo's: a game won, three notes of the horns and a chord with a little steel on it; and a game lost.
def brass(m,inst,n,s,e,l,p,fall): soft(m,inst,n,s,e,l*.75,p,.05,fall); soft(m,inst,n,s,e,l*.4,p,.05,fall,'l')
def afanfare():
    span(5.6,1); m=new()
    for n,s,e in ((57,0,.42),(62,.34,.76),(64,.68,1.12)): brass(m,'horn',n,s,e,.75,-.2,.16); soft(m,'cello',n-12,s,e,.35,.2,.06,.16)
    for i,n,l,p in (('horn',50,.6,-.3),('horn',57,.6,-.15),('horn',62,.55,.1),('horn',66,.6,.2)): brass(m,i,n,1.04,5.4,l,p,2.6)
    for i,n,l in (('bass',38,.6),('cello',50,.4),('viola',57,.3),('violin',69,.22)): soft(m,i,n,1.0,5.5,l,.1,.25,2.8)
    m*=(10**(-2.6*np.maximum(0,T-1.7)/20))[:,None]
    for j,(n,l) in enumerate(((74,.55),(81,.4),(86,.28))): struck(m,'chime',n,1.06+.09*j,l,-.2+.2*j)
    keep('fanfare',room(m,.4,2.4)*np.minimum(1,(LONG-T)/1.2)[:,None],-22,'96k')
def alost():
    span(5,1); m=new()
    for n,s,e in ((57,0,.8),(55,.7,1.5)): brass(m,'horn',n,s,e,.5,-.2,.3)
    for i,n,l,p in (('horn',50,.5,-.3),('horn',53,.45,.1),('bass',38,.6,.2),('cello',45,.45,.1)): soft(m,i,n,1.4,4.9,l,p,.3,2.4)
    m*=(10**(-3*np.maximum(0,T-2)/20))[:,None]; keep('lost',room(m,.45,2.4)*np.minimum(1,(LONG-T)/1.2)[:,None],-24,'96k')
globals()['a'+sys.argv[3]]()
