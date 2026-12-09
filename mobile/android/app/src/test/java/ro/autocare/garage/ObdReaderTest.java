package ro.autocare.garage;

import org.junit.Test;
import java.util.List;
import static org.junit.Assert.*;

public class ObdReaderTest {
    @Test
    public void decodesSupportedPidResponsesAndRejectsConflictingEcus() {
        assertEquals(1726, ObdReader.rpm("010C\r41 0C 1A F8").intValue());
        assertEquals(90, ObdReader.coolant("41 05 82").intValue());
        assertEquals(12.5, ObdReader.voltage("41 42 30 D4"), 0.0001);
        assertEquals(50.2, ObdReader.engineLoad("41 04 80"), 0.0001);
        assertEquals(64, ObdReader.speed("41 0D 40").intValue());
        assertNull(ObdReader.speed("NO DATA"));
        assertNull(ObdReader.voltage("NO DATA"));
        assertNull(ObdReader.rpm("41 0C 1A F8\r41 0C 00 00"));
    }

    @Test
    public void decodesModeThreeWithoutTreatingCountAndPaddingAsCodes() {
        assertEquals(List.of("P0133"),ObdReader.codes("03\r43 01 01 33 00 00"));
        assertEquals(List.of("P0133","C0300"),ObdReader.codes("43 01 33 43 00"));
        assertTrue(ObdReader.codes("43 00 00 00").isEmpty());
        assertTrue(ObdReader.codes("43 10 01 33 00 00").isEmpty());
    }
}
