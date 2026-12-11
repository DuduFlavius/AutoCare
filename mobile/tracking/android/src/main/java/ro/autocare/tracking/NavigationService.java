package ro.autocare.tracking;

import android.app.*;
import android.content.*;
import android.location.*;
import android.os.*;
import org.json.*;

public final class NavigationService extends Service implements LocationListener {
    private static final String STOP = "ro.autocare.tracking.NAVIGATION_STOP";
    private static final int NOTIFICATION = 318;
    static volatile Session session;
    static NavigationService running; // Accessed on the main thread.
    private NavigationVoice voice;
    private final NavigationAnnouncements announcements = new NavigationAnnouncements();

    static final class Session {
        final String owner;
        final String destination;
        final NavigationProgress.Step[] steps;
        final boolean english;
        final double[] remainingByStep;
        int arrivalFixes;
        long lastArrivalFix;
        volatile Location lastPosition;
        int step;
        volatile NavigationAnnouncements.Mode mode = NavigationAnnouncements.Mode.OFF;

        Session(String owner, String destination, NavigationProgress.Step[] steps, boolean english) {
            this.owner = owner;
            this.destination = destination;
            this.steps = steps;
            this.remainingByStep = NavigationProgress.remainingByStep(steps);
            this.english = english;
        }
    }

    private LocationManager locations;
    private Notification.Builder notification;
    private String lastMessage = "";
    private String repeatableInstruction = "";
    private Session shown;

    static void stop(Context context, String owner) {
        Session current = session;
        if (current != null && current.owner.equals(owner)) {
            session = null;
            context.stopService(new Intent(context, NavigationService.class));
        }
    }

    @Override public int onStartCommand(Intent intent, int flags, int id) {
        if (intent != null && STOP.equals(intent.getAction())) {
            stopGuidance();
            return START_NOT_STICKY;
        }
        Session current = session;
        if (current == null) {
            stopSelf();
            return START_NOT_STICKY;
        }
        try {
            NotificationManager notifications = getSystemService(NotificationManager.class);
            if (Build.VERSION.SDK_INT >= 26) notifications.createNotificationChannel(new NotificationChannel(
                "autocare-navigation", "AutoCare Navigation", NotificationManager.IMPORTANCE_LOW));
            int pendingFlags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
            PendingIntent stop = PendingIntent.getService(this, NOTIFICATION,
                new Intent(this, NavigationService.class).setAction(STOP), pendingFlags);
            notification = (Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, "autocare-navigation") : new Notification.Builder(this))
                .setSmallIcon(android.R.drawable.ic_menu_directions)
                .setContentTitle(current.destination)
                .setContentText(current.english ? "Waiting for GPS" : "Se caută GPS")
                .setOnlyAlertOnce(true)
                .setOngoing(true)
                .addAction(new Notification.Action.Builder(android.R.drawable.ic_media_pause,
                    current.english ? "Stop guidance" : "Oprește ghidarea", stop).build());
            Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
            if (launch != null) notification.setContentIntent(PendingIntent.getActivity(this, NOTIFICATION, launch, pendingFlags));
            startForeground(NOTIFICATION, notification.build());
            if (voice == null || (shown != null && shown.english != current.english)) {
                if (voice != null) voice.close();
                voice = new NavigationVoice(this, current.english);
            } else voice.stop();
            running = this;
            if (shown != current) announcements.reset();
            shown = current;
            lastMessage = "";
            repeatableInstruction = "";
            locations = getSystemService(LocationManager.class);
            locations.removeUpdates(this);
            locations.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, this, Looper.getMainLooper());
        } catch (RuntimeException failure) {
            stopGuidance();
        }
        return START_NOT_STICKY;
    }

    @Override public void onLocationChanged(Location location) {
        Session current = session;
        if (current == null || current != shown) return;
        current.lastPosition = new Location(location);
        if (announcements.arrived()) { arrive(current); return; }
        long age = SystemClock.elapsedRealtimeNanos() - location.getElapsedRealtimeNanos();
        if (!location.hasAccuracy() || location.getAccuracy() > 50 || age < 0 || age > 8_000_000_000L) {
            current.arrivalFixes = 0;
            repeatableInstruction = "";
            if (voice != null) voice.stop();
            update(current.english ? "Waiting for accurate GPS" : "Se așteaptă un semnal GPS precis");
            return;
        }
        double bearing = location.hasSpeed() && location.getSpeed() >= 2 && location.hasBearing() ? location.getBearing() : Double.NaN;
        NavigationProgress.Result progress = NavigationProgress.at(current.steps, current.step, location.getLatitude(),
            location.getLongitude(), bearing, current.remainingByStep);
        if (progress.gap() > Math.max(65, location.getAccuracy() * 2) || progress.step() > current.step + 2) {
            current.arrivalFixes = 0;
            repeatableInstruction = "";
            if (voice != null) voice.stop();
            update(current.english ? "Off route. Open AutoCare to reroute." : "Ai ieșit de pe traseu. Deschide AutoCare pentru recalculare.");
            return;
        }
        if (progress.gap() <= Math.min(22, location.getAccuracy() + 6))
            current.step = progress.step();
        boolean nearEnd = false;
        if (location.getAccuracy() <= 25 && progress.remaining() <= 35 && progress.gap() <= 25) {
            double[][] last = current.steps[current.steps.length - 1].coordinates();
            double[] endpoint = last[last.length - 1];
            float[] distanceToEnd = new float[1];
            Location.distanceBetween(location.getLatitude(), location.getLongitude(), endpoint[1], endpoint[0], distanceToEnd);
            nearEnd = distanceToEnd[0] <= 40;
        }
        long timestamp = location.getElapsedRealtimeNanos();
        if (!nearEnd) current.arrivalFixes = 0;
        else if (timestamp > current.lastArrivalFix) {
            if (timestamp - current.lastArrivalFix > 6_000_000_000L) current.arrivalFixes = 0;
            current.lastArrivalFix = timestamp;
            if (++current.arrivalFixes >= 2) { arrive(current); return; }
        }
        String instruction = progress.next().isEmpty() ? (current.english ? "Continue to destination" : "Continuă spre destinație") : progress.next();
        if (announcements.moveToStep(current.step)) {
            repeatableInstruction = "";
            if (voice != null) voice.stop();
        }
        NavigationAnnouncements.Turn turn = announcements.advance(progress.untilTurn(), location.hasSpeed() ? location.getSpeed() : 0);
        if (current.mode == NavigationAnnouncements.Mode.FULL && turn != null && !progress.next().isEmpty()) {
            int meters = turn.meters();
            String sentence = meters == 0 ? instruction : (current.english ? "In " : "Peste ") + meters
                + (current.english ? " meters, " : " de metri, ") + instruction;
            if (voice != null && voice.speak(sentence)) {
                repeatableInstruction = instruction;
                announcements.markTurn(turn);
            }
        }
        update(instruction + " · " + (Math.round(progress.untilTurn() / 10) * 10) + " m");
    }

    private void arrive(Session current) {
        repeatableInstruction = "";
        if (announcements.reachDestination() && voice != null) voice.stop();
        update(current.english ? "You arrived" : "Ai ajuns");
        if (announcements.canAnnounceArrival(current.mode) && voice != null &&
            voice.speak(current.english ? "You have arrived." : "Ai ajuns la destinație.")) announcements.markArrival();
    }

    boolean setAudio(Session current, NavigationAnnouncements.Mode mode, boolean test, String event) {
        if (shown != current || voice == null) return false;
        if (mode != current.mode && mode != NavigationAnnouncements.Mode.FULL) voice.stop();
        current.mode = mode;
        if ("repeat".equals(event)) {
            Location fix = current.lastPosition;
            long age = fix == null ? Long.MAX_VALUE : SystemClock.elapsedRealtimeNanos() - fix.getElapsedRealtimeNanos();
            return mode == NavigationAnnouncements.Mode.FULL && age >= 0 && age < 8_000_000_000L &&
                !repeatableInstruction.isEmpty() && voice.speak(repeatableInstruction);
        }
        if (test) return voice.speak(current.english ? "AutoCare voice guidance is ready." : "Ghidarea vocală AutoCare este pregătită.");
        if ("arrival".equals(event)) arrive(current);
        if ("reroute".equals(event) && mode != NavigationAnnouncements.Mode.OFF && !announcements.arrived())
            voice.speak(current.english ? "Rerouting." : "Traseul se recalculează.");
        return true;
    }

    private void update(String message) {
        if (message.equals(lastMessage)) return;
        lastMessage = message;
        notification.setContentText(message).setStyle(new Notification.BigTextStyle().bigText(message));
        getSystemService(NotificationManager.class).notify(NOTIFICATION, notification.build());
    }

    @Override public void onProviderDisabled(String provider) {
        if (shown != null && notification != null) update(shown.english ? "GPS is turned off" : "GPS-ul este oprit");
    }

    private void stopGuidance() {
        session = null;
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override public void onDestroy() {
        if (session == shown) session = null;
        if (locations != null) locations.removeUpdates(this);
        if (running == this) running = null;
        if (voice != null) voice.close();
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent intent) { return null; }
}
