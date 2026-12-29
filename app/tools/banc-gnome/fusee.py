# Boulon (N=1) ou Pliou (N=2) : tour en fusée.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
who='renard' if os.environ.get('N')=='2' else 'robot';tower=lambda:wins().get('Compagnon Tour')
ptr(500,790);a=boot(playful=5,nasty=1,companion=who);time.sleep(1.5)
ligne(TOWER);wait('la fusee apparait',tower);time.sleep(5);shot('fu_1');time.sleep(9);shot('fu_2')
wait('elle finit',lambda:not tower(),40);time.sleep(1.5);menu_marche(-49)
print('vivant',a.poll() is None);a.kill()
