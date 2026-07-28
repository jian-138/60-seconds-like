extends SceneTree

var failures: Array[String] = []

func _initialize() -> void:
	call_deferred("_run")

func _run() -> void:
	var save_manager = get_root().get_node_or_null("SaveManager")
	var game_state = get_root().get_node_or_null("GameState")
	if save_manager == null or game_state == null:
		_fail("SaveManager or GameState autoload is unavailable")
		_finish()
		return

	game_state.call("ShowCover")
	save_manager.call("ClearSave")
	if not game_state.call("SaveCurrentGame"):
		_fail("initial save failed: " + str(save_manager.get("LastSaveError")))
	if not save_manager.call("HasSave"):
		_fail("HasSave is false after initial save")

	if not save_manager.call("HasValidSave"):
		_fail("initial load failed: " + str(save_manager.call("GetLastLoadError")))
	elif save_manager.call("GetLastLoadSource") != "primary":
		_fail("initial load source was " + str(save_manager.call("GetLastLoadSource")))

	if not game_state.call("SaveCurrentGame"):
		_fail("second save failed: " + str(save_manager.get("LastSaveError")))

	var save_path: String = save_manager.call("GetSavePath")
	var backup_path := save_path.get_basename() + ".backup.json"
	if not FileAccess.file_exists(backup_path):
		_fail("backup file was not created after second save")

	var corrupt = FileAccess.open(save_path, FileAccess.WRITE)
	if corrupt == null:
		_fail("could not open primary save for corruption test")
	else:
		corrupt.store_string("{ broken save")
		corrupt.flush()
		corrupt.close()

	if not save_manager.call("HasValidSave"):
		_fail("backup recovery load failed: " + str(save_manager.call("GetLastLoadError")))
	elif save_manager.call("GetLastLoadSource") != "backup":
		_fail("backup recovery source was " + str(save_manager.call("GetLastLoadSource")))

	var envelope_file = FileAccess.open(save_path, FileAccess.READ)
	var envelope_text := ""
	if envelope_file != null:
		envelope_text = envelope_file.get_as_text()
		envelope_file.close()
	var legacy_text := _extract_object(envelope_text, "\"game\"")
	if legacy_text.is_empty():
		_fail("saved envelope cannot be converted to a legacy payload")
	else:
		var legacy_file = FileAccess.open(save_path, FileAccess.WRITE)
		if legacy_file == null:
			_fail("could not write legacy save payload")
		else:
			legacy_file.store_string(legacy_text)
			legacy_file.flush()
			legacy_file.close()

			if not save_manager.call("HasValidSave"):
				_fail("legacy migration load failed: " + str(save_manager.call("GetLastLoadError")))
			elif save_manager.call("GetLastLoadSource") != "legacy-primary":
				_fail("legacy migration source was " + str(save_manager.call("GetLastLoadSource")))

			if not save_manager.call("HasValidSave") or save_manager.call("GetLastLoadSource") != "primary":
				_fail("migrated save is not readable as a primary envelope")

	save_manager.call("ClearSave")
	if save_manager.call("HasSave"):
		_fail("ClearSave left a save file behind")

	_finish()

func _fail(message: String) -> void:
	failures.append(message)
	push_error(message)

func _extract_object(text: String, key: String) -> String:
	var key_index := text.find(key)
	if key_index < 0:
		return ""
	var start := text.find("{", key_index + key.length())
	if start < 0:
		return ""

	var depth := 0
	var in_string := false
	var escaped := false
	for index in range(start, text.length()):
		var ch := text[index]
		if in_string:
			if escaped:
				escaped = false
			elif ch == "\\":
				escaped = true
			elif ch == "\"":
				in_string = false
			continue

		if ch == "\"":
			in_string = true
		elif ch == "{":
			depth += 1
		elif ch == "}":
			depth -= 1
			if depth == 0:
				return text.substr(start, index - start + 1)
	return ""

func _finish() -> void:
	if failures.is_empty():
		print("SAVE_CHECK_PASS")
		quit(0)
	else:
		print("SAVE_CHECK_FAIL count=" + str(failures.size()))
		quit(1)
