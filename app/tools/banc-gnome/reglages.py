# Page de réglages : ouverture, changement de taille, décor, enregistrement. Puis musique : il danse.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
ptr(500,790);a=boot(playful=5,nasty=1,sound=False);time.sleep(2);T='Réglages du compagnon'
reglages();shot('re_1')
w=wins()[T];print(w)
def clic(x,y):ptr(x,y);time.sleep(.15);ptr(x,y,1);ptr(x,y,0);time.sleep(.5)
for y in range(255,290,8): # la hauteur exacte dépend des polices installées
    clic(1098,y);time.sleep(.6)
    if saved().get('size',1)>1.2:break
wait('la taille change',lambda:saved().get('size',1)>1.2,5);clic(1163,y+40);wait('le son revient',lambda:saved()['sound'],5);shot('re_2')
b=subprocess.Popen(['python3','-c',"""
from gi.repository import Gio,GLib
n=Gio.DBusNodeInfo.new_for_xml('<node><interface name="org.mpris.MediaPlayer2.Player"><property name="PlaybackStatus" type="s" access="read"/></interface></node>')
Gio.bus_own_name(Gio.BusType.SESSION,'org.mpris.MediaPlayer2.essai',0,lambda c,_:c.register_object('/org/mpris/MediaPlayer2',n.interfaces[0],None,lambda *k:GLib.Variant('s','Playing'),None),None,None)
GLib.MainLoop().run()"""])
time.sleep(1);call('Close','(s)',T);wait('la page se ferme',lambda:T not in wins())
for k in range(6):time.sleep(1.5);shot(f're_d{k}')
c=app();time.sleep(2);ok('second lancement refuse',c.poll()==0);print('vivant',a.poll() is None);b.kill();a.kill()
