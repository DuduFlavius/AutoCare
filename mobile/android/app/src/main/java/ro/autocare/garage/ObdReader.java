package ro.autocare.garage;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;

final class ObdReader {
    private static final String SYSTEMS = "PCBU";

    private ObdReader() {}

    static Double voltage(String response) {
        Integer raw = pid(response, "4142", 2);
        return raw == null ? null : raw / 1000.0;
    }

    static Integer rpm(String response) {
        Integer raw = pid(response, "410C", 2);
        return raw == null ? null : Math.round(raw / 4.0f);
    }

    static Integer coolant(String response) {
        Integer raw = pid(response, "4105", 1);
        return raw == null ? null : raw - 40;
    }

    static Double engineLoad(String response) {
        Integer raw = pid(response, "4104", 1);
        return raw == null ? null : Math.round(raw * 1000.0 / 255.0) / 10.0;
    }

    static Integer speed(String response) {
        return pid(response, "410D", 1);
    }

    private static Integer pid(String response, String prefix, int count) {
        Integer result = null;
        for (String line : response.split("[\r\n]+")) {
            String hex = line.replace(" ", "").trim().toUpperCase(Locale.ROOT);
            if (!hex.startsWith(prefix) || !hex.matches("[A-F0-9]+") || hex.length() < prefix.length() + count * 2) continue;
            int value = Integer.parseInt(hex.substring(prefix.length(), prefix.length() + count * 2), 16);
            if (result != null && result != value) return null;
            result = value;
        }
        return result;
    }

    static List<String> codes(String response) {
        var codes = new LinkedHashSet<String>();
        for (String line : response.split("[\r\n]+")) {
            String hex = line.replace(" ", "").trim().toUpperCase(Locale.ROOT);
            if (!hex.startsWith("43") || !hex.matches("([A-F0-9]{2})+")) continue;
            int byteLength = (hex.length() - 2) / 2;
            int start = 2;
            int last = hex.length();
            if (byteLength % 2 != 0) {
                int count = Integer.parseInt(hex.substring(2, 4), 16);
                start = 4;
                last = start + count * 4;
                if (last > hex.length() || !hex.substring(last).matches("0*")) continue;
            }
            for (int offset = start; offset + 4 <= last && codes.size() < 30; offset += 4) {
                int raw = Integer.parseInt(hex.substring(offset, offset + 4), 16);
                if (raw != 0) codes.add(SYSTEMS.charAt(raw >> 14) + String.format(Locale.ROOT, "%04X", raw & 0x3fff));
            }
        }
        return new ArrayList<>(codes);
    }
}
