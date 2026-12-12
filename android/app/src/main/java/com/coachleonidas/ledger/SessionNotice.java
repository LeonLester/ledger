package com.coachleonidas.ledger;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;

/**
 * The notification bar while a session runs. One ongoing notification carries the session name, the exercise and set, and a clock that the
 * system draws by itself: a count down while resting, the elapsed time otherwise. A second notification rings when the rest is over. An alarm
 * fires it, so it works with the app in the background or closed. The state sits in SharedPreferences because the alarm may wake a process
 * that has no web view.
 */
final class SessionNotice {
    private SessionNotice() {}

    static final String LIVE_CHANNEL = "session_live";
    static final String ALERT_CHANNEL = "rest_alert";
    static final String[] TONES = {"ringtone", "notification", "alarm"};
    static final int LIVE_ID = 7002;
    static final int ALERT_ID = 7003;
    static final String ACTION_REST_END = "com.coachleonidas.ledger.REST_END";
    private static final String PREFS = "ledger_session_notice";
    private static final long[] BUZZ = {0, 400, 150, 400, 150, 400};
    /** The ring stops by itself after this long, so a phone left on the bench does not ring for the whole ringtone. */
    private static final long RING_MS = 10_000;

    static void channels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel live = new NotificationChannel(LIVE_CHANNEL, "Session", NotificationManager.IMPORTANCE_LOW);
        live.setDescription("Shows the running session, the rest time left and the elapsed time");
        live.setShowBadge(false);
        live.setSound(null, null);
        live.enableVibration(false);
        live.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(live);

        // a channel's sound cannot change after it is made, so each tone has its own channel
        for (String tone : TONES) {
            NotificationChannel alert = new NotificationChannel(alertChannel(tone), "Rest over: " + tone, NotificationManager.IMPORTANCE_HIGH);
            alert.setDescription("Rings and vibrates when your rest is over");
            AudioAttributes aa = new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .build();
            alert.setSound(ringtone(tone), aa);
            alert.enableVibration(true);
            alert.setVibrationPattern(BUZZ);
            alert.enableLights(true);
            alert.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(alert);
        }
    }

    private static String alertChannel(String tone) {
        return "ringtone".equals(tone) ? ALERT_CHANNEL : ALERT_CHANNEL + "_" + tone;
    }

    private static Uri ringtone(String tone) {
        int type = "alarm".equals(tone) ? RingtoneManager.TYPE_ALARM : "notification".equals(tone) ? RingtoneManager.TYPE_NOTIFICATION : RingtoneManager.TYPE_RINGTONE;
        return RingtoneManager.getDefaultUri(type);
    }

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static PendingIntent open(Context c) {
        Intent i = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
        if (i == null) i = new Intent();
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static PendingIntent restAlarm(Context c) {
        Intent i = new Intent(c, RestAlarmReceiver.class).setAction(ACTION_REST_END);
        return PendingIntent.getBroadcast(c, ALERT_ID, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Stores what the notification shows and posts it. Sets the rest alarm when a rest is running and the ring is wanted. */
    static void show(Context c, String title, String text, String next, String detail, long start, long restUntil, boolean ring, String tone) {
        prefs(c).edit()
            .putBoolean("live", true).putString("title", title).putString("text", text).putString("next", next).putString("detail", detail)
            .putLong("start", start).putLong("restUntil", restUntil).putBoolean("ring", ring).putString("tone", tone)
            .apply();
        arm(c, restUntil);
        post(c);
    }

    private static void arm(Context c, long restUntil) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = restAlarm(c);
        am.cancel(pi);
        if (restUntil <= System.currentTimeMillis()) return;
        try {
            am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, restUntil, pi);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, restUntil, pi);
        }
    }

    /** Builds the ongoing notification from the stored state. */
    static void post(Context c) {
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("live", false)) return;
        channels(c);
        long now = System.currentTimeMillis();
        long restUntil = p.getLong("restUntil", 0);
        boolean resting = restUntil > now;
        String title = p.getString("title", "Ledger");
        String text = resting ? p.getString("next", "") : p.getString("text", "");
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, LIVE_CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_ledger)
            .setColor(0xFF2F6BFF)
            .setContentTitle(resting ? "Rest" : title)
            .setContentText(resting && text.length() > 0 ? title + ". " + text : text)
            .setSubText(p.getString("detail", ""))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setWhen(resting ? restUntil : p.getLong("start", now))
            .setChronometerCountDown(resting)
            .setCategory(NotificationCompat.CATEGORY_STATUS)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(open(c));
        try {
            NotificationManagerCompat.from(c).notify(LIVE_ID, b.build());
        } catch (SecurityException e) {
            // notifications are not allowed: nothing to show
        }
    }

    /** The rest is over: ring, then show the elapsed clock again. */
    static void restEnded(Context c) {
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("live", false)) return;
        long restUntil = p.getLong("restUntil", 0);
        if (restUntil == 0 || restUntil > System.currentTimeMillis() + 2000) return; // a stale alarm: the rest was moved
        p.edit().putLong("restUntil", 0).apply();
        if (p.getBoolean("ring", true)) ring(c, p.getString("next", "Next set"), p.getString("tone", "ringtone"));
        post(c);
    }

    private static void ring(Context c, String next, String tone) {
        channels(c);
        NotificationCompat.Builder b = new NotificationCompat.Builder(c, alertChannel(tone))
            .setSmallIcon(R.drawable.ic_stat_ledger)
            .setColor(0xFF2F6BFF)
            .setContentTitle("Rest over")
            .setContentText(next)
            .setAutoCancel(true)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setSound(ringtone(tone))
            .setVibrate(BUZZ)
            .setTimeoutAfter(RING_MS)
            .setContentIntent(open(c));
        try {
            NotificationManagerCompat.from(c).notify(ALERT_ID, b.build());
        } catch (SecurityException e) {
            // notifications are not allowed: nothing to ring
        }
    }

    /** The session is over: remove both notifications and the alarm. */
    static void hide(Context c) {
        prefs(c).edit().clear().apply();
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(restAlarm(c));
        NotificationManagerCompat nm = NotificationManagerCompat.from(c);
        nm.cancel(LIVE_ID);
        nm.cancel(ALERT_ID);
    }
}
