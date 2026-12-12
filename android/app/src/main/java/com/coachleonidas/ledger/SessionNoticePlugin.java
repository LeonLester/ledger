package com.coachleonidas.ledger;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Lets the web code put the running session in the notification bar and ring when the rest is over. */
@CapacitorPlugin(name = "SessionNotice")
public class SessionNoticePlugin extends Plugin {

    @PluginMethod
    public void show(PluginCall call) {
        JSObject d = call.getData();
        SessionNotice.show(
            getContext(),
            call.getString("title", "Ledger"),
            call.getString("text", ""),
            call.getString("next", ""),
            call.getString("detail", ""),
            d.optLong("start", System.currentTimeMillis()),
            d.optLong("restUntil", 0),
            call.getBoolean("ring", true),
            call.getString("tone", "ringtone")
        );
        call.resolve();
    }

    @PluginMethod
    public void hide(PluginCall call) {
        SessionNotice.hide(getContext());
        call.resolve();
    }
}
