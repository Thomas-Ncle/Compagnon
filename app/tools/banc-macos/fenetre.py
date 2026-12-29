# Fenêtre d'essai. python fenetre.py titre gauche haut largeur hauteur [plein]
import sys
from AppKit import NSApplication, NSBackingStoreBuffered, NSMakeRect, NSScreen, NSWindow
from PyObjCTools import AppHelper

title, (x, y, w, h) = sys.argv[1], map(int, sys.argv[2:6])
app = NSApplication.sharedApplication(); app.setActivationPolicy_(0)
top = NSScreen.screens()[0].frame().size.height
win = NSWindow.alloc().initWithContentRect_styleMask_backing_defer_(NSMakeRect(0, 0, w, h), 15, NSBackingStoreBuffered, False)
win.setTitle_(title); win.setFrame_display_(NSMakeRect(x, top - y - h, w, h), True)
win.setCollectionBehavior_(1 << 7) # le plein écran est permis
win.makeKeyAndOrderFront_(None); app.activateIgnoringOtherApps_(True)
if len(sys.argv) > 6: AppHelper.callLater(1, win.toggleFullScreen_, None)
AppHelper.runEventLoop()
