import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
ptr(10,10);t=target('Cible',500,300,500,300);ptr(900,790);a=app()
for _ in range(200):
    if 'Compagnon' in wins():break
    time.sleep(.1)
time.sleep(1.5);ready();time.sleep(.6);print('fenetres',wins());print('etat extension',call('GetState',d='fr.compagnon.Bridge',p='/fr/compagnon/Bridge')[:300])
shot('1_depart')
for i in range(5):time.sleep(1.5);print('marche',st())
x,y=st();ptr(x+110,y-140);ptr(x+110,y-140,1);ptr(x+110,y-140,0);print('clic dans le vide en',x+110,y-140);time.sleep(.5);shot('2_marche');ok('le clic a cote de lui passe a travers',wins()['Cible'][7])
drag((750,280));time.sleep(2);ok('il se pose sur la fenetre',st()[1]==300,st());shot('3_pose')
call('Move','(siiii)','Cible',500,450,500,300);time.sleep(2);print('fenetre baissee a 450 ->',st())
drag((750,430));time.sleep(2);ok('il s y repose plus bas',st()[1]==450,st())
call('Close','(s)','Cible');time.sleep(2.5);ok('fenetre fermee : il tombe au sol',st()[1]==800,st());shot('4_sol')
print('vivant',a.poll() is None);print(subprocess.getoutput(f'ps -o rss=,pcpu= -p {a.pid}'));a.kill();t.kill()
