# « Ne pas déranger » réglé sur dormir : il s'endort, puis se réveille.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
ptr(110,790);a=boot(playful=5,nasty=1,sound=False,dnd='sleep');time.sleep(2)
dnd(True);time.sleep(11);shot('so_1');dnd(False);time.sleep(6);shot('so_2');menu_marche()
print('vivant',a.poll() is None);a.kill()
