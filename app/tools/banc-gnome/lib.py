import json,os,subprocess,time,gi
from gi.repository import Gio,GLib
bus=Gio.bus_get_sync(Gio.BusType.SESSION)
def call(m,sig=None,*a,d='t.Bench',p='/t'):
    r=bus.call_sync(d,p,d,m,GLib.Variant(sig,a) if sig else None,None,0,5000).unpack();return r[0] if r else None
REWARD,BLAME,SHOW,TOWER,INFO,ROOM,SETTINGS,ICONS=-330,-301,-272,-243,-214,-185,-156,-364  # lignes du menu, depuis les pieds
B=os.environ['B'];Q=os.environ['Q']
wins=lambda:{w[0]:w for w in json.loads(call('Wins')) if w[2]>-5000}  # au-delà : fenêtre rangée
def shot(n):call('Shot','(s)',f'{B}/{n}.png')
def st():
    w=wins().get('Compagnon');return None if not w else (w[2]+225,w[3]+410)
def app(**e):return subprocess.Popen([os.environ.get('PROGRAMME') or f'{Q}/src-tauri/target/release/compagnon'],env={**os.environ,**e},stdout=open(f'{B}/app{os.environ.get("N","0")}.log','w'),stderr=subprocess.STDOUT)
def target(title,x,y,w,h):
    p=subprocess.Popen(['python3','-c',f"import gi;gi.require_version('Gtk','3.0');from gi.repository import Gtk;w=Gtk.Window(title='{title}');w.set_default_size({w},{h});w.connect('destroy',Gtk.main_quit);w.show_all();Gtk.main()"],env={**os.environ,'GDK_BACKEND':'wayland'})
    for _ in range(50):
        if title in wins():break
        time.sleep(.1)
    time.sleep(.4);call('Move','(siiii)',title,x,y,w,h);time.sleep(.3);return p
def ptr(x,y,b=-1):call('Ptr','(ddi)',x,y,b)
def drag(to):
    x,y=st();ptr(x,y-40);time.sleep(.2);x,y=st();ptr(x,y-40);print('  clic en',x,y-40);ptr(x,y-40,1);time.sleep(.2)
    for i in range(1,16):ptr(x+(to[0]-x)*i/15,y-40+(to[1]-y)*i/15);time.sleep(.05)
    time.sleep(.3);print('  tenu en',st(),flush=True);ptr(to[0],to[1]-40,0)

def ready():
    for _ in range(40):
        o=call('Ov','(b)',True)
        if o=='visible=false demarrage=false':return
        time.sleep(.15)
    print('vue d ensemble encore ouverte',o)
def boot(**save):
    """Lance le compagnon, avec une sauvegarde de départ si on en donne une."""
    d=os.environ['XDG_CONFIG_HOME']+'/fr.compagnon.app'
    save={"night":False,**save}
    if save:os.makedirs(d,exist_ok=True);json.dump(save,open(d+'/reglages.json','w'))
    a=app()
    for _ in range(200):
        if 'Compagnon' in wins():break
        time.sleep(.1)
    time.sleep(1.2);ready();dessine();time.sleep(.5);return a
def dessine():
    """Attend qu'il soit vraiment à l'image : sur une machine froide, sa page met plusieurs secondes à se remplir."""
    from PIL import Image
    for _ in range(60):
        p=st()
        if p:
            shot('attente');x,y=p;im=Image.open(f'{B}/attente.png').convert('RGB').crop((max(0,x-15),y-60,x+15,y-20))
            if max(b-a for a,b in im.getextrema())>40:return
        time.sleep(.3)
    print('pas encore dessine',st())
def ouvre_menu():
    x,y=st();ptr(x,y-40);time.sleep(.2);x,y=st();ptr(x,y-40);ptr(x,y-40,3);ptr(x,y-40,2);time.sleep(.5);return st()
def ligne(dy,dx=0):
    """Clique une ligne du menu ; dy depuis les pieds, dx depuis le milieu du menu."""
    x,y=ouvre_menu();x=(1280+min(max(x-1280,125),899) if x>1280 else min(max(x,125),1155))+3+dx;ptr(x,y+dy);time.sleep(.2);ptr(x,y+dy,1);ptr(x,y+dy,0);time.sleep(.4)
def reglages(T='Réglages du compagnon'):
    """Ouvre la page de réglages, en réessayant si le menu était déjà ouvert."""
    for _ in range(3):
        ligne(SETTINGS)
        for _ in range(25):
            if T in wins():break
            time.sleep(.1)
        if T in wins():break
    wait('la page s ouvre',lambda:T in wins(),1);time.sleep(1);call('Move','(siiii)',T,640,40,560,740);time.sleep(.6)
PERSO=os.path.exists(Q+'/web/menu/fond.svg')  # sans ses fichiers, qui ne sont pas dans le dépôt, c'est Boulon qui est essayé
def ok(quoi,vrai,*info):print('OK  ' if vrai else 'RATE',quoi,*info,flush=True)
def menu_marche(dx=-38 if PERSO else -49):
    """Coupe ou remet le son par le menu : prouve que le compagnon reçoit encore les clics."""
    son=lambda:saved().get('sound',True)
    avant=son()
    for _ in range(3):
        ligne(ICONS,dx)
        if son()!=avant:print('OK   le menu marche encore');return
        time.sleep(1.5)
    print('RATE le menu ne marche plus')
def saved():return json.load(open(os.environ['XDG_CONFIG_HOME']+'/fr.compagnon.app/reglages.json'))

def wait(what,cond,t=12):
    for _ in range(t*10):
        if cond():print('OK  ',what,flush=True);return True
        time.sleep(.1)
    print('RATE',what,st(),flush=True);return False
def plein_ecran():
    return subprocess.Popen(['python3','-c',"import gi;gi.require_version('Gtk','3.0');from gi.repository import Gtk;w=Gtk.Window(title='Film');w.fullscreen();w.connect('destroy',Gtk.main_quit);w.show_all();Gtk.main()"],env={**os.environ,'GDK_BACKEND':'wayland'})
def dnd(on):subprocess.run(['gsettings','set','org.gnome.desktop.notifications','show-banners','false' if on else 'true'])
