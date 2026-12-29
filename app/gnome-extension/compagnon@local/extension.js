import Clutter from 'gi://Clutter';
import Gio from 'gi://Gio';
import Meta from 'gi://Meta';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';

const NAME = 'fr.compagnon.Bridge';
const PATH = '/fr/compagnon/Bridge';
const IFACE = `<node><interface name="${NAME}">
  <method name="GetState"><arg type="s" direction="out"/></method>
  <method name="MoveWindow">
    <arg type="u" direction="in"/><arg type="i" direction="in"/><arg type="i" direction="in"/>
  </method>
  <method name="MoveMouse"><arg type="i" direction="in"/><arg type="i" direction="in"/></method>
</interface></node>`;

const isCompagnon = w => w.get_title()?.startsWith('Compagnon') && w.get_wm_class()?.toLowerCase() === 'compagnon';
const isMovable = w => w.allows_move() && !w.is_maximized() && !w.is_fullscreen();

// N'expose ni titre ni nom d'application : seulement des rectangles, « Ne pas déranger » et la durée d'inactivité.
export default class CompagnonBridge extends Extension {
    enable() {
        this._notifications = new Gio.Settings({schema_id: 'org.gnome.desktop.notifications'});
        this._dbus = Gio.DBusExportedObject.wrapJSObject(IFACE, this);
        this._dbus.export(Gio.DBus.session, PATH);
        this._owner = Gio.bus_own_name_on_connection(
            Gio.DBus.session, NAME, Gio.BusNameOwnerFlags.NONE, null, null);
    }

    disable() {
        Gio.bus_unown_name(this._owner);
        this._dbus.unexport();
        this._dbus = this._owner = this._notifications = null;
    }

    _windows() {
        const workspace = global.workspace_manager.get_active_workspace();
        return global.get_window_actors()
            .map(actor => actor.meta_window)
            .filter(w => w && !w.minimized && w.located_on_workspace(workspace) && !isCompagnon(w) &&
                [Meta.WindowType.NORMAL, Meta.WindowType.DIALOG].includes(w.get_window_type()))
            .reverse(); // du premier plan vers l'arrière-plan
    }

    GetState() {
        const [x, y] = global.get_pointer();
        const edges = r => ({left: r.x, top: r.y, right: r.x + r.width, bottom: r.y + r.height});
        const {monitors, primaryIndex} = Main.layoutManager;
        const screens = monitors.map((_, i) => ({
            area: edges(Main.layoutManager.getWorkAreaForMonitor(i)), full: global.display.get_monitor_in_fullscreen(i),
        }));
        screens.unshift(...screens.splice(primaryIndex, 1)); // l'écran principal en premier
        return JSON.stringify({
            area: screens[0].area,
            screens,
            dnd: !this._notifications.get_boolean('show-banners'),
            idle: global.backend.get_core_idle_monitor().get_idletime(),
            mouse: {x, y},
            windows: this._windows().map(w => ({
                id: w.get_stable_sequence(), movable: isMovable(w), ...edges(w.get_frame_rect()),
            })),
        });
    }

    MoveWindow(id, x, y) {
        const w = this._windows().find(win => win.get_stable_sequence() === id);
        if (w && isMovable(w))
            w.move_frame(true, x, y);
    }

    // Seulement tout près du compagnon : ce service ne permet pas de piloter la souris à distance.
    MoveMouse(x, y) {
        const near = global.get_window_actors().map(a => a.meta_window).filter(w => w && isCompagnon(w)).some(w => {
            const r = w.get_frame_rect();
            return x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
        });
        if (near)
            Clutter.get_default_backend().get_default_seat().warp_pointer(x, y);
    }
}
