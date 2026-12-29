# Liens du menu : la bonne adresse, sans transmettre GDK_BACKEND (Firefox plantait). Un faux xdg-open note ce qu'il reçoit.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
if not PERSO:print('ignore : ces liens demandent les fichiers prives');sys.exit()
d=os.environ['XDG_CONFIG_HOME']+'/faux';os.makedirs(d,exist_ok=True);note=d+'/note'
open(d+'/xdg-open','w').write(f'#!/bin/sh\necho "$1 backend=${{GDK_BACKEND:-aucun}}" >> {note}\n');os.chmod(d+'/xdg-open',0o755)
os.environ['PATH']=d+':'+os.environ['PATH']
ptr(500,790);a=boot(playful=5,nasty=1,sound=False);time.sleep(3)
lu=lambda:open(note).read() if os.path.exists(note) else ''
textes=json.load(open(Q+'/web/menu/textes.json'))['liens']
for nom,dx,mot in(('second lien',38,textes[1]['url'].lower()),('premier lien',-85,textes[0]['url'].lower())):
    ligne(ICONS,dx);wait(nom,lambda:any(mot in l.lower() and 'backend=aucun' in l for l in lu().splitlines()),4)
print(lu());print('vivant',a.poll() is None);a.kill()
