# Glisser répété : le compagnon doit suivre la souris à chaque fois.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
ptr(420,790);a=boot(playful=5,nasty=1,sound=False,control=False);time.sleep(3);bad=0
for k in range(10):
    to=((1000,740) if k%2==0 else (300,740));x,y=st()
    for i in range(7):ptr(x+i%2,y-100+i*10);time.sleep(.03)  # approche comme une main : après un saut, Xwayland donne l'ancienne position
    time.sleep(.2);x,y=st()
    for d in(3,0):ptr(x+d,y-40);time.sleep(.05)
    ptr(x,y-40,1);time.sleep(.2)
    for i in range(1,16):ptr(x+(to[0]-x)*i/15,y-40+(to[1]-y)*i/15);time.sleep(.04)
    for _ in range(15): # une machine froide a un peu de retard ; en l'air, donc bien tenu, et non venu à pied
        time.sleep(.1);h=st();suit=abs(h[0]-to[0])<40 and h[1]<780
        if suit:break
    bad+=not suit;ptr(to[0],to[1]-40,0);time.sleep(1.8);print(k,'depart',(x,y),'tenu',h,'suit' if suit else 'manque','puis',st())
    if not suit:shot(f'gl{os.environ["N"]}_{k}');time.sleep(1);print('  1 s apres',st())
ok('il suit la souris a chaque fois',not bad,bad);a.kill()
