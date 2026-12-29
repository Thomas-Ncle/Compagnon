# Mode discret : plein écran (il disparaît) et « Ne pas déranger » (il dort, ou va dans sa chambre). Puis musique.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
ptr(500,790);a=boot(playful=5,nasty=1,sound=False,fullscreen='hide',dnd='room');time.sleep(2)
f=plein_ecran();wait('plein ecran : il disparait',lambda:st() is None);shot('di_film')
f.kill();wait('fin du film : il revient',st);time.sleep(3)
salle=lambda:'Compagnon Chambre' in wins()
dnd(True);wait('ne pas deranger : la porte apparait',salle);wait('il entre',lambda:st() is None,20)
f=plein_ecran();wait('film pendant ce temps : la porte se cache',lambda:not salle());f.kill();wait('la porte revient',salle)
dnd(False);wait('fin : il ressort',st);wait('la porte disparait',lambda:not salle(),15);time.sleep(1);menu_marche()
print('vivant',a.poll() is None);a.kill()
