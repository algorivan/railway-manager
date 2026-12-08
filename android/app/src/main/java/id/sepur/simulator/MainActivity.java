package id.sepur.simulator;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        if (BuildConfig.SEPUR_GODOT) {
            registerPlugin(GambirGodotPlugin.class);
        }
        super.onCreate(savedInstanceState);
    }
}
