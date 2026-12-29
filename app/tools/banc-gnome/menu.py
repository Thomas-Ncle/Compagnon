# Menu : ouverture au clic droit, ordres, réglages gardés.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
ptr(500,790);a=boot(playful=5,nasty=5,sound=True);time.sleep(3)
ouvre_menu();shot('menu_1');x,y=st();ptr(900,300);time.sleep(1.2)
menu_marche();menu_marche()
ligne(REWARD);time.sleep(3);print('felicite',saved()['playful'],saved()['nasty']);time.sleep(4)
ligne(SHOW);time.sleep(4);shot('menu_3')
ligne(BLAME);time.sleep(1.5);shot('menu_5');print('gronde',saved()['playful'],saved()['nasty'])
print('vivant',a.poll() is None);a.kill()
