# Boulon (N=1) ou Pliou (N=2) : marche, menu, grenier, puis changement de compagnon depuis les réglages.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
from PIL import Image
who,other=('renard','robot') if os.environ.get('N')=='2' else ('robot','renard')
def click(x,y):ptr(x,y);time.sleep(.2);ptr(x,y,1);ptr(x,y,0);time.sleep(.3)
def cuivre(n):
    """Pixels de la carrosserie de Boulon autour du compagnon : reconnaît lequel est affiché."""
    x,y=st();shot(n);i=Image.open(f'{B}/{n}.png').convert('RGB').crop((x-60,y-105,x+60,y+5))
    return sum(i.getpixel((a,b))==(0xd9,0x80,0x4a) for a in range(i.width) for b in range(i.height))
def est(qui):
    for k in range(20):
        if st() and (cuivre(f'co_{qui}')>150)==(qui=='robot') and 'Compagnon' in wins():return True
        time.sleep(.3)
    return False
room=lambda:wins().get('Compagnon Chambre')
ptr(500,790);a=boot(playful=5,nasty=1,companion=who,sound=False);time.sleep(1.5)
print('OK  ' if est(who) else 'RATE',who,'est affiche');ouvre_menu();shot('co_menu');ouvre_menu()
ligne(ROOM);wait('il entre',lambda:room() and st() is None,20);time.sleep(2);r=room();shot('co_grenier')
click(r[2]+528,r[3]+160);time.sleep(9)
click(r[2]+150,r[3]+250);wait('il ressort',st,20);wait('la trappe se referme',lambda:not room());menu_marche(-49)
T='Réglages du compagnon';reglages();shot('co_r1')
click(1000,152);time.sleep(.5);shot('co_r2')
click(1000,186+(25 if other=='renard' else 0));time.sleep(1.5);shot('co_r3')
print('OK  ' if saved().get('companion')==other else 'RATE','le choix est enregistre',saved().get('companion'))
call('Close','(s)',T);time.sleep(1);print('OK  ' if est(other) else 'RATE',other,'prend la place');menu_marche(-49)
print('vivant',a.poll() is None);a.kill()
