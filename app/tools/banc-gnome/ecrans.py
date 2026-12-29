# Deux écrans (MODE=1024x768) : il suit la souris de l'un à l'autre, et on peut l'y poser.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
ptr(500,790);a=boot(playful=9,nasty=1,sound=False);time.sleep(2);S=json.loads(call('GetState',d='fr.compagnon.Bridge',p='/fr/compagnon/Bridge'));print(S['screens'])
g,d=S['screens'][0]['area'],S['screens'][1]['area']
ptr(d['left']+500,d['bottom']-10);wait('il passe sur le second ecran',lambda:st()[0]>d['left']+60 and st()[1]==d['bottom'],25);shot('ec_1')
ptr(600,790);wait('il revient',lambda:st()[0]<g['right']-60 and st()[1]==g['bottom'],25)
time.sleep(1.5);drag((d['left']+600,d['bottom']-40));time.sleep(2.5);ok('pose sur le second',st()[0]>d['left'] and st()[1]==d['bottom'],st());menu_marche()
print('vivant',a.poll() is None);a.kill()
