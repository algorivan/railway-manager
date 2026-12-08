package id.sepur.simulator;

import org.godotengine.godot.GodotActivity;

import java.util.ArrayList;
import java.util.List;

public class GambirGodotActivity extends GodotActivity {
    @Override
    public List<String> getCommandLine() {
        List<String> arguments = new ArrayList<>(super.getCommandLine());
        arguments.add("--main-pack");
        arguments.add("res://gambir.pck");
        String snapshot = getIntent().getStringExtra(GambirGodotPlugin.SNAPSHOT);
        if (snapshot != null) {
            arguments.add("--");
            arguments.add(snapshot);
        }
        return arguments;
    }
}
