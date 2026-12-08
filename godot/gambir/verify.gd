extends SceneTree

func _initialize() -> void:
	call_deferred("verify")


func verify() -> void:
	var pilot: Node3D = load("res://gambir.tscn").instantiate()
	root.add_child(pilot)
	for name in [
		"CC201", "CC203", "CC206", "BB304", "K1_EXEC", "K1_GEN1", "K1_GEN2", "K1_LUXURY",
		"K3_NEWGEN", "K3_PREM", "K3_STD", "M1_DINING", "MP_DINING_POWER", "P_POWER",
	]:
		var asset: PackedScene = pilot.model(name)
		if not asset:
			printerr("Godot rolling stock import missing: ", name)
			quit(1)
			return
		var armed := asset.instantiate()
		var expected := 6 if name.begins_with("CC") else 4
		var wheels := armed.find_children("WheelSet_*", "Node3D", true, false).size()
		armed.free()
		if wheels != expected:
			printerr("Invalid wheel nodes for ", name, ": ", wheels)
			quit(1)
			return
	if not pilot.find_child("GambirArchitecture", true, false) or not pilot.find_child("GambirMonas", true, false):
		printerr("Gambir architecture missing")
		quit(1)
		return
	var snapshot_train := pilot.find_child("SnapshotTrain", false, false) as Node3D
	if snapshot_train == null or not snapshot_train.position.is_equal_approx(Vector3(-3.4, 8.4, 16.0)):
		printerr("Snapshot train was not placed on Gambir track 2")
		quit(1)
		return
	pilot.start_demo()
	var old_z: float = pilot.demo.position.z
	pilot._process(0.1)
	if pilot.demo.position.z <= old_z or pilot.demo_wheels.is_empty():
		printerr("Demo did not animate")
		quit(1)
		return
	print("Gambir shell, 14 rolling stock scenes and the demo passed")
	quit()
