import numpy as np, wave, subprocess
SR=48000; T=24.0; N=int(SR*T); rng=np.random.default_rng(7)
def load(p):
    b=subprocess.run(['ffmpeg','-v','error','-i',p,'-f','f32le','-ac','1','-ar',str(SR),'-'],capture_output=True).stdout
    return np.frombuffer(b,np.float32).astype(float)
src=load('assets/voz.flac')
# (inicio, fin en la voz original, posición en el video)
V=[(0.0,1.72,0.12),(2.08,3.62,1.85),(3.76,4.96,3.40),(5.26,6.05,4.62),(6.46,8.2,5.62),(8.72,10.28,7.5),(10.33,11.95,9.0),(12.58,14.64,11.0),(14.95,16.05,13.1),(16.6,17.2,14.5),(17.31,18.1,15.12),(18.35,18.98,15.9),(19.08,19.9,16.5),(20.38,21.14,17.5),(21.42,22.6,18.25),(23.12,23.92,20.0),(24.15,25.2,20.8)]
voz=np.zeros(N)
for a,b,at in V:
    c=src[int(a*SR):int(b*SR)].copy(); f=int(.012*SR); c[:f]*=np.linspace(0,1,f); c[-f:]*=np.linspace(1,0,f)
    i=int(at*SR); c=c[:N-i]; voz[i:i+len(c)]+=c
m=np.zeros((N,2)); fx=np.zeros((N,2))
def add(buf,x,at,g=1,pan=0):
    i=int(at*SR)
    if i>=N: return
    x=x[:N-i]; buf[i:i+len(x),0]+=x*g*np.sqrt((1-pan)/2)*1.41; buf[i:i+len(x),1]+=x*g*np.sqrt((1+pan)/2)*1.41
def t(d): return np.arange(int(d*SR))/SR
def lp(x,fc):
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); return np.fft.irfft(X/(1+(f/fc)**4)**.5,len(x))
def hp(x,fc): return x-lp(x,fc)
def kick(): q=t(.34); return np.tanh(2.2*np.sin(2*np.pi*(46*q+ 26*(1-np.exp(-q*34))/1.0*.55))*np.exp(-q*9))
def snare(): q=t(.22); return (hp(rng.normal(size=len(q)),1500)*np.exp(-q*20)*.5+np.sin(2*np.pi*190*q)*np.exp(-q*28)*.5)
def hat(d=.05): q=t(d); return hp(rng.normal(size=len(q)),7500)*np.exp(-q*70)
def bass(f,d): q=t(d); s=sum(np.sin(2*np.pi*f*k*q)/k for k in (1,2,3,4,5)); return np.tanh(lp(s,420)*1.4)*np.minimum(1,q/.006)*np.exp(-q*3.2)
def pluck(f,d=.35): q=t(d); return (np.sin(2*np.pi*f*q)+.5*np.sign(np.sin(2*np.pi*f*q))*.4)*np.exp(-q*11)
def whoosh(d,up=True):
    q=t(d); n=rng.normal(size=len(q)); out=np.zeros(len(q)); 
    for k,fc in enumerate(np.geomspace(300,7000,8)):
        c=(k+.5)/8 if up else 1-(k+.5)/8
        out+=(lp(n,fc*1.4)-lp(n,fc*.7))*np.exp(-((q/d-c)/.16)**2)
    return out/np.max(abs(out))
def boom(): q=t(1.3); return np.tanh(3*np.sin(2*np.pi*(34*q+22*(1-np.exp(-q*12))/12*3))*np.exp(-q*3.4))+hp(rng.normal(size=len(q)),900)*np.exp(-q*16)*.35
def click(): q=t(.03); return hp(rng.normal(size=len(q)),2200)*np.exp(-q*190)+np.sin(2*np.pi*1500*q)*np.exp(-q*260)*.5
def ding(f): q=t(.9); return (np.sin(2*np.pi*f*q)+.4*np.sin(2*np.pi*f*2.01*q))*np.exp(-q*5.5)
# tensión 0-5.5
q=t(5.6); d=lp(np.sin(2*np.pi*55*q)+np.sin(2*np.pi*55.6*q)+.6*np.sin(2*np.pi*65.4*q),300)*np.minimum(1,q/.6); add(m,d,0,.12)
for k in range(11): add(m,click(),.0+k*.5,.22,(-1)**k*.5)
for k in range(1,6): add(m,kick(),k*1.0-.0,.30)
# subida 5.5-7.4 y silencio corto
q=t(1.9); ph=np.cumsum(110*2**(q/1.9*2.6))/SR; add(m,lp(np.sign(np.sin(2*np.pi*ph)),2600)*(q/1.9)**1.6,5.5,.12); add(fx,whoosh(1.9),5.5,.5)
for k in range(16): add(m,snare(),5.5+1.88*(1-(1-k/16)**1.7)*1.0,.05+.012*k)
# ritmo desde 7.5
notes=[55,55,65.41,49]; arp=[440,523.25,659.25,783.99,659.25,523.25,880,659.25]
b0=7.5; beats=int((22.0-b0)/.5)
for k in range(beats):
    at=b0+k*.5; bar=(k//4)%4; f=notes[bar]
    brk= 17.0<=at<17.5
    if not brk: add(m,kick(),at,.62)
    if k%2==1: add(m,snare(),at,.30)
    for h in (0,.125,.25,.375): add(m,hat(.09 if h==.25 else .05),at+h,.16 if h==.25 else .08,.3)
    if not brk:
        add(m,bass(f,.24),at+.25,.34); add(m,bass(f*(1.5 if k%4==3 else 1),.12),at+.375,.24)
    for h in (0,1): 
        a=arp[(k*2+h)%8]*(f/55 if f!=65.41 else 1.0); 
        p=pluck(a); add(m,p,at+h*.25,.055,-.5 if h else .5); add(m,p,at+h*.25+.375,.022,.6 if h else -.6)
q=t(2.4)
for f in (110,130.8,164.8,220): add(m,np.sin(2*np.pi*f*q)*np.exp(-q*1.5),21.5+.5,.06)
# efectos
for at,g in ((.05,.75),(7.5,1.0),(20.0,.9)): add(fx,boom(),at,g*.8)
for at in (.5,.95): add(fx,boom()[:int(.4*SR)]*np.linspace(1,0,int(.4*SR)),at,.45)
add(fx,whoosh(.45,False),1.45,.45)
for k,at in enumerate((1.9,2.25,2.6,2.95,3.2)): add(fx,pluck(330*2**(k/12*2),.14),at,.22,(-1)**k*.4)
add(fx,whoosh(.3),3.35,.5)
for k in range(5): add(fx,pluck(500*2**(-k/6),.12),4.0+k*.12,.16)
g=hp(rng.normal(size=int(.35*SR)),800)*np.repeat(rng.integers(0,2,35),int(.01*SR)); add(fx,g,4.62,.16)
for k in range(13): add(fx,click(),11.55+k*.085,.5,.1)
add(fx,whoosh(.4),12.75,.5); add(fx,ding(1318),13.1,.2); add(fx,ding(1760),13.3,.16)
for k,at in enumerate((14.5,15.12,15.9,16.5)): add(fx,boom()[:int(.5*SR)]*np.linspace(1,0,int(.5*SR)),at,.5); add(fx,whoosh(.22),at-.2,.35)
for k in range(24): add(fx,click(),18.0+k*.042,.22,rng.uniform(-.5,.5))
add(fx,ding(1046.5),19.1,.18); add(fx,ding(1568),19.25,.2)
for k in range(14): add(fx,click(),20.85+k*.05,.32)
add(fx,click(),22.25,.8); add(fx,ding(1568),22.27,.13); add(fx,ding(2093),22.4,.09)
# la música baja cuando habla la voz
env=np.convolve(abs(voz),np.ones(int(.06*SR))/int(.06*SR),'same'); env=np.convolve(np.minimum(1,env/.03),np.ones(int(.12*SR))/int(.12*SR),'same')
duck=1-.55*np.clip(env,0,1)
vz=voz/np.max(abs(voz))*.92; vz=np.tanh(vz*1.5)/np.tanh(1.5)
mix=m*duck[:,None]*.85+fx*(1-.35*np.clip(env,0,1))[:,None]*.62+vz[:,None]*.95
fo=int(.5*SR); mix[-fo:]*=np.linspace(1,0,fo)[:,None]
mix=np.tanh(mix*.9); mix/=np.max(abs(mix))/.94
w=wave.open('assets/mix.wav','wb'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix*32767).astype('<i2').tobytes()); w.close()
# masterización para redes: suaviza las eses y deja la mezcla cerca de -14 LUFS
import os
subprocess.run(['ffmpeg','-v','error','-y','-i','assets/mix.wav','-af','deesser=i=0.35:m=0.5:f=0.5,volume=-1.5dB,aresample=192000,alimiter=limit=0.80:level=disabled:attack=2:release=60,aresample=48000','-t','24','-ar','48000','-c:a','pcm_s16le','assets/mix-final.wav'],check=True)
os.replace('assets/mix-final.wav','assets/mix.wav')
