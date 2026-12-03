package ro.autocare.tracking;
import android.Manifest;
import android.app.Activity;
import android.bluetooth.*;
import android.companion.*;
import android.net.Uri;
import android.os.*;
import android.content.pm.PackageManager;
import androidx.activity.result.*;
import androidx.activity.result.contract.ActivityResultContracts;
import android.content.Intent;
import android.location.LocationManager;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import org.json.*;

@CapacitorPlugin(name="AutoCareTracking",permissions={@Permission(alias="location",strings={Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION}),@Permission(alias="notifications",strings={Manifest.permission.POST_NOTIFICATIONS}),@Permission(alias="bluetooth",strings={Manifest.permission.BLUETOOTH_CONNECT})})
public class AutoCareTrackingPlugin extends Plugin {
    private final java.util.concurrent.atomic.AtomicInteger pendingNavigationRequests=new java.util.concurrent.atomic.AtomicInteger();
    @PluginMethod public void navigationRequest(PluginCall call){
        if(pendingNavigationRequests.incrementAndGet()>2){pendingNavigationRequests.decrementAndGet();call.reject("Navigation request already in progress.","NAVIGATION_BUSY");return;}
        new Thread(()->{try{JSONObject data=NativeRoadProvider.request(call.getData());JSObject result=new JSObject();result.put("data",data);call.resolve(result);}catch(Exception error){call.reject("Navigation provider unavailable. Try again.","NAVIGATION_PROVIDER_UNAVAILABLE");}finally{pendingNavigationRequests.decrementAndGet();}},"AutoCare-routing").start();
    }
    private static final int DOCUMENT_LIMIT_BYTES = 2 * 1024 * 1024;
    private byte[] pendingDocument;

    private static byte[] documentBytes(PluginCall call, String mime) throws java.io.IOException {
        String encoded = call.getString("data", "");
        if (encoded.length() > 2800000) throw new java.io.IOException("Document too large.");
        byte[] data = android.util.Base64.decode(encoded, android.util.Base64.DEFAULT);
        if (data.length == 0 || data.length > DOCUMENT_LIMIT_BYTES) throw new java.io.IOException("Invalid document size.");
        boolean valid = switch (mime) {
            case "application/pdf" -> data.length >= 5 && new String(data, 0, 5, java.nio.charset.StandardCharsets.US_ASCII).equals("%PDF-");
            case "image/png" -> data.length >= 8 && java.util.Arrays.equals(java.util.Arrays.copyOf(data, 8), new byte[]{(byte)137,80,78,71,13,10,26,10});
            case "image/jpeg" -> data.length >= 3 && (data[0]&255)==255 && (data[1]&255)==216 && (data[2]&255)==255;
            case "text/csv" -> java.nio.charset.StandardCharsets.UTF_8.newDecoder().decode(java.nio.ByteBuffer.wrap(data)).toString().indexOf(0) < 0;
            default -> false;
        };
        if (!valid) throw new java.io.IOException("Invalid document.");
        return data;
    }

    private static String documentName(PluginCall call) {
        String name = call.getString("name", "AutoCare document").replaceAll("[^\\p{L}\\p{N}._ -]", "_").trim();
        if (name.isEmpty() || name.equals(".") || name.equals("..")) return "AutoCare document";
        return name.length() > 200 ? name.substring(0, 200) : name;
    }

    @PluginMethod public synchronized void saveDocument(PluginCall call) {
        if (pendingDocument != null) { call.reject("Finish the current save first.", "DOCUMENT_SAVE_BUSY"); return; }
        try {
            String mime = call.getString("mime", "");
            pendingDocument = documentBytes(call, mime);
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mime).putExtra(Intent.EXTRA_TITLE, documentName(call));
            startActivityForResult(call, intent, "documentSaved");
        } catch (Exception error) {
            pendingDocument = null;
            call.reject("Unable to save document.", "DOCUMENT_SAVE_FAILED");
        }
    }

    @PluginMethod public void shareDocument(PluginCall call) {
        new Thread(() -> {
            try {
                String mime = call.getString("mime", "");
                if (!mime.equals("application/pdf")) throw new java.io.IOException("Only PDF documents can be shared.");
                byte[] bytes = documentBytes(call, mime);
                java.io.File root = new java.io.File(getContext().getCacheDir(), "autocare-shared-documents");
                if (!root.isDirectory() && !root.mkdirs()) throw new java.io.IOException("Cache unavailable.");
                java.io.File[] older = root.listFiles();
                if (older != null) for (java.io.File folder : older) {
                    if (System.currentTimeMillis() - folder.lastModified() < 86400000L || !folder.isDirectory()) continue;
                    java.io.File[] files = folder.listFiles();
                    if (files != null) for (java.io.File file : files) file.delete();
                    folder.delete();
                }
                java.io.File directory = new java.io.File(root, java.util.UUID.randomUUID().toString());
                if (!directory.mkdir()) throw new java.io.IOException("Cache unavailable.");
                java.io.File file = new java.io.File(directory, documentName(call));
                try (java.io.FileOutputStream stream = new java.io.FileOutputStream(file)) { stream.write(bytes); }
                Uri uri = androidx.core.content.FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
                Intent send = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri);
                send.setClipData(android.content.ClipData.newRawUri("AutoCare", uri));
                send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                getActivity().runOnUiThread(() -> {
                    try { getActivity().startActivity(Intent.createChooser(send, null)); call.resolve(); }
                    catch (Exception error) { call.reject("Unable to share document.", "DOCUMENT_SHARE_FAILED"); }
                });
            } catch (Exception error) { call.reject("Unable to share document.", "DOCUMENT_SHARE_FAILED"); }
        }, "AutoCare-document-share").start();
    }
    @ActivityCallback private synchronized void documentSaved(PluginCall call,ActivityResult result){
        byte[] data=pendingDocument;pendingDocument=null;
        if(call==null)return;
        if(result.getResultCode()!=Activity.RESULT_OK){call.reject("Save cancelled.","DOCUMENT_SAVE_CANCELLED");return;}
        if(data==null||result.getData()==null||result.getData().getData()==null){call.reject("Select the document again.","DOCUMENT_SAVE_FAILED");return;}
        Uri destination=result.getData().getData();
        new Thread(() -> {
            try (java.io.OutputStream output = getContext().getContentResolver().openOutputStream(destination, "w")) {
                if (output == null) throw new java.io.IOException("No output stream");
                output.write(data);
            } catch (Exception error) {
                call.reject("Unable to save document.", "DOCUMENT_SAVE_FAILED");
                return;
            }
            JSObject value = new JSObject();
            value.put("saved", true);
            call.resolve(value);
        }, "AutoCare-document-save").start();
    }
    @PluginMethod public void appVersion(PluginCall call){
        try{android.content.pm.PackageInfo info=getContext().getPackageManager().getPackageInfo(getContext().getPackageName(),0);JSObject value=new JSObject();value.put("version",info.versionName);value.put("versionCode",AndroidUpdate.versionCode(info));value.put("directUpdate",declaresDirectUpdate());value.put("sdkInt",Build.VERSION.SDK_INT);call.resolve(value);}catch(Exception e){call.reject("Unable to read app version",e);}
    }
    private boolean declaresDirectUpdate() throws PackageManager.NameNotFoundException {
        String[] permissions = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(),
            PackageManager.GET_PERMISSIONS).requestedPermissions;
        return permissions != null && java.util.Arrays.asList(permissions).contains(Manifest.permission.REQUEST_INSTALL_PACKAGES);
    }
    private final java.util.concurrent.atomic.AtomicBoolean updating = new java.util.concurrent.atomic.AtomicBoolean();

    @PluginMethod public void installAndroidUpdate(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                if (!declaresDirectUpdate()) { call.reject("Use the distribution store for updates.", "UPDATE_STORE"); return; }
            } catch (PackageManager.NameNotFoundException e) { call.reject("Unable to find AutoCare.", "UPDATE_FAILED"); return; }
            if (updateBlocked()) { call.reject("Save the active trip first.", "UPDATE_TRIP_ACTIVE"); return; }
            if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
                try {
                    Intent settings = new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getContext().getPackageName()));
                    startActivityForResult(call, settings, "updatePermission");
                } catch (Exception e) { call.reject("Installer permission is unavailable.", "UPDATE_PERMISSION"); }
                return;
            }
            downloadUpdate(call);
        });
    }

    @ActivityCallback private void updatePermission(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (Build.VERSION.SDK_INT >= 26 && !getContext().getPackageManager().canRequestPackageInstalls()) {
            call.reject("Android has not allowed AutoCare to install updates.", "UPDATE_PERMISSION"); return;
        }
        downloadUpdate(call);
    }

    private boolean updateBlocked() {
        return TrackingStore.read(getContext()).optBoolean("active") || NavigationService.running != null;
    }

    private void downloadUpdate(PluginCall call) {
        if (updateBlocked()) { call.reject("Save the active trip first.", "UPDATE_TRIP_ACTIVE"); return; }
        String version = call.getString("version", "");
        Integer code = call.getInt("versionCode");
        java.net.URI uri;
        try {
            if (code == null || code < 1) throw new IllegalArgumentException();
            uri = AndroidUpdate.source(call.getString("url", ""), version);
        } catch (IllegalArgumentException e) {
            call.reject("Invalid Android release.", "UPDATE_INVALID"); return;
        }
        if (!updating.compareAndSet(false, true)) {
            call.reject("An update is already downloading.", "UPDATE_BUSY"); return;
        }
        new Thread(() -> {
            try {
                java.io.File apk = AndroidUpdate.download(getContext(), uri, version, code, call.getString("sha256", ""),
                    (phase, bytes, total) -> {
                        JSObject progress = new JSObject();
                        progress.put("phase", phase);
                        progress.put("bytes", bytes);
                        progress.put("total", total);
                        getActivity().runOnUiThread(() -> notifyListeners("androidUpdateProgress", progress));
                    });
                getActivity().runOnUiThread(() -> {
                    try {
                        if (updateBlocked()) { call.reject("Save the active trip first.", "UPDATE_TRIP_ACTIVE"); return; }
                        JSObject progress = new JSObject();
                        progress.put("phase", "preparing");
                        notifyListeners("androidUpdateProgress", progress);
                        getActivity().startActivity(AndroidUpdate.installer(getContext(), apk));
                        call.resolve();
                    } catch (Exception e) {
                        call.reject("Unable to open the Android installer.", "UPDATE_FAILED");
                    } finally { updating.set(false); }
                });
            } catch (Exception e) {
                updating.set(false);
                call.reject("Unable to download and verify the update.",
                    e instanceof AndroidUpdate.UpdateFailure failure ? failure.code : "UPDATE_FAILED");
            }
        }, "AutoCare-update").start();
    }

    @PluginMethod public void recognizeDestination(PluginCall call) {
        Intent intent = new Intent(android.speech.RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
            .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE_MODEL, android.speech.RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            .putExtra(android.speech.RecognizerIntent.EXTRA_LANGUAGE, call.getBoolean("english", false) ? "en-GB" : "ro-RO")
            .putExtra(android.speech.RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        getActivity().runOnUiThread(() -> {
            try { startActivityForResult(call, intent, "destinationRecognized"); }
            catch (Exception e) { call.reject("Speech recognition unavailable.", "SPEECH_UNAVAILABLE"); }
        });
    }

    @ActivityCallback private void destinationRecognized(PluginCall call, ActivityResult result) {
        if (call == null) return;
        java.util.ArrayList<String> words = result.getResultCode() == Activity.RESULT_OK && result.getData() != null
            ? result.getData().getStringArrayListExtra(android.speech.RecognizerIntent.EXTRA_RESULTS) : null;
        JSObject value = new JSObject();
        value.put("text", words == null || words.isEmpty() ? "" : words.get(0));
        call.resolve(value);
    }
    private PluginCall pairing;
    private ActivityResultLauncher<IntentSenderRequest> chooser;
    private boolean owned(PluginCall call,JSONObject state){return call.getString("ownerId","").equals(state.optString("ownerId"));}
    @PluginMethod public void snapshot(PluginCall call){JSONObject state=TrackingStore.forOwner(getContext(),call.getString("ownerId",""));if(!state.has("id")||!owned(call,state)){call.resolve(new JSObject());return;}try{if(state.optBoolean("active")&&!TrackingService.running){if(Build.VERSION.SDK_INT>=26)getContext().startForegroundService(new Intent(getContext(),TrackingService.class));else getContext().startService(new Intent(getContext(),TrackingService.class));}call.resolve(new JSObject(state.toString()));}catch(Exception e){call.reject("Invalid saved GPS state",e);}}
    private boolean locationDisclosure(PluginCall call,boolean automation) {
        if(getContext().getSharedPreferences("autocare-location-consent",0).getBoolean("disclosed-v1",false))return true;
        getActivity().runOnUiThread(() -> {
            boolean en=getContext().getResources().getConfiguration().getLocales().get(0).getLanguage().equals("en");
            android.app.AlertDialog disclosure = new android.app.AlertDialog.Builder(getActivity(), android.R.style.Theme_Material_Dialog_Alert)
              .setTitle(en?"Location in the background":"Localizarea în fundal")
              .setMessage(en?"AutoCare collects location data to record your route, calculate driving distance and run AutoDrive, even when the app is closed or not in use. Tracking starts only when you press Start GPS or enable AutoDrive for your car. Route coordinates stay on this device; distance and trip times sync to your account when the app is reopened. You can stop GPS from the app or its notification and disable AutoDrive. Location is not used for advertising.":"AutoCare colectează date de locație pentru înregistrarea traseului, calcularea distanței și AutoDrive, inclusiv când aplicația este închisă sau nu este utilizată. Urmărirea pornește doar când apeși Pornește GPS sau activezi AutoDrive pentru mașina ta. Coordonatele traseului rămân pe dispozitiv; distanța și orele călătoriei se sincronizează în cont când redeschizi aplicația. Poți opri GPS-ul din aplicație sau notificare și poți dezactiva AutoDrive. Locația nu este folosită pentru publicitate.")
              .setPositiveButton(en?"Continue":"Continuă",(dialog,which)->{
                getContext().getSharedPreferences("autocare-location-consent",0).edit().putBoolean("disclosed-v1",true).apply();
                if(automation)configureAutomation(call);else start(call);
              })
              .setNegativeButton(en?"Not now":"Nu acum",(dialog,which)->call.reject(en?"Location setup cancelled.":"Configurarea locației a fost anulată.","LOCATION_CONSENT_CANCELLED"))
              .setOnCancelListener(dialog->call.reject("Location setup cancelled.","LOCATION_CONSENT_CANCELLED"))
              .create();
            disclosure.setOnShowListener(ignored -> {
                if(disclosure.getWindow()!=null)disclosure.getWindow().setBackgroundDrawable(new android.graphics.drawable.ColorDrawable(android.graphics.Color.rgb(17,19,43)));
                android.widget.TextView message=disclosure.findViewById(android.R.id.message);
                if(message!=null){message.setTextColor(android.graphics.Color.rgb(236,239,255));message.setTextSize(16);}
                for(int which:new int[]{android.content.DialogInterface.BUTTON_POSITIVE,android.content.DialogInterface.BUTTON_NEGATIVE}){
                    android.widget.Button button=disclosure.getButton(which);
                    button.setTextColor(android.graphics.Color.rgb(211,196,255));button.setTextSize(16);button.setAllCaps(false);button.setMinHeight((int)(48*getContext().getResources().getDisplayMetrics().density));
                }
            });
            disclosure.show();
        });
        return false;
    }
    @PluginMethod public void start(PluginCall call){
        if(!locationDisclosure(call,false))return;
        if(getPermissionState("location")!=PermissionState.GRANTED){requestPermissionForAlias("location",call,"permissionResult");return;}
        permissionResult(call);
    }
    @PermissionCallback private void permissionResult(PluginCall call){
        if(getContext().checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED){call.reject("Permite locația precisă pentru a porni GPS-ul. Activează Folosește locația precisă în setările AutoCare.","PRECISE_LOCATION_REQUIRED");return;}
        if(android.os.Build.VERSION.SDK_INT>=33&&getPermissionState("notifications")!=PermissionState.GRANTED){requestPermissionForAlias("notifications",call,"notificationResult");return;}
        beginTracking(call);
    }
    @PermissionCallback private void notificationResult(PluginCall call){if(getPermissionState("notifications")!=PermissionState.GRANTED){call.reject("Permite notificările pentru controlul GPS din fundal.");return;}beginTracking(call);}
    private void beginTracking(PluginCall call){
        try{
            LocationManager manager=(LocationManager)getContext().getSystemService(android.content.Context.LOCATION_SERVICE);
            if(!manager.isProviderEnabled(LocationManager.GPS_PROVIDER)){call.reject("Activează GPS-ul telefonului.");return;}
            JSONObject current=TrackingStore.read(getContext());

            if(current.optBoolean("active")&&!owned(call,current)){call.reject("O altă urmărire este deja activă pe acest dispozitiv.");return;}
            JSONObject existing=TrackingStore.forOwner(getContext(),call.getString("ownerId",""));
            if(existing.optBoolean("automatic")&&!existing.optBoolean("active")){
                if(existing.optDouble("distance")>0){call.reject("Traseul automat așteaptă sincronizarea. Deschide AutoDrive.");return;}
                TrackingStore.clearOwner(getContext(),call.getString("ownerId",""));existing=new JSONObject();
            }
            if(existing.has("id")){
                if(!owned(call,existing)||!existing.optString("id").equals(call.getString("id"))){call.reject("Salvează sau șterge traseul existent înainte de altă urmărire.");return;}
                existing.put("active",true);existing.remove("endedAt");TrackingStore.write(getContext(),existing);
            }else{
                String owner=call.getString("ownerId"),vehicle=call.getString("vehicleId"),id=call.getString("id");Integer baseline=call.getInt("baseline");
                if(owner==null||owner.isEmpty()||vehicle==null||id==null||baseline==null||baseline<0){call.reject("Invalid trip");return;}
                TrackingStore.write(getContext(),new JSONObject().put("id",id).put("ownerId",owner).put("vehicleId",vehicle).put("baseline",baseline).put("startedAt",System.currentTimeMillis()).put("updatedAt",System.currentTimeMillis()).put("distance",0).put("active",true).put("points",new JSONArray()));
            }
            TrackingService.running=true;
            if(android.os.Build.VERSION.SDK_INT>=26)getContext().startForegroundService(new Intent(getContext(),TrackingService.class));else getContext().startService(new Intent(getContext(),TrackingService.class));snapshot(call);
        }catch(Exception e){TrackingService.running=false;try{TrackingStore.stop(getContext());}catch(Exception ignored){}call.reject("Nu s-a putut porni urmărirea GPS.",e);}
    }
    @PluginMethod public void pause(PluginCall call){JSONObject state=TrackingStore.read(getContext());if(!owned(call,state)){call.reject("Trip owner mismatch");return;}try{call.resolve(new JSObject(TrackingStore.setPaused(getContext(),true).toString()));}catch(Exception e){call.reject("Unable to pause GPS",e);}}
    @PluginMethod public void resume(PluginCall call){JSONObject state=TrackingStore.read(getContext());if(!owned(call,state)){call.reject("Trip owner mismatch");return;}try{call.resolve(new JSObject(TrackingStore.setPaused(getContext(),false).toString()));}catch(Exception e){call.reject("Unable to resume GPS",e);}}
    @PluginMethod public void stop(PluginCall call){JSONObject state=TrackingStore.read(getContext());if(owned(call,state))AutoDrive.suppress(getContext());if(state.has("id")&&!owned(call,state)){snapshot(call);return;}try{TrackingStore.stop(getContext());getContext().stopService(new Intent(getContext(),TrackingService.class));snapshot(call);}catch(Exception e){call.reject("Unable to stop GPS",e);}}
    @PluginMethod public void clear(PluginCall call){JSONObject state=TrackingStore.forOwner(getContext(),call.getString("ownerId",""));if(state.optBoolean("active")){call.reject("Stop GPS before clearing");return;}try{TrackingStore.clearOwner(getContext(),call.getString("ownerId",""));call.resolve();}catch(Exception e){call.reject("Unable to clear GPS trip",e);}}

    @PluginMethod public void navigationStart(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            requestPermissionForAlias("location", call, "navigationLocation");
            return;
        }
        navigationLocation(call);
    }

    @PermissionCallback private void navigationLocation(PluginCall call) {
        if (getContext().checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            call.reject("Permite locația precisă pentru navigarea în fundal.");
            return;
        }
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            requestPermissionForAlias("notifications", call, "navigationNotifications");
            return;
        }
        navigationNotifications(call);
    }

    @PermissionCallback private void navigationNotifications(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            call.reject("Permite notificările pentru a vedea indicațiile în fundal.");
            return;
        }
        NavigationService.Session previous = NavigationService.session;
        try {
            String owner = call.getString("ownerId", "");
            String destination = call.getString("destination", "");
            JSArray input = call.getArray("steps");
            if (owner.isEmpty() || destination.isEmpty() || destination.length() > 200 || input == null || input.length() == 0 || input.length() > 2500) {
                call.reject("Traseu invalid pentru navigarea în fundal.");
                return;
            }
            if (previous != null && !owner.equals(previous.owner)) {
                call.reject("Există o navigare activă pe alt cont.");
                return;
            }
            LocationManager manager = getContext().getSystemService(LocationManager.class);
            if (!manager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                call.reject("Activează GPS-ul telefonului.");
                return;
            }
            NavigationProgress.Step[] steps = new NavigationProgress.Step[input.length()];
            int vertices = 0;
            for (int i = 0; i < input.length(); i++) {
                JSONObject step = input.getJSONObject(i);
                JSONArray coordinates = step.getJSONArray("coordinates");
                vertices += coordinates.length();
                if (coordinates.length() == 0 || vertices > 30000) throw new JSONException("Invalid route size");
                double[][] points = new double[coordinates.length()][2];
                for (int j = 0; j < coordinates.length(); j++) {
                    JSONArray coordinate = coordinates.getJSONArray(j);
                    double lon = coordinate.getDouble(0), lat = coordinate.getDouble(1);
                    if (!Double.isFinite(lon) || !Double.isFinite(lat) || Math.abs(lon) > 180 || Math.abs(lat) > 90) throw new JSONException("Invalid coordinates");
                    points[j] = new double[]{lon, lat};
                }
                double meters = step.getDouble("meters");
                String instruction = step.getString("instruction");
                if (!Double.isFinite(meters) || meters < 0 || instruction.length() > 200) throw new JSONException("Invalid step");
                steps[i] = new NavigationProgress.Step(points, meters, instruction);
            }
            NavigationService.Session active = new NavigationService.Session(owner, destination, steps, Boolean.TRUE.equals(call.getBoolean("english")));
            active.mode = NavigationAnnouncements.Mode.from(call.getString("mode"), Boolean.TRUE.equals(call.getBoolean("muted", true)));
            if (previous != null) active.lastPosition = previous.lastPosition;
            NavigationService.session = active;
            Intent service = new Intent(getContext(), NavigationService.class);
            if (Build.VERSION.SDK_INT >= 26) getContext().startForegroundService(service);
            else getContext().startService(service);
            call.resolve();
        } catch (Exception failure) {
            NavigationService.session = previous;
            call.reject("Nu s-a putut porni navigarea în fundal.", failure);
        }
    }

    @PluginMethod public void navigationSnapshot(PluginCall call) {
        NavigationService.Session active = NavigationService.session;
        boolean owned = active != null && active.owner.equals(call.getString("ownerId", ""));
        JSObject result = new JSObject();
        result.put("active", owned);
        if (owned && active.lastPosition != null) {
            android.location.Location fix = active.lastPosition;
            JSObject position = new JSObject();
            position.put("latitude", fix.getLatitude());
            position.put("longitude", fix.getLongitude());
            position.put("accuracy", fix.hasAccuracy() ? fix.getAccuracy() : 1000);
            position.put("timestamp", fix.getTime());
            if (fix.hasBearing()) position.put("heading", fix.getBearing());
            if (fix.hasSpeed()) position.put("speed", fix.getSpeed());
            result.put("position", position);
        }
        call.resolve(result);
    }

    @PluginMethod public void navigationAudio(PluginCall call) {
        new android.os.Handler(android.os.Looper.getMainLooper()).post(() -> {
            NavigationService.Session active = NavigationService.session;
            NavigationService service = NavigationService.running;
            if (active == null || service == null || !active.owner.equals(call.getString("ownerId", ""))) {
                call.reject("Pornește navigația pentru a testa vocea.");
                return;
            }
            NavigationAnnouncements.Mode mode = NavigationAnnouncements.Mode.from(
                call.getString("mode"), Boolean.TRUE.equals(call.getBoolean("muted", true)));
            if (!service.setAudio(active, mode, Boolean.TRUE.equals(call.getBoolean("test")), call.getString("event"))) {
                call.reject("Vocea nu este disponibilă. Verifică limba și motorul vocal în setările Android.");
                return;
            }
            call.resolve();
        });
    }

    @PluginMethod public void navigationStop(PluginCall call) {
        NavigationService.stop(getContext(), call.getString("ownerId", ""));
        call.resolve();
    }

    @PluginMethod public void automationStatus(PluginCall call){
        try{String owner=call.getString("ownerId","");JSONArray list=new JSONArray();JSONObject all=AutoDrive.bindings(getContext());for(java.util.Iterator<String> it=all.keys();it.hasNext();){JSONObject row=all.getJSONObject(it.next());if(owner.equals(row.optString("ownerId")))list.put(row);}
            JSObject result=new JSObject();result.put("apiVersion",6);result.put("platform","android");result.put("supported",Build.VERSION.SDK_INT>=26);result.put("bindings",list);result.put("pendingCount",AutoDrive.pending(getContext(),owner).length());result.put("backgroundLocation",Build.VERSION.SDK_INT<29||getContext().checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION)==PackageManager.PERMISSION_GRANTED);result.put("error",AutoDrive.prefs(getContext()).getString("error",""));call.resolve(result);
        }catch(Exception e){call.reject("Unable to read automation status",e);}
    }
    @PluginMethod public void vehicleConnection(PluginCall call) {
        try {
            String owner = call.getString("ownerId", "");
            String vehicle = call.getString("vehicleId", "");
            JSONObject all = AutoDrive.bindings(getContext());
            for (java.util.Iterator<String> keys = all.keys(); keys.hasNext();) {
                String address = keys.next();
                JSONObject binding = all.optJSONObject(address);
                if (binding == null || !binding.optBoolean("enabled")
                        || !owner.equals(binding.optString("ownerId"))
                        || !vehicle.equals(binding.optString("vehicleId"))) continue;
                if (Build.VERSION.SDK_INT >= 31 && getPermissionState("bluetooth") != PermissionState.GRANTED) {
                    resolveConnection(call, "permission", null);
                    return;
                }
                BluetoothManager manager = getContext().getSystemService(BluetoothManager.class);
                BluetoothAdapter adapter = manager == null ? null : manager.getAdapter();
                if (adapter == null || !adapter.isEnabled()) {
                    resolveConnection(call, "off", null);
                    return;
                }
                for (BluetoothDevice device : adapter.getBondedDevices()) {
                    if (!address.equalsIgnoreCase(device.getAddress()) || !CarBluetoothVerifier.isPairedCarAudio(device)) continue;
                    String name = device.getName();
                    CarBluetoothVerifier.verify(getContext(), address, connected ->
                        resolveConnection(call, connected ? "connected" : "not-detected", name));
                    return;
                }
                resolveConnection(call, "unpaired", null);
                return;
            }
            resolveConnection(call, "unpaired", null);
        } catch (Exception error) {
            call.reject("Nu s-a putut verifica starea Bluetooth.", error);
        }
    }
    private void resolveConnection(PluginCall call, String state, String name) {
        JSObject value = new JSObject();
        value.put("state", state);
        if (name != null) value.put("name", name);
        call.resolve(value);
    }
    @PluginMethod public void openBluetoothSettings(PluginCall call) {
        try {
            getActivity().startActivity(new Intent(android.provider.Settings.ACTION_BLUETOOTH_SETTINGS));
            call.resolve();
        } catch (Exception error) {
            call.reject("Deschide manual setările Bluetooth ale telefonului.", error);
        }
    }
    @PluginMethod public void pairedDevices(PluginCall call){if(Build.VERSION.SDK_INT>=31&&getPermissionState("bluetooth")!=PermissionState.GRANTED){requestPermissionForAlias("bluetooth",call,"pairedPermission");return;}listDevices(call);}
    @PermissionCallback private void pairedPermission(PluginCall call){if(getPermissionState("bluetooth")!=PermissionState.GRANTED){call.reject("Permite accesul la dispozitivele Bluetooth.");return;}listDevices(call);}
    private void listDevices(PluginCall call){try{BluetoothManager manager=getContext().getSystemService(BluetoothManager.class);BluetoothAdapter adapter=manager.getAdapter();JSONArray list=new JSONArray();if(adapter!=null&&adapter.isEnabled())for(BluetoothDevice device:adapter.getBondedDevices())if(CarBluetoothVerifier.isPairedCarAudio(device))list.put(new JSONObject().put("name",device.getName()==null?"Bluetooth":device.getName()).put("address",device.getAddress()));JSObject out=new JSObject();out.put("devices",list);call.resolve(out);}catch(Exception e){call.reject("Unable to list paired devices",e);}}
    @PluginMethod public void openLocationSettings(PluginCall call){Intent intent=new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getContext().getPackageName()));getActivity().startActivity(intent);call.resolve();}
    @PluginMethod public void configureAutomation(PluginCall call){
        if(!locationDisclosure(call,true))return;
        if(Build.VERSION.SDK_INT<26){call.reject("Pornirea automată necesită Android 8 sau mai nou.");return;}
        if(getPermissionState("location")!=PermissionState.GRANTED){requestPermissionForAlias("location",call,"autoLocation");return;}
        if(Build.VERSION.SDK_INT>=33&&getPermissionState("notifications")!=PermissionState.GRANTED){requestPermissionForAlias("notifications",call,"autoNotifications");return;}
        if(Build.VERSION.SDK_INT>=31&&getPermissionState("bluetooth")!=PermissionState.GRANTED){requestPermissionForAlias("bluetooth",call,"autoBluetooth");return;}
        if(Build.VERSION.SDK_INT>=29&&getContext().checkSelfPermission(Manifest.permission.ACCESS_BACKGROUND_LOCATION)!=PackageManager.PERMISSION_GRANTED){call.reject("Permite localizarea Tot timpul din setările aplicației, apoi reîncearcă.","BACKGROUND_PERMISSION_REQUIRED");return;}
        if(pairing!=null){call.reject("Asocierea Bluetooth este deja în curs.");return;}
        try{String address=call.getString("address","");BluetoothManager bluetooth=getContext().getSystemService(BluetoothManager.class);boolean bonded=false;for(BluetoothDevice device:bluetooth.getAdapter().getBondedDevices())if(address.equalsIgnoreCase(device.getAddress())&&CarBluetoothVerifier.isPairedCarAudio(device))bonded=true;
            if(!bonded||call.getString("ownerId","").isEmpty()||call.getString("vehicleId","").isEmpty()||call.getInt("baseline",-1)<0){call.reject("Selectează mașina și un sistem audio auto compatibil, asociat în Android.");return;}
            CompanionDeviceManager manager=getContext().getSystemService(CompanionDeviceManager.class);
            if(manager.getAssociations().contains(address)){saveAssociation(call);return;}
            pairing=call;
            if(chooser==null)chooser=getActivity().getActivityResultRegistry().register("autocare-car-association",new ActivityResultContracts.StartIntentSenderForResult(),result->{PluginCall pending=pairing;pairing=null;if(pending==null)return;if(result.getResultCode()==Activity.RESULT_OK)saveAssociation(pending);else pending.reject("Asocierea Bluetooth a fost anulată.");});
            AssociationRequest request=new AssociationRequest.Builder().addDeviceFilter(new BluetoothDeviceFilter.Builder().setAddress(address).build()).setSingleDevice(true).build();
            manager.associate(request,new CompanionDeviceManager.Callback(){@Override public void onDeviceFound(android.content.IntentSender sender){getActivity().runOnUiThread(()->chooser.launch(new IntentSenderRequest.Builder(sender).build()));}@Override public void onFailure(CharSequence reason){pairing=null;call.reject("Asocierea Bluetooth nu a reușit.");}},new Handler(Looper.getMainLooper()));
        }catch(Exception e){pairing=null;call.reject("Asocierea Bluetooth nu a reușit.",e);}
    }
    @PermissionCallback private void autoLocation(PluginCall call){if(getPermissionState("location")!=PermissionState.GRANTED){call.reject("Permite localizarea precisă.");return;}configureAutomation(call);}
    @PermissionCallback private void autoNotifications(PluginCall call){if(getPermissionState("notifications")!=PermissionState.GRANTED){call.reject("Permite notificările GPS.");return;}configureAutomation(call);}
    @PermissionCallback private void autoBluetooth(PluginCall call){if(getPermissionState("bluetooth")!=PermissionState.GRANTED){call.reject("Permite accesul Bluetooth.");return;}configureAutomation(call);}
    private void saveAssociation(PluginCall call){try{AutoDrive.configure(getContext(),new JSONObject().put("ownerId",call.getString("ownerId")).put("vehicleId",call.getString("vehicleId")).put("vehicleName",call.getString("vehicleName","")).put("baseline",call.getInt("baseline")).put("address",call.getString("address")).put("enabled",true));AutoDrive.reconcileConnected(getContext(),call.getString("ownerId",""));automationStatus(call);}catch(Exception e){call.reject("Nu s-a putut salva asocierea.",e);}}
    @PluginMethod public void disableAutomation(PluginCall call){try{AutoDrive.disable(getContext(),call.getString("ownerId",""),call.getString("vehicleId"));call.resolve();}catch(Exception e){call.reject("Unable to disable automatic tracking",e);}}
    @PluginMethod public void pendingTrips(PluginCall call){JSObject result=new JSObject();result.put("trips",AutoDrive.pending(getContext(),call.getString("ownerId","")));call.resolve(result);}
    @PluginMethod public void acknowledgeTrips(PluginCall call){try{AutoDrive.acknowledge(getContext(),call.getString("ownerId",""),call.getArray("ids",new JSArray()));call.resolve();}catch(Exception e){call.reject("Unable to confirm GPS sync",e);}}
    @PluginMethod public void updateAutomationVehicle(PluginCall call){try{AutoDrive.updateBaseline(getContext(),call.getString("ownerId",""),call.getString("vehicleId",""),call.getInt("baseline",0));call.resolve();}catch(Exception e){call.reject("Unable to refresh vehicle mileage",e);}}
    @Override protected void handleOnResume(){
        super.handleOnResume();
        if(Build.VERSION.SDK_INT>=31&&getPermissionState("bluetooth")!=PermissionState.GRANTED)return;
        AutoDrive.reconcileConnected(getContext(),AutoDrive.prefs(getContext()).getString("owner",""));
    }
    @Override protected void handleOnDestroy(){if(chooser!=null)chooser.unregister();if(pairing!=null){pairing.reject("Asocierea a fost întreruptă.");pairing=null;}}
}
