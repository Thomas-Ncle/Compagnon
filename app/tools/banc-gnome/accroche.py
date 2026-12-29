# Relâché en l'air, il reste accroché à la souris, laisse passer les clics, et lâche quand on la secoue.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
ptr(420,790);a=boot(playful=5,nasty=1,sound=False);time.sleep(1.5)
t=target('Cible',100,500,300,200);u=target('Autre',900,150,300,200)
drag((640,400));time.sleep(1);x,y=st();ok('il reste accroche',abs(x-640)<4 and 420<y<470);shot('ac_1')
for i in range(61):ptr(640-i*7,360+i*4);time.sleep(.04)
ok('la cible n est pas active',not wins()['Cible'][7]);time.sleep(.3);x,y=st();ok('il suit la souris',abs(x-220)<4 and abs(y-685)<4);shot('ac_2')
ptr(220,600,1);ptr(220,600,0);time.sleep(.5)
ok('le clic passe a travers',wins()['Cible'][7])
for i in range(61):ptr(220+i*7,600-i*4);time.sleep(.02)
for k in range(24):ptr(640+(45 if k//3%2 else -45),360);time.sleep(.04)
wait('secoue, il tombe',lambda:st()[1]>=790,5);time.sleep(1);menu_marche();print('vivant',a.poll() is None);t.kill();u.kill();a.kill()
