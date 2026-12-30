# Mise à jour depuis un faux site. SITE_MAJ : dossier de l'index signé. Avec PROGRAMME=/usr/bin/compagnon, installe vraiment le paquet.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
import glob
S=os.environ['SITE_MAJ'];VRAI=os.environ.get('PROGRAMME')=='/usr/bin/compagnon'
site=subprocess.Popen(['python3','-m','http.server','8765','--bind','127.0.0.1','-d',S],stdout=open(f'{B}/site.log','w'),stderr=subprocess.STDOUT)
def demandes(quoi):return open(f'{B}/site.log').read().count(quoi)
def touche(k,maj=False):call('Key','(ub)',k,maj);time.sleep(.3)
def version():return subprocess.run(['dpkg-query','-W','-f','${Version}','compagnon'],capture_output=True,text=True).stdout
debut=time.time();ptr(500,790);a=boot(sound=False,mischief=0,companion='robot')
reglages();wait('la page cherche une version',lambda:demandes('mise-a-jour.sig')>0,5);time.sleep(.5)
touche(0xff09,True);time.sleep(.5);shot('maj_1') # Maj+Tab : le dernier bouton de la page
if VRAI:
    avant=version();deb=glob.glob(S+'/*.deb')[0];bon=open(deb,'rb').read()
    open(deb,'ab').write(b'x');touche(0xff0d);wait('le paquet modifie est telecharge',lambda:demandes('.deb')>0,8);time.sleep(2);shot('maj_2')
    ok('un paquet modifie est refuse',version()==avant and a.poll() is None,version())
    open(deb,'wb').write(bon);touche(0xff0d)
    wait('le paquet s installe',lambda:version()=='99.0.0',30);wait('l ancien se ferme',lambda:a.poll()==0,8)
    wait('le nouveau demarre',lambda:'Compagnon' in wins(),15)
    print('programme',subprocess.run(['pgrep','-af','/usr/bin/compagnon'],capture_output=True,text=True).stdout.strip())
    subprocess.run(['pkill','-x','compagnon'])
else:
    call('Close','(s)','Réglages du compagnon');ptr(st()[0],500)
    wait('il cherche tout seul, sans qu on ouvre les reglages',lambda:demandes('mise-a-jour.sig')>1,int(max(1,40-(time.time()-debut))))
    for k in range(4):time.sleep(1.5);shot(f'maj_a{k}')
    print('vivant',a.poll() is None);a.kill()
site.kill()
