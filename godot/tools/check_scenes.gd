extends SceneTree

func _initialize():
	var scenes = [
		"res://scenes/cover_screen.tscn",
		"res://scenes/loading_screen.tscn",
		"res://scenes/main_game.tscn",
	]
	var ok = true
	for scene_path in scenes:
		var packed = ResourceLoader.load(scene_path)
		if packed == null:
			push_error("Failed to load scene: " + scene_path)
			ok = false
			continue
		var instance = packed.instantiate()
		if instance == null:
			push_error("Failed to instantiate scene: " + scene_path)
			ok = false
			continue
		instance.free()
		print("Loaded scene: " + scene_path)
	quit(0 if ok else 1)
