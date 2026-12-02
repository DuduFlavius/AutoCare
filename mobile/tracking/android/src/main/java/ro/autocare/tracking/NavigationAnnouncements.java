package ro.autocare.tracking;

/** Tracks what was accepted by the speech engine for the current route. */
final class NavigationAnnouncements {
    enum Mode {
        OFF, ALERTS, FULL;

        static Mode from(String mode, boolean legacyMuted) {
            if ("full".equals(mode)) return FULL;
            if ("alerts".equals(mode)) return ALERTS;
            if ("off".equals(mode)) return OFF;
            return legacyMuted ? OFF : FULL;
        }
    }

    private int step = -1;
    private int lastTurn = Integer.MAX_VALUE;
    private boolean arrived;
    private boolean arrivalAnnounced;

    void reset() {
        step = -1;
        lastTurn = Integer.MAX_VALUE;
        arrived = false;
        arrivalAnnounced = false;
    }

    boolean moveToStep(int next) {
        if (next == step) return false;
        step = next;
        lastTurn = Integer.MAX_VALUE;
        return true;
    }

    record Turn(int bucket, int meters) {}

    Turn advance(double remaining, double speed) {
        double movingSpeed = Double.isFinite(speed) ? Math.max(0, Math.min(42, speed)) : 0;
        int now = (int) Math.max(18, movingSpeed * 3);
        int near = (int) Math.max(70, movingSpeed * 10);
        int far = (int) Math.max(140, movingSpeed * 19);
        int bucket = remaining <= now ? 0 : remaining <= near ? 1 : remaining <= far && movingSpeed >= 10 ? 2 : -1;
        if (bucket < 0 || bucket >= lastTurn) return null;
        // Speak the measured distance, rounded down, instead of a fixed label for an entire bucket.
        return new Turn(bucket, bucket == 0 ? 0 : Math.max(10, (int) (remaining / 10) * 10));
    }

    void markTurn(Turn turn) { lastTurn = Math.min(lastTurn, turn.bucket()); }

    boolean reachDestination() {
        if (arrived) return false;
        arrived = true;
        return true;
    }

    boolean arrived() { return arrived; }
    boolean canAnnounceArrival(Mode mode) { return arrived && !arrivalAnnounced && mode != Mode.OFF; }
    void markArrival() { arrivalAnnounced = true; }
}
