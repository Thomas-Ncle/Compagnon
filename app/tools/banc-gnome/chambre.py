# Info du jour, chambre (entrée, WC, projecteur, sortie) et pause.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
def click(x,y):
    ptr(x,y);time.sleep(.2);ptr(x,y,1);ptr(x,y,0);time.sleep(.3)
def room():
    w=wins().get('Compagnon Chambre');return w and w[2:6]
from PIL import Image,ImageDraw
d=os.environ['XDG_CONFIG_HOME']+'/fr.compagnon.app/affiches';os.makedirs(d)
i=Image.new('RGB',(800,600),'#f5c542');ImageDraw.Draw(i).ellipse((250,150,550,450),fill='#c0392b');i.save(d+'/essai.png');open(d+'/abimee.jpg','w').write('non')
ptr(500,790);a=boot(playful=5,nasty=1,sound=False,walls=2);time.sleep(3)
ligne(ROOM);wait('la porte apparait',room);time.sleep(.5);shot('ch_porte')
# L'ordre annoncé par GNOME est trompeur : on compare l'image de la porte avec et sans le compagnon.
pris=False
for _ in range(400):
    p=st()
    if p and 1185<p[0]<1235:shot('ch_devant');pris=True;break
    time.sleep(.02)
wait('il entre',lambda:st() is None,20);time.sleep(1.5);r=room();print('chambre',r)
from PIL import ImageChops
porte=lambda n:Image.open(f'{B}/{n}.png').convert('RGB').crop((1150,650,1235,785))
ecart=sum(ImageChops.difference(porte('ch_porte'),porte('ch_devant')).convert('L').histogram()[26:]) if pris else 0
print('OK  ' if ecart>1500 else 'RATE','il passe devant la porte',ecart)
at=lambda x,y:click(r[0]+x,r[1]+y)
ptr(r[0]+600,r[1]+300);time.sleep(2.5);shot('ch_1')
at(380,290);time.sleep(1.2);shot('ch_poster')
at(528,160);time.sleep(4.5);shot('ch_wc');time.sleep(5);shot('ch_apres_wc')
at(150,250);wait('il ressort',st);wait('la porte se referme',lambda:room() is None);time.sleep(1);shot('ch_dehors')
ptr(500,790);time.sleep(2);ligne(ICONS);wait('pause : il entre',lambda:st() is None,20);time.sleep(1.5);shot('ch_pause')
click(r[0]+845,r[1]+250);wait('fin de pause',st);wait('porte partie',lambda:room() is None);time.sleep(1.5);menu_marche()
print('vivant',a.poll() is None);a.kill()
