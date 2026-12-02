package ro.autocare.tracking;

final class NavigationProgress {
    record Step(double[][] coordinates, double meters, String instruction) {}
    record Result(int step, double gap, double untilTurn, double remaining, String next) {}

    static Result at(Step[] steps, int fromStep, double latitude, double longitude) {
        return at(steps, fromStep, latitude, longitude, Double.NaN, remainingByStep(steps));
    }

    static double[] remainingByStep(Step[] steps) {
        double[] remaining = new double[steps.length];
        for (int i = steps.length - 2; i >= 0; i--)
            remaining[i] = remaining[i + 1] + steps[i + 1].meters();
        return remaining;
    }

    static Result at(Step[] steps, int fromStep, double latitude, double longitude, double bearing, double[] remainingByStep) {
        int index = fromStep;
        double best = Double.POSITIVE_INFINITY;
        double bestScore = Double.POSITIVE_INFINITY;
        double fraction = 0;
        double scale = 111195 * Math.cos(Math.toRadians(latitude));
        for (int i = fromStep; i < Math.min(steps.length, fromStep + 6); i++) {
            double[][] points = steps[i].coordinates();
            double length = 0;
            double nearest = Double.POSITIVE_INFINITY;
            double matched = 0;
            double score = Double.POSITIVE_INFINITY;
            for (int j = 1; j < points.length; j++) {
                double x = (points[j - 1][0] - longitude) * scale;
                double y = (points[j - 1][1] - latitude) * 111195;
                double dx = (points[j][0] - points[j - 1][0]) * scale;
                double dy = (points[j][1] - points[j - 1][1]) * 111195;
                double segment = Math.hypot(dx, dy);
                double ratio = segment == 0 ? 0 : Math.max(0, Math.min(1, -(x * dx + y * dy) / (segment * segment)));
                double gap = Math.hypot(x + ratio * dx, y + ratio * dy);
                double heading = (Math.toDegrees(Math.atan2(dx, dy)) + 360) % 360;
                double directionPenalty = Double.isFinite(bearing)
                    ? Math.min(24, Math.abs((heading - bearing + 540) % 360 - 180) * 0.18) : 0;
                double candidate = gap + directionPenalty;
                if (segment > 0 && candidate < score) {
                    score = candidate;
                    nearest = gap;
                    matched = length + ratio * segment;
                }
                length += segment;
            }
            score += (i - fromStep) * 2;
            if (score + 3 < bestScore) {
                bestScore = score;
                index = i;
                best = nearest;
                fraction = length == 0 ? 0 : matched / length;
            }
        }
        double until = steps[index].meters() * (1 - fraction);
        double remaining = until + remainingByStep[index];
        return new Result(index, best, until, remaining, index + 1 < steps.length ? steps[index + 1].instruction() : "");
    }
}
