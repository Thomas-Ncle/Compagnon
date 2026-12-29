# Icône de la barre du haut : elle apparaît, et son menu envoie le compagnon dans sa chambre, le rappelle, coupe le son, ouvre les réglages et quitte.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
from gi.repository import Gio,GLib
bus=Gio.bus_get_sync(Gio.BusType.SESSION);W='org.kde.StatusNotifierWatcher'
def dbus(d,p,i,m,a=None):return bus.call_sync(d,p,i,m,a,None,0,3000,None).unpack()
def prop(d,p,i,n):return dbus(d,p,'org.freedesktop.DBus.Properties','Get',GLib.Variant('(ss)',(i,n)))[0]
def icones():
    try:return prop(W,'/StatusNotifierWatcher',W,'RegisteredStatusNotifierItems')
    except GLib.Error:return []
ptr(500,790);a=boot(playful=5,nasty=1,sound=False)
if not wait('icone presente',icones,8):print(open(f"{B}/app{os.environ.get('N','0')}.log").read());a.kill();sys.exit()
nom,_,chemin=icones()[0].partition('@' if '@' in icones()[0] else '/');chemin='/'+(chemin.lstrip('/') or 'StatusNotifierItem')
menu=prop(nom,chemin,'org.kde.StatusNotifierItem','Menu');M='com.canonical.dbusmenu'
def lignes():
    _,(_,_,enfants)=dbus(nom,menu,M,'GetLayout',GLib.Variant('(iias)',(0,-1,[])))
    return {p['label'].replace('_',''):(i,p.get('toggle-state')) for i,p,_ in enfants if p.get('label')}
def clic(l):dbus(nom,menu,M,'Event',GLib.Variant('(isvu)',(lignes()[l][0],'clicked',GLib.Variant('s',''),0)))
time.sleep(3);print(lignes());shot('barre')
clic('Envoyer dans sa chambre');wait('il part dans sa chambre',lambda:st() is None,20);wait('le menu propose de le rappeler',lambda:'Le faire revenir' in lignes());time.sleep(2)
clic('Le faire revenir');wait('il revient',st);wait('le menu est remis',lambda:'Envoyer dans sa chambre' in lignes());time.sleep(3)
clic('Sons');wait('son active',lambda:saved()['sound'] and lignes()['Sons'][1]==1)
menu_marche();wait('la coche suit le menu du compagnon',lambda:lignes()['Sons'][1]==0)
clic('Réglages…');wait('reglages ouverts',lambda:'Réglages du compagnon' in wins())
clic('Quitter');wait('il quitte',lambda:a.poll() is not None);wait('icone partie',lambda:not icones());print('OK  ' if a.poll()==0 else 'RATE','sortie propre',a.poll())
if a.poll() is None:a.kill()
