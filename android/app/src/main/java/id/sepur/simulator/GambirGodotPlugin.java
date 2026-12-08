package id.sepur.simulator;

import android.content.ActivityNotFoundException;
import android.content.Intent;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "GambirGodot")
public class GambirGodotPlugin extends Plugin {
    public static final String SNAPSHOT = "id.sepur.simulator.GAMBIR_SNAPSHOT";

    @PluginMethod
    public void open(PluginCall call) {
        String snapshot = call.getString("snapshot");
        if (snapshot == null || snapshot.length() > 60000) {
            call.reject("Snapshot Gambir tidak valid.");
            return;
        }

        Intent intent = new Intent();
        intent.setClassName(getContext().getPackageName(), "id.sepur.simulator.GambirGodotActivity");
        intent.putExtra(SNAPSHOT, snapshot);
        try {
            getActivity().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException exception) {
            call.reject("Tampilan Godot tidak tersedia pada APK ini.", exception);
        }
    }
}
