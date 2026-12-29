# Un faux lecteur joue de la musique (N=1) ou est en pause (N=2) : il ne danse que dans le premier cas.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
etat='Playing' if os.environ['N']=='1' else 'Paused'
b=subprocess.Popen(['python3','-W','ignore','-c',"""
from gi.repository import Gio,GLib
n=Gio.DBusNodeInfo.new_for_xml('<node><interface name="org.mpris.MediaPlayer2.Player"><property name="PlaybackStatus" type="s" access="read"/></interface></node>')
Gio.bus_own_name(Gio.BusType.SESSION,'org.mpris.MediaPlayer2.essai',0,lambda c,_:c.register_object('/org/mpris/MediaPlayer2',n.interfaces[0],None,lambda *k:GLib.Variant('s','%s'),None),None,None)
GLib.MainLoop().run()"""%etat])
ptr(110,790);a=boot(playful=5,nasty=1,mischief=0,sound=False)
for k in range(18):time.sleep(1.3);shot(f'mu{os.environ["N"]}_{k:02}')
print(etat,'vivant',a.poll() is None);b.kill();a.kill()
