# Boulon (N=1) ou Pliou (N=2) : tour en fusée, parachute coupé en pleine descente.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
who='renard' if os.environ.get('N')=='2' else 'robot';tower=lambda:wins().get('Compagnon Tour')
ptr(500,790);a=boot(playful=5,nasty=1,companion=who);time.sleep(1.5)
ligne(TOWER);wait('la fusee apparait',tower);t0=time.time();time.sleep(5);shot('fu_1');time.sleep(9);shot('fu_2')
time.sleep(max(0,t0+26-time.time()));w=tower();x,y=w[2]+330,w[3]+750;ptr(x,y);time.sleep(.1);ptr(x,y,1);time.sleep(.15);ptr(x,y,0);time.sleep(.4);shot('fu_3');time.sleep(1.2);shot('fu_4')
wait('elle finit',lambda:not tower(),40);duree=time.time()-t0;ok('le parachute coupe raccourcit la descente',duree<36.5,round(duree,1));time.sleep(1.5);menu_marche(-49)
print('vivant',a.poll() is None);a.kill()
