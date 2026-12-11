package com.coachleonidas.ledger;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Fires when a rest ends, even if the app is in the background or closed. */
public class RestAlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !SessionNotice.ACTION_REST_END.equals(intent.getAction())) return;
        SessionNotice.restEnded(context);
    }
}
