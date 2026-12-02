package ro.autocare.tracking;

import org.junit.Test;
import static org.junit.Assert.*;

public class NavigationAnnouncementsTest {
    @Test public void rerouteAllowsNextInstructionAtTheSameStep() {
        var guidance = new NavigationAnnouncements();
        assertTrue(guidance.moveToStep(0));
        var first = guidance.advance(186, 12);
        assertEquals(180, first.meters());
        guidance.markTurn(first);
        assertNull(guidance.advance(184, 12));
        var near = guidance.advance(115, 12);
        assertEquals(110, near.meters());
        guidance.markTurn(near);
        assertNull(guidance.advance(110, 12));
        var immediate = guidance.advance(32, 12);
        assertEquals(0, immediate.meters());
        guidance.markTurn(immediate);
        assertNull(guidance.advance(10, 12));
        guidance.reset();
        assertTrue(guidance.moveToStep(0));
        assertNotNull(guidance.advance(186, 12));
    }

    @Test public void arrivalIsRetriedUntilAcceptedAndRespectsMute() {
        var guidance = new NavigationAnnouncements();
        assertTrue(guidance.reachDestination());
        assertFalse(guidance.reachDestination());
        assertFalse(guidance.canAnnounceArrival(NavigationAnnouncements.Mode.OFF));
        assertTrue(guidance.canAnnounceArrival(NavigationAnnouncements.Mode.ALERTS));
        guidance.markArrival();
        assertFalse(guidance.canAnnounceArrival(NavigationAnnouncements.Mode.FULL));
        guidance.reset();
        assertFalse(guidance.arrived());
        assertEquals(NavigationAnnouncements.Mode.OFF, NavigationAnnouncements.Mode.from(null, true));
        assertEquals(NavigationAnnouncements.Mode.ALERTS, NavigationAnnouncements.Mode.from("alerts", true));
    }

    @Test public void distantFutureSegmentsCannotTakeOverOnLoop() {
        var straight = new NavigationProgress.Step(new double[][]{{21,45},{21.001,45}}, 80, "straight");
        var remote = new NavigationProgress.Step(new double[][]{{22,45},{22.001,45}}, 80, "remote");
        var loop = new NavigationProgress.Step(new double[][]{{21,45.0002},{21.001,45.0002}}, 80, "loop");
        var steps = new NavigationProgress.Step[]{straight,remote,remote,remote,remote,remote,loop};
        var remaining = NavigationProgress.remainingByStep(steps);
        var position = NavigationProgress.at(steps, 0, 45.0002, 21.0005, 90, remaining);
        assertEquals(0, position.step());
        assertEquals(520, position.remaining(), 0.01);
    }
}
