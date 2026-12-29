# Mode bataille : deux scènes différentes de suite, par Gribouille (N=1) ou Virgule (N=2, taille maximale).
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
n=os.environ.get('N')
ptr(500,790);a=boot(playful=5,nasty=1,duel=True,companion='virgule' if n=='2' else 'gribouille',size=1.5 if n=='2' else 1);time.sleep(1)
drag((640,700));time.sleep(1.5)
for s in (0,1):
    ligne(SHOW);ptr(100,100);t=time.time()
    for k,at in enumerate((3,8,14)):time.sleep(max(0,t+at-time.time()));shot(f'du{n}_{s}{k}')
    time.sleep(6)
menu_marche(-49);print('vivant',a.poll() is None);a.kill()
