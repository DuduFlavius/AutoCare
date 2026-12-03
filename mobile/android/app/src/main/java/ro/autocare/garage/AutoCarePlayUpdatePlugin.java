package ro.autocare.garage;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateManagerFactory;
import com.google.android.play.core.appupdate.AppUpdateOptions;
import com.google.android.play.core.install.model.AppUpdateType;
import com.google.android.play.core.install.model.UpdateAvailability;

@CapacitorPlugin(name = "AutoCarePlayUpdate")
public class AutoCarePlayUpdatePlugin extends Plugin {
    @PluginMethod public void check(PluginCall call) {
        AppUpdateManager manager = AppUpdateManagerFactory.create(getContext());
        manager.getAppUpdateInfo()
            .addOnSuccessListener(info -> {
                JSObject state = new JSObject();
                state.put("available", info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
                    || info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS);
                state.put("versionCode", info.availableVersionCode());
                call.resolve(state);
            })
            .addOnFailureListener(error -> call.reject("Google Play could not check for an update.", "PLAY_UNAVAILABLE", error));
    }

    @PluginMethod public void start(PluginCall call) {
        AppUpdateManager manager = AppUpdateManagerFactory.create(getContext());
        manager.getAppUpdateInfo().addOnSuccessListener(info -> {
            boolean available = info.updateAvailability() == UpdateAvailability.UPDATE_AVAILABLE
                || info.updateAvailability() == UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS;
            if (!available || !info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE)) {
                call.reject("This update must be opened in Google Play.", "PLAY_UNAVAILABLE");
                return;
            }
            MainActivity activity = (MainActivity) getActivity();
            if (activity.startPlayUpdate(manager, info, AppUpdateOptions.defaultOptions(AppUpdateType.IMMEDIATE))) call.resolve();
            else call.reject("Google Play did not start the update.", "PLAY_UNAVAILABLE");
        }).addOnFailureListener(error -> call.reject("The Play update could not be opened.", "PLAY_UNAVAILABLE", error));
    }
}
