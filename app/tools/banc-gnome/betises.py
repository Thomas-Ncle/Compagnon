# Bêtises : caractère turbulent, droit de bouger la souris et les fenêtres.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
ptr(10,10);t=target('Cible',250,520,900,200);ptr(260,500);a=boot(playful=3,nasty=10,sound=False,control=True)
g=lambda:json.loads(call('GetState',d='fr.compagnon.Bridge',p='/fr/compagnon/Bridge'))
end=time.time()+float(os.environ.get('DUREE') or 48);y0=520;m0=g()['mouse'];n=0;old=''
while time.time()<end:
    s=g();m=s['mouse'];w=s['windows'][0]['top'] if s['windows'] else None
    if w!=y0:print('fenetre deplacee',y0,'->',w,flush=True);y0=w
    if m!=m0:n+=1;m0=m
    line=[l for l in open(f"{B}/app{os.environ.get('N','0')}.log").read().splitlines() if l.startswith('t')][-1:]
    k=' '.join(line).split(' ')[1:3]
    if k!=old and k and k[0] in('climb','jump','eatmouse','climbScreen','catchWindow'):time.sleep(.9);shot(f"bet_{os.environ.get('N')}_{k[0]}_{k[1][4:]}")
    old=k
    if m['y']>640 or m['x']<150:ptr(260,500)
    time.sleep(.1)
print('mouvements de souris',n,'vivant',a.poll() is None);a.kill();t.kill()
