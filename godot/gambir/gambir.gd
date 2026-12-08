extends Node3D

const ELEVATION := 8.4
const HALF_CORRIDOR := 260.0
const GAUGE := 1.067
const DEMO_UNITS := [
	{"model": "CC206", "length": 15.8},
	{"model": "K1_EXEC", "length": 20.0},
	{"model": "K3_NEWGEN", "length": 20.0},
	{"model": "M1_DINING", "length": 20.0},
]
const DEFAULT_LAYOUT := {
	"tracks": {"1": -15.0, "2": -3.4, "3": 2.0, "4": 13.6, "5": 19.0, "6": 30.6, "0": 36.8},
	"platforms": [{"x": -9.2, "width": 7.2}, {"x": 7.8, "width": 7.2}, {"x": 24.8, "width": 7.2}],
	"center": 10.9,
	"width": 63.3,
	"platformLength": 240.0,
}

var camera := Camera3D.new()
var models: Dictionary = {}
var track_x: Dictionary
var target := Vector3.ZERO
var diagram_center := 10.9
var diagram_width := 63.3
var demo: Node3D
var demo_wheels: Array[Node3D] = []
var demo_running := false
var status: Label
var mobile_fps: Label

func _ready() -> void:
	var snapshot := read_snapshot()
	var layout: Dictionary = snapshot.get("layout", DEFAULT_LAYOUT)
	track_x = layout["tracks"]
	diagram_center = float(layout["center"])
	diagram_width = float(layout["width"])
	build_environment(float(snapshot.get("hour", 12.0)))
	build_station(layout)
	for train: Dictionary in snapshot.get("trains", []):
		var track := str(int(train["track"]))
		if track_x.has(track):
			var consist := add_consist(train["units"])
			consist.name = "SnapshotTrain"
			consist.position = Vector3(float(track_x[track]), ELEVATION, float(train["z"]))
			if int(train["direction"]) < 0:
				consist.rotation.y = PI
	add_child(camera)
	camera.current = true
	camera.fov = 42.0
	camera.far = 680.0
	set_camera(0)
	build_controls(str(snapshot.get("clock", "12:00")), snapshot.get("trains", []).size())


func read_snapshot() -> Dictionary:
	var args := OS.get_cmdline_user_args()
	if args.is_empty():
		return {}
	var parsed: Variant = JSON.parse_string(args[0])
	if parsed is Dictionary and parsed.get("version") == 1:
		return parsed
	return {}


func build_environment(hour: float) -> void:
	var dark := hour < 6.0 or hour >= 18.0
	var light := DirectionalLight3D.new()
	light.rotation_degrees = Vector3(-55.0 if not dark else -28.0, -35.0, 0.0)
	light.light_color = Color("#fff1d8") if not dark else Color("#a9c5ff")
	light.light_energy = 1.05 if not dark else 0.4
	light.shadow_enabled = true
	light.directional_shadow_max_distance = 120.0
	add_child(light)
	var world := WorldEnvironment.new()
	world.environment = Environment.new()
	var sky := Sky.new()
	var sky_material := ProceduralSkyMaterial.new()
	sky_material.sky_top_color = Color("#468fce") if not dark else Color("#102242")
	sky_material.sky_horizon_color = Color("#c3e1ed") if not dark else Color("#394d6b")
	sky_material.ground_bottom_color = Color("#5b7161")
	sky_material.ground_horizon_color = sky_material.sky_horizon_color
	sky.sky_material = sky_material
	world.environment.sky = sky
	world.environment.background_mode = Environment.BG_SKY
	world.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	world.environment.ambient_light_color = Color("#c7defe")
	world.environment.ambient_light_energy = 0.55 if not dark else 0.32
	add_child(world)
	box(self, Vector3(590.0, 0.2, 600.0), Vector3(0, -0.1, 0), paint("#748d70"))
	box(self, Vector3(230.0, 0.07, 570.0), Vector3(-153, 0.015, 0), paint("#658f67"))
	box(self, Vector3(13.0, 0.08, 520.0), Vector3(diagram_center + diagram_width / 2.0 + 17, 0.04, 0), paint("#484f56"))


func build_station(layout: Dictionary) -> void:
	var station := model("gambir_station").instantiate() as Node3D
	add_child(station)
	var architecture := station.find_child("GambirArchitecture", true, false) as Node3D
	var monas := station.find_child("GambirMonas", true, false) as Node3D
	architecture.position.x = diagram_center
	# Exported at this width in scripts/blender/build_gambir_station.py.
	architecture.scale.x = diagram_width / 46.4
	monas.position = Vector3(diagram_center - 165.0, 0.0, -24.0)
	var glazing := architecture.find_child("GambirSkylight", true, false) as MeshInstance3D
	if glazing:
		glazing.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	var ballast := paint("#727473")
	var rail_head := paint("#aeb5b8", 0.65, 0.3)
	var rail_foot := paint("#594e46", 0.3)
	var concrete := paint("#c5c5bc")
	var yellow := paint("#ddae3f")
	var green := paint("#287159")
	var sleepers: Array[Vector3] = []
	var fasteners: Array[Vector3] = []
	for track: float in track_x.values():
		box(self, Vector3(3.65, 0.18, HALF_CORRIDOR * 2), Vector3(track, ELEVATION + 0.06, 0), ballast)
		for side: float in [-1.0, 1.0]:
			var x := track + side * GAUGE / 2.0
			box(self, Vector3(0.11, 0.11, HALF_CORRIDOR * 2), Vector3(x, ELEVATION + 0.235, 0.0), rail_foot)
			box(self, Vector3(0.075, 0.042, HALF_CORRIDOR * 2), Vector3(x, ELEVATION + 0.295, 0.0), rail_head)
		box(self, Vector3(0.045, 0.045, 410), Vector3(track, ELEVATION + 5.9, 0), rail_foot)
		for sleeper in range(762):
			var z := -HALF_CORRIDOR + 0.4 + sleeper * 0.68
			sleepers.append(Vector3(track, ELEVATION + 0.138, z))
			for side: float in [-1.0, 1.0]:
				fasteners.append(Vector3(track + side * GAUGE / 2.0, ELEVATION + 0.205, z))
	instance_boxes(Vector3(2.23, 0.145, 0.24), concrete, sleepers)
	instance_boxes(Vector3(0.24, 0.055, 0.25), rail_foot, fasteners)

	var length := float(layout["platformLength"])
	var columns: Array[Vector3] = []
	for platform: Dictionary in layout["platforms"]:
		var x := float(platform["x"])
		var width := float(platform["width"])
		box(self, Vector3(width, 1.04, length), Vector3(x, ELEVATION + 0.52, 0), concrete)
		for side: float in [-1.0, 1.0]:
			var edge := x + side * (width / 2.0 - 0.65)
			box(self, Vector3(0.43, 0.03, length - 2), Vector3(edge, ELEVATION + 1.06, 0), yellow)
		for z in range(-76, 77, 19):
			columns.append(Vector3(x, ELEVATION + 4.1, z))
	instance_boxes(Vector3(0.42, 6.2, 0.42), green, columns)
	var heading := Label3D.new()
	heading.text = "JAKARTA GAMBIR"
	heading.font_size = 90
	heading.pixel_size = 0.028
	heading.outline_size = 12
	heading.modulate = Color("#f4f5e9")
	heading.rotation.y = PI / 2.0
	heading.position = Vector3(diagram_center + diagram_width * 0.67 + 5.0, 6.0, 0)
	add_child(heading)


func model(name: String) -> PackedScene:
	if not models.has(name):
		models[name] = load("res://models/%s.glb" % name)
	return models[name]


func add_consist(units: Array) -> Node3D:
	var root := Node3D.new()
	add_child(root)
	var length := 0.0
	for unit: Dictionary in units:
		length += float(unit["length"])
	var position_z := length / 2.0
	for unit: Dictionary in units:
		var asset: PackedScene = model(str(unit["model"]))
		var unit_length := float(unit["length"])
		var node := asset.instantiate() as Node3D
		root.add_child(node)
		node.position.z = position_z - unit_length / 2.0
		position_z -= unit_length
	return root


func set_camera(preset: int) -> void:
	match preset:
		0:
			target = Vector3(diagram_center, ELEVATION + 1.8, 8)
			camera.position = Vector3(diagram_center + diagram_width * 1.20, ELEVATION + 42, 138)
		1:
			target = Vector3(float(track_x.get("2", -3.4)), ELEVATION + 2.1, -22)
			camera.position = Vector3(float(track_x.get("1", -15.0)) + 7.6, ELEVATION + 3.2, 46)
		2:
			target = Vector3(diagram_center - 24.0, ELEVATION, -16)
			camera.position = Vector3(diagram_center + diagram_width * 1.43, ELEVATION + 128, 175)
	camera.look_at(target)


func start_demo() -> void:
	if not is_instance_valid(demo):
		demo = add_consist(DEMO_UNITS)
		for node in demo.find_children("WheelSet_*", "Node3D", true, false):
			demo_wheels.append(node as Node3D)
	demo.position = Vector3(float(track_x.get("2", -3.4)), ELEVATION, -255.0)
	demo.visible = true
	demo_running = true
	status.text = "Demo · CC206 · Jalur 2"


func _process(delta: float) -> void:
	if is_instance_valid(mobile_fps):
		mobile_fps.text = "%d fps" % Engine.get_frames_per_second()
	if demo_running:
		var distance := delta * 24.0
		demo.position.z += distance
		for wheel in demo_wheels:
			wheel.rotate_x(distance / 0.44)
		if demo.position.z > HALF_CORRIDOR + 48.0:
			demo_running = false
			demo.hide()
			status.text = "Demo selesai"


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST:
		get_tree().quit()


func build_controls(clock: String, train_count: int) -> void:
	var overlay := CanvasLayer.new()
	add_child(overlay)
	var top := VBoxContainer.new()
	top.position = Vector2(16, 24)
	overlay.add_child(top)
	var main_row := HBoxContainer.new()
	top.add_child(main_row)
	add_button(main_row, "Peta", func(): get_tree().quit())
	var title := Label.new()
	title.text = "Gambir · Godot"
	title.add_theme_font_size_override("font_size", 24)
	main_row.add_child(title)
	mobile_fps = Label.new()
	main_row.add_child(mobile_fps)
	status = Label.new()
	status.text = "%s · Snapshot %d KA" % [clock, train_count]
	top.add_child(status)
	var footer := VBoxContainer.new()
	footer.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	footer.offset_left = 16
	footer.offset_right = -16
	footer.offset_top = -120
	footer.offset_bottom = -24
	overlay.add_child(footer)
	var cameras := HBoxContainer.new()
	footer.add_child(cameras)
	for index in range(3):
		add_button(cameras, ["Overview", "Peron", "Udara"][index], set_camera.bind(index))
	add_button(footer, "Simulasi KA Melintas", start_demo)


func add_button(container: Container, title: String, action: Callable) -> void:
	var button := Button.new()
	button.text = title
	button.custom_minimum_size = Vector2(88.0, 44.0)
	button.pressed.connect(action)
	container.add_child(button)


func paint(color: String, metallic := 0.0, roughness := 0.8) -> StandardMaterial3D:
	var material := StandardMaterial3D.new()
	material.albedo_color = Color(color)
	material.metallic = metallic
	material.roughness = roughness
	return material


func box(parent: Node3D, size: Vector3, location: Vector3, material: Material) -> void:
	var primitive := BoxMesh.new()
	primitive.size = size
	primitive.material = material
	var mesh := MeshInstance3D.new()
	mesh.mesh = primitive
	mesh.position = location
	mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mesh)


func instance_boxes(size: Vector3, material: Material, positions: Array[Vector3]) -> void:
	var primitive := BoxMesh.new()
	primitive.size = size
	primitive.material = material
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.mesh = primitive
	batch.instance_count = positions.size()
	for index in positions.size():
		batch.set_instance_transform(index, Transform3D(Basis.IDENTITY, positions[index]))
	var mesh := MultiMeshInstance3D.new()
	mesh.multimesh = batch
	mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mesh)
