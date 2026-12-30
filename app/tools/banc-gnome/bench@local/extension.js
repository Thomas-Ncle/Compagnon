import Gio from 'gi://Gio';import GLib from 'gi://GLib';import Shell from 'gi://Shell';import Clutter from 'gi://Clutter';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
Gio._promisify(Shell.Screenshot.prototype,'screenshot');
const X=`<node><interface name="t.Bench"><method name="Shot"><arg type="s" direction="in"/></method>
<method name="Wins"><arg type="s" direction="out"/></method>
<method name="Ptr"><arg type="d" direction="in"/><arg type="d" direction="in"/><arg type="i" direction="in"/></method>
<method name="Move"><arg type="s" direction="in"/><arg type="i" direction="in"/><arg type="i" direction="in"/><arg type="i" direction="in"/><arg type="i" direction="in"/></method>
<method name="Ov"><arg type="b" direction="in"/><arg type="s" direction="out"/></method><method name="Key"><arg type="u" direction="in"/><arg type="b" direction="in"/></method><method name="Close"><arg type="s" direction="in"/></method></interface></node>`;
export default class extends Extension{
 enable(){this.d=Gio.DBusExportedObject.wrapJSObject(X,this);this.d.export(Gio.DBus.session,'/t');Gio.bus_own_name_on_connection(Gio.DBus.session,'t.Bench',0,null,null);
  this.v=Clutter.get_default_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.POINTER_DEVICE);
  this.k=Clutter.get_default_backend().get_default_seat().create_virtual_device(Clutter.InputDeviceType.KEYBOARD_DEVICE)}
 disable(){}
 Ov(h){const r=`visible=${Main.overview.visible} demarrage=${Main.layoutManager._startingUp}`;if(h&&!Main.layoutManager._startingUp)Main.overview.hide();return r}
 _w(){return global.get_window_actors().map(a=>a.meta_window)}
 async ShotAsync([f],inv){const s=Gio.File.new_for_path(f).replace(null,false,0,null);await new Shell.Screenshot().screenshot(true,s);s.close(null);inv.return_value(null)}
 Wins(){return JSON.stringify(this._w().map(w=>{const r=w.get_frame_rect();return[w.get_title(),w.get_wm_class(),r.x,r.y,r.width,r.height,w.above,w.has_focus(),w.get_client_type()]}))}
 Ptr(x,y,b){const t=GLib.get_monotonic_time();this.v.notify_absolute_motion(t,x,y);if(b>=0)this.v.notify_button(t,b>1?Clutter.BUTTON_SECONDARY:Clutter.BUTTON_PRIMARY,b%2)}
 Key(k,maj){const t=GLib.get_monotonic_time(),f=(c,d)=>this.k.notify_keyval(t,c,d?Clutter.KeyState.PRESSED:Clutter.KeyState.RELEASED);if(maj)f(0xffe1,1);f(k,1);f(k,0);if(maj)f(0xffe1,0)}
 Move(n,x,y,w,h){this._w().find(i=>i.get_title()===n)?.move_resize_frame(true,x,y,w,h)}
 Close(n){this._w().find(i=>i.get_title()===n)?.delete(global.get_current_time())}
}
