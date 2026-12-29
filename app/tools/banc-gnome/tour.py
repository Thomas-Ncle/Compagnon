# Tour d'un personnage personnel : clic sur l'interrupteur, puis retour du compagnon félicité. N=2 : depuis la droite de l'écran.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
if not PERSO:print('ignore : la Tour demande les fichiers prives, voir fusee.py');sys.exit()
right=os.environ.get('N')=='2'
ptr(420,790);a=boot(playful=5,nasty=5,sound=True,size=1.3 if right else 1);time.sleep(3)
if right:drag((1060,700));time.sleep(1.5)
x,y=st();print('depart',x,y);ligne(TOWER)
tower=lambda:wins().get('Compagnon Tour')
t0=time.time()
while not tower() and time.time()-t0<8:time.sleep(.05)
t0=time.time();print('tour',tower());at=lambda t:time.sleep(max(0,t0+t-time.time()))
at(.1);shot(f'{"d" if right else "g"}_2');at(5);shot(f'{"d" if right else "g"}_3');at(7.3);shot(f'{"d" if right else "g"}_4');at(14);shot(f'{"d" if right else "g"}_5')
s=-1 if x>640 else 1;k=1.3 if right else 1;bx,by=x+s*182*k,y-115*k;ptr(bx,by);time.sleep(.2);ptr(bx,by,1);ptr(bx,by,0);t0=time.time()
at(1);shot(f'{"d" if right else "g"}_6');at(6.6);shot(f'{"d" if right else "g"}_7');at(11);shot(f'{"d" if right else "g"}_8')
while tower() and time.time()-t0<25:time.sleep(.05)
duree=time.time()-t0;ok('la Tour dure 15,7 s',abs(duree-15.7)<1.5,round(duree,1),st());time.sleep(1);print(saved());menu_marche();print('vivant',a.poll() is None);a.kill()
