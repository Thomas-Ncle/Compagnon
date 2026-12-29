# Mémoire (PSS : part réelle, sans compter deux fois ce qui est partagé) et processeur au repos.
import sys;sys.path.insert(0,__file__.rsplit('/',1)[0])
from lib import *
def famille(p):
    o=subprocess.run(['ps','-eo','pid,ppid'],capture_output=True,text=True).stdout.split('\n')[1:];k={};[k.setdefault(int(l.split()[1]),[]).append(int(l.split()[0])) for l in o if l.strip()]
    r=[p]
    for q in r:r+=k.get(q,[])
    return r
def pss(ps):return sum(int(l.split()[1]) for p in ps for l in open(f'/proc/{p}/smaps_rollup') if l.startswith('Pss:'))//1024
def cpu(ps):return sum(sum(map(int,open(f'/proc/{p}/stat').read().rsplit(')',1)[1].split()[11:13])) for p in ps)
ptr(110,790);a=boot(playful=5,nasty=1,mischief=0,sound=False);time.sleep(4);f=famille(a.pid);c=cpu(f);time.sleep(14)
print('processus',len(f),'memoire',pss(f),'Mo','processeur %.1f %%'%((cpu(f)-c)/14));a.kill()
