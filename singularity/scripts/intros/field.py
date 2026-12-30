"""Trial music for the opening, cut from CC0 recordings on freesound.org: python3 -I field.py DIR SITE_PACKAGES
DIR/nat/<number>.mp3 are the recordings; DIR/raw and DIR/intros take the results. None of it is used by the game yet.
232260 tyujik (Bolshoi Theatre), 162765 dorhel (Basque Symphony Orchestra), 8067 annannienann, 412308 straget, 528328 JSilverSound,
139110 Mxsmanic (Notre-Dame, 2011), 417115 dersinnsspace."""
import sys; sys.path.append(sys.argv[2])
import re,subprocess
import numpy as np
from scipy.signal import fftconvolve,butter,sosfilt
S=sys.argv[1]; R=44100; TOP=6.4; LONG=13.95; N=int(LONG*R); T=np.arange(N)/R; X=np.clip(T/TOP,0,1); rng=np.random.default_rng(7)
def cut(i,at,speed=1.):
    """from the recording, `at` being the moment that falls on the top"""
    raw=subprocess.run(['ffmpeg','-v','error','-i',f'{S}/nat/{i}.mp3','-ac','2','-ar',str(round(R/speed)),'-f','f32le','-'],capture_output=True).stdout
    x=np.frombuffer(raw,np.float32).reshape(-1,2).astype(float); s=int((at/speed-TOP)*R); y=np.zeros((N,2)); a=max(0,-s); p=x[max(0,s):][:N-a]; y[a:a+len(p)]=p
    k=min(len(p),R); y[a+len(p)-k:a+len(p)]*=np.linspace(1,0,k)[:,None]; return y
def hall(x,wet,sec=3.4):
    n=int(sec*R); t=np.arange(n)/R; ir=sosfilt(butter(1,2600,fs=R,output='sos'),rng.standard_normal((n,2))*(np.exp(-t*6.9/sec)*np.minimum(1,t/.025))[:,None],axis=0); ir/=np.sqrt((ir**2).sum(0))
    return x*(1-.45*wet)+wet*np.stack([fftconvolve(x[:,c],ir[:,c])[:N] for c in (0,1)],1)
def finish(name,y,depth,fall=2.4,low=30):
    g=10**((-depth*(1-X)**1.2-fall*np.maximum(0,T-TOP-.6))/20)*np.minimum(1,T/1.)*np.minimum(1,(LONG-T)/1.8)
    y=sosfilt(butter(2,low,'high',fs=R,output='sos'),y,axis=0)*g[:,None]; y=y/np.abs(y).max()*.5; y.astype(np.float32).tofile(f'{S}/raw/{name}.f32')
    src=['-f','f32le','-ar',str(R),'-ac','2','-i',f'{S}/raw/{name}.f32']; lv=subprocess.run(['ffmpeg',*src,'-af','loudnorm=print_format=json','-f','null','-'],capture_output=True,text=True).stderr
    gain=min(-24.2-float(re.search(r'"input_i" : "(.*?)"',lv)[1]),4)
    subprocess.run(['ffmpeg','-v','error','-y',*src,'-af',f'volume={gain}dB','-b:a','160k','-map_metadata','-1',f'{S}/intros/{name}.mp3'],check=True)
    v=[20*np.log10(np.sqrt((y[int(a*R):int((a+1)*R)]**2).mean())+1e-9) for a in range(13)]; print(name,'gain %.1f'%gain,[round(q-max(v)) for q in v],flush=True)
finish('09-tuning-moscow',cut(232260,16.5),10)
finish('10-tuning-basque',cut(162765,31.6),8)
voice=cut(8067,6.9)+.6*np.roll(cut(8067,6.9,1.5),int(.12*R),0)[:,::-1]+.4*cut(8067,6.9,2.)
finish('11-voices',hall(voice,.7,4.5),6,3)
finish('12-sea',cut(412308,63.5),12)
finish('13-wind',cut(528328,47.5),12)
finish('14-great-bell',hall(cut(139110,26.4),.25),20,3)
finish('15-singing-bowl',hall(cut(417115,12.4),.4),4)
