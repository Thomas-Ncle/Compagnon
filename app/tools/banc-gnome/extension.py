# Bouton « Activer l'extension » des réglages : extension coupée, puis inconnue de GNOME.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
E,T='compagnon@local','Réglages du compagnon'
def shell(m):return bus.call_sync('org.gnome.Shell','/org/gnome/Shell','org.gnome.Shell.Extensions',m,GLib.Variant('(s)',(E,)),None,0,5000).unpack()[0]
def pont():
    try:bus.call_sync('fr.compagnon.Bridge','/fr/compagnon/Bridge','fr.compagnon.Bridge','GetState',None,None,0,2000);return True
    except GLib.Error:return False
def clic(x,y):ptr(x,y);time.sleep(.15);ptr(x,y,1);ptr(x,y,0);time.sleep(.4)
def bouton():
    for y in range(100,190,10): # la hauteur exacte dépend des polices installées
        clic(720,y)
        if pont():return
ptr(500,790);a=boot(sound=False);time.sleep(1)
shell('DisableExtension');wait('l extension est coupee',lambda:not pont(),5)
reglages();shot('ext_1');bouton();wait('le bouton active l extension',pont,5);time.sleep(.6);shot('ext_2')
call('Close','(s)',T);wait('la page se ferme',lambda:T not in wins())
shell('DisableExtension');shell('UninstallExtension');wait('GNOME ne la connait plus',lambda:not shell('EnableExtension'),5)
reglages();bouton();time.sleep(.5);shot('ext_3');ok('elle reste inactive',not pont())
print('vivant',a.poll() is None);a.kill()
