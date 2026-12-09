package ro.autocare.garage;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.os.Build;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

@CapacitorPlugin(name = "AutoCareObd", permissions = {
    @Permission(alias = "pairedBluetooth", strings = { Manifest.permission.BLUETOOTH_CONNECT })
})
public class AutoCareObdPlugin extends Plugin {
    private static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final int TIMEOUT_SECONDS = 19;
    private static final int MAX_RESPONSE = 4096;
    private final AtomicBoolean reading = new AtomicBoolean(false);
    private volatile BluetoothSocket activeSocket;
    private volatile BluetoothSocket sessionSocket;
    private final AtomicInteger sessionRevision = new AtomicInteger(0);

    @PluginMethod
    public void pairedDevices(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 31 && getPermissionState("pairedBluetooth") != PermissionState.GRANTED) {
            requestPermissionForAlias("pairedBluetooth", call, "pairedPermission");
            return;
        }
        pairedPermission(call);
    }

    @SuppressLint("MissingPermission")
    @PermissionCallback
    private void pairedPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 31 && getPermissionState("pairedBluetooth") != PermissionState.GRANTED) {
            call.reject("Bluetooth is unavailable.", "OBD_PERMISSION");
            return;
        }
        try {
            BluetoothAdapter adapter = adapter();
            if (adapter == null || !adapter.isEnabled()) {
                call.reject("Bluetooth is unavailable.", "OBD_UNAVAILABLE");
                return;
            }
            JSArray devices = new JSArray();
            for (BluetoothDevice device : adapter.getBondedDevices()) {
                if (device.getType() == BluetoothDevice.DEVICE_TYPE_LE) continue;
                JSObject value = new JSObject();
                value.put("id", device.getAddress());
                value.put("name", device.getName() == null ? "" : device.getName());
                devices.put(value);
            }
            JSObject result = new JSObject();
            result.put("devices", devices);
            call.resolve(result);
        } catch (SecurityException denied) {
            call.reject("Bluetooth is unavailable.", "OBD_PERMISSION");
        }
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void readSnapshot(PluginCall call) {
        String address = call.getString("id", "");
        if (!BluetoothAdapter.checkBluetoothAddress(address) ||
                (Build.VERSION.SDK_INT >= 31 && getPermissionState("pairedBluetooth") != PermissionState.GRANTED)) {
            call.reject("Select a paired adapter.", "OBD_PERMISSION");
            return;
        }
        if (!reading.compareAndSet(false, true)) {
            call.reject("An adapter read is already running.", "OBD_BUSY");
            return;
        }
        new Thread(() -> performRead(call,address),"AutoCare-OBD-read").start();
    }

    @SuppressLint("MissingPermission")
    private BluetoothSocket pairedSocket(String address) throws IOException {
        BluetoothAdapter adapter = adapter();
        if (adapter == null || !adapter.isEnabled()) throw new IOException("Bluetooth unavailable.");
        BluetoothDevice device = adapter.getBondedDevices().stream()
            .filter(row -> row.getAddress().equals(address) && row.getType() != BluetoothDevice.DEVICE_TYPE_LE)
            .findFirst().orElseThrow(() -> new IOException("Paired adapter unavailable."));
        return device.createRfcommSocketToServiceRecord(SPP);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void connect(PluginCall call) {
        String address = call.getString("id", "");
        if (!BluetoothAdapter.checkBluetoothAddress(address) ||
                (Build.VERSION.SDK_INT >= 31 && getPermissionState("pairedBluetooth") != PermissionState.GRANTED)) {
            call.reject("Select a paired adapter.", "OBD_PERMISSION");
            return;
        }
        if (!reading.compareAndSet(false, true)) { call.reject("Adapter busy.", "OBD_BUSY"); return; }
        closeSession();
        int revision = sessionRevision.get();
        new Thread(() -> {
            var deadline = Executors.newSingleThreadScheduledExecutor();
            BluetoothSocket socket = null;
            try {
                socket = pairedSocket(address);
                BluetoothSocket attempt = socket;
                activeSocket = socket;
                deadline.schedule(() -> closeSocket(attempt), TIMEOUT_SECONDS, TimeUnit.SECONDS);
                socket.connect();
                exchange(socket,"ATE0");
                exchange(socket,"ATH0");
                synchronized (this) {
                    if (revision != sessionRevision.get()) throw new IOException("Connection cancelled.");
                    sessionSocket = socket;
                }
                call.resolve();
            } catch (IOException | SecurityException error) {
                closeSocket(socket);
                call.reject("Adapter connection failed.", "OBD_UNAVAILABLE");
            } finally { activeSocket = null; deadline.shutdownNow(); reading.set(false); }
        },"AutoCare-OBD-connect").start();
    }

    @PluginMethod
    public void disconnect(PluginCall call) {
        closeSession();
        call.resolve();
    }

    @PluginMethod
    public void readLive(PluginCall call) {
        BluetoothSocket socket = sessionSocket;
        if (socket == null || !socket.isConnected()) { call.reject("Adapter unavailable.", "OBD_UNAVAILABLE"); return; }
        if (!reading.compareAndSet(false, true)) { call.reject("Adapter busy.", "OBD_BUSY"); return; }
        new Thread(() -> {
            var deadline = Executors.newSingleThreadScheduledExecutor();
            try {
                deadline.schedule(() -> closeSocket(socket), TIMEOUT_SECONDS, TimeUnit.SECONDS);
                call.resolve(measurements(socket));
            } catch (IOException | SecurityException error) {
                closeSession();
                call.reject("The adapter did not complete the read.", "OBD_UNAVAILABLE");
            } finally { deadline.shutdownNow(); reading.set(false); }
        },"AutoCare-OBD-live").start();
    }

    private static JSObject measurements(BluetoothSocket socket) throws IOException {
        // Only fixed read-only OBD requests are accepted. AT commands configure the serial adapter.
        List<String> codes = ObdReader.codes(exchange(socket,"03"));
        Integer rpm = ObdReader.rpm(exchange(socket,"010C"));
        Integer coolant = ObdReader.coolant(exchange(socket,"0105"));
        Double voltage = ObdReader.voltage(exchange(socket,"0142"));
        Double load = ObdReader.engineLoad(exchange(socket,"0104"));
        Integer speed = ObdReader.speed(exchange(socket,"010D"));
        JSArray returnedCodes = new JSArray();
        for (String code : codes) returnedCodes.put(code);
        JSObject result = new JSObject();
        result.put("codes",returnedCodes);
        result.put("rpm",rpm == null ? JSONObject.NULL : rpm);
        result.put("coolant",coolant == null ? JSONObject.NULL : coolant);
        result.put("voltage",voltage == null ? JSONObject.NULL : voltage);
        if (load != null) result.put("load",load);
        if (speed != null) result.put("speed",speed);
        return result;
    }

    @SuppressLint("MissingPermission")
    private void performRead(PluginCall call, String address) {
        var deadline = Executors.newSingleThreadScheduledExecutor();
        try {
            try (BluetoothSocket socket = pairedSocket(address)) {
                activeSocket = socket;
                deadline.schedule(() -> closeSocket(socket), TIMEOUT_SECONDS, TimeUnit.SECONDS);
                socket.connect();
                exchange(socket,"ATE0");
                exchange(socket,"ATH0");
                call.resolve(measurements(socket));
            }
        } catch (IOException | SecurityException error) {
            call.reject("The adapter did not complete the read.", "OBD_UNAVAILABLE");
        } finally {
            activeSocket = null;
            deadline.shutdownNow();
            reading.set(false);
        }
    }

    private static String exchange(BluetoothSocket socket,String command) throws IOException {
        var stream = socket.getInputStream();
        var output = socket.getOutputStream();
        output.write((command+"\r").getBytes(StandardCharsets.US_ASCII));
        output.flush();
        var bytes = new ByteArrayOutputStream();
        for (int count = 0; count < MAX_RESPONSE; count++) {
            int value = stream.read();
            if (value == '>') return bytes.toString(StandardCharsets.US_ASCII.name());
            if (value == -1) break;
            bytes.write(value);
        }
        throw new IOException("Incomplete adapter response.");
    }

    private BluetoothAdapter adapter() {
        BluetoothManager manager = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        return manager == null ? null : manager.getAdapter();
    }

    private static void closeSocket(BluetoothSocket socket) {
        if (socket != null) {
            try { socket.close(); } catch (IOException ignored) { /* Already closed. */ }
        }
    }

    private synchronized void closeSession() {
        sessionRevision.incrementAndGet();
        closeSocket(activeSocket);
        closeSocket(sessionSocket);
        sessionSocket = null;
    }

    @Override protected void handleOnStop() { closeSession(); }

    @Override protected void handleOnDestroy() { closeSession(); }
}
