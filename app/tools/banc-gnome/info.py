# L'info du jour : le panneau s'affiche avec son texte, à l'endroit.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
ptr(700,790);a=boot(playful=5,nasty=1,sound=False,control=False);time.sleep(4)
for k in range(3):
    ligne(INFO);time.sleep(2.2);shot(f'info_{k}');time.sleep(3.5)
print('vivant',a.poll() is None);a.kill()
