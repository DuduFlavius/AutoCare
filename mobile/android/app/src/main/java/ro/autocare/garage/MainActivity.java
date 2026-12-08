package ro.autocare.garage;
import android.os.Bundle;
import android.content.Intent;
import com.getcapacitor.BridgeActivity;
import androidx.activity.result.contract.ActivityResultContracts;
import com.google.android.play.core.appupdate.AppUpdateInfo;
import com.google.android.play.core.appupdate.AppUpdateManager;
import com.google.android.play.core.appupdate.AppUpdateOptions;
public class MainActivity extends BridgeActivity {
 private final androidx.activity.result.ActivityResultLauncher<androidx.activity.result.IntentSenderRequest> playUpdate =
     registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), result -> {});
 boolean startPlayUpdate(AppUpdateManager manager, AppUpdateInfo info, AppUpdateOptions options) {
  return BuildConfig.PLAY_DISTRIBUTION && manager.startUpdateFlowForResult(info, playUpdate, options);
 }
 @Override public void onCreate(Bundle savedInstanceState){
  if (BuildConfig.PLAY_DISTRIBUTION) {
   registerPlugin(AutoCareBillingPlugin.class);
   registerPlugin(AutoCarePlayUpdatePlugin.class);
  }
  if(BuildConfig.APPLICATION_ID.equals("ro.autocare.garage.signature263.qa")) registerPlugin(AutoCareObdPlugin.class);
  super.onCreate(savedInstanceState);
  if(getBridge()!=null&&getBridge().getWebView()!=null){
   getBridge().getWebView().setBackgroundColor(android.graphics.Color.rgb(246,249,251));
   android.webkit.WebSettings settings=getBridge().getWebView().getSettings();
   settings.setSupportZoom(true);
   settings.setBuiltInZoomControls(true);
   settings.setDisplayZoomControls(false);
  }
  openAppLink(getIntent());
 }
 @Override public void onNewIntent(Intent intent){super.onNewIntent(intent);setIntent(intent);openAppLink(intent);}
 private void openAppLink(Intent intent){
  if(intent==null||!Intent.ACTION_VIEW.equals(intent.getAction()))return;
  String target=AppLinkTarget.destination(intent.getDataString());
  if(target!=null&&getBridge()!=null&&getBridge().getWebView()!=null)getBridge().getWebView().post(()->getBridge().getWebView().loadUrl(target));
 }
}
