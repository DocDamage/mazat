@tool
extends EditorPlugin

# Supply defaults to the importer in memory only. Never re-save the source VRM.
class MazatDefaults extends GLTFDocumentExtension:
	func _import_preflight(state: GLTFState, extensions: PackedStringArray) -> Error:
		if not extensions.has("VRMC_vrm") or not state.json.get("extensions", {}).has("VRMC_vrm"):
			return ERR_SKIP
		state.set_additional_data(&"vrm/already_processed", null)
		var meta: Dictionary = state.json.extensions.VRMC_vrm.get("meta", {})
		if not meta.has("modification"):
			meta["modification"] = "prohibited"
		return OK

	# Runs before godot-vrm, which reuses a node named AnimationPlayer for the
	# expressions, renames the bones and replaces their rests. Set the glTF clips
	# aside with the node and bone index behind each track.
	func _import_post(state: GLTFState, root: Node) -> Error:
		var clips := []
		for player: AnimationPlayer in root.find_children("*", "AnimationPlayer", true, false):
			for clip in player.get_animation_list():
				var animation := player.get_animation(clip)
				var targets := []
				for track in animation.get_track_count():
					var path := animation.track_get_path(track)
					var node := root.get_node_or_null(NodePath(path.get_concatenated_names()))
					var bone := -1
					if node is Skeleton3D and path.get_subname_count() == 1:
						bone = node.find_bone(path.get_subname(0))
					targets.append([node, bone])
				clips.append({"name": clip, "animation": animation, "targets": targets})
			player.get_parent().remove_child(player)
			player.free()
		state.set_additional_data(&"mazat/clips", clips)
		return OK

# Runs after godot-vrm and puts the clips back on the humanoid skeleton. Godot
# gives all animations in a player the same tracks and fills the gaps with rest
# keys. Clips for other bones therefore get their own player, so that a blink, a
# wing flap and a hand grip can play together.
class MazatClips extends GLTFDocumentExtension:
	func _import_preflight(state: GLTFState, extensions: PackedStringArray) -> Error:
		return OK if extensions.has("VRMC_vrm") else ERR_SKIP

	func _import_post(state: GLTFState, root: Node) -> Error:
		var clips = state.get_additional_data(&"mazat/clips")
		if not clips:
			return OK
		if not root.get("vrm_meta"):
			push_error("Enable the Mazat plugin after the VRM plugin, then reimport " + root.name)
			return ERR_UNCONFIGURED
		var libraries := {}
		for clip in clips:
			var animation := retarget(root, clip)
			# Mazat flight clips such as Wings Flap are authored as seamless loops.
			if clip.name.begins_with("Wings "):
				animation.loop_mode = Animation.LOOP_LINEAR
			var bones := channels(state, clip.name)
			if not libraries.has(bones):
				var player := AnimationPlayer.new()
				player.name = "Wings" if clip.name.begins_with("Wings ") else clip.name.validate_node_name()
				# A mesh can already be called Wings.
				root.add_child(player, true)
				player.owner = root
				libraries[bones] = AnimationLibrary.new()
				player.add_animation_library(&"", libraries[bones])
			libraries[bones].add_animation(clip.name, animation)
		return OK

	# The nodes a clip keys in the file. Godot has already dropped the tracks that
	# hold a bone at rest, and adds them back for clips that share a player.
	func channels(state: GLTFState, name: String) -> Array:
		var nodes := {}
		for source in state.json.get("animations", []):
			if source.get("name", "") == name:
				for channel in source.channels:
					nodes[int(channel.target.get("node", -1))] = true
		var list := nodes.keys()
		list.sort()
		return list

	func bone_path(root: Node, skeleton: Skeleton3D, bone: int) -> NodePath:
		var node := "%" + skeleton.name if skeleton.unique_name_in_owner else str(root.get_path_to(skeleton))
		return NodePath(node + ":" + skeleton.get_bone_name(bone))

	# godot-vrm stores new global rest inverse × old global rest for each bone.
	# A pose keeps its look when converted as parent × pose × inverse of the bone.
	func retarget(root: Node, clip: Dictionary) -> Animation:
		var animation: Animation = clip.animation.duplicate(true)
		for track in animation.get_track_count():
			var node: Node = clip.targets[track][0]
			var bone: int = clip.targets[track][1]
			if bone < 0:
				if node:
					var names := str(root.get_path_to(node))
					var property := animation.track_get_path(track).get_concatenated_subnames()
					animation.track_set_path(track, NodePath(names + (":" + property if property else "")))
				continue
			animation.track_set_path(track, bone_path(root, node, bone))
			var diffs: Array = node.get_meta(&"vrm_pose_diffs", [])
			if bone >= diffs.size():
				continue
			var parent: int = node.get_bone_parent(bone)
			var before := Basis.IDENTITY
			if parent >= 0 and parent < diffs.size():
				before = diffs[parent]
			for key in animation.track_get_key_count(track):
				var value = animation.track_get_key_value(track, key)
				match animation.track_get_type(track):
					Animation.TYPE_ROTATION_3D:
						var basis: Basis = before * Basis(value) * diffs[bone].inverse()
						animation.track_set_key_value(track, key, basis.get_rotation_quaternion())
					Animation.TYPE_POSITION_3D:
						animation.track_set_key_value(track, key, before * value / node.motion_scale)
		return animation

var defaults := MazatDefaults.new()
var clips := MazatClips.new()

func _enter_tree() -> void:
	GLTFDocument.register_gltf_document_extension(defaults, true)
	GLTFDocument.register_gltf_document_extension(clips)

func _exit_tree() -> void:
	GLTFDocument.unregister_gltf_document_extension(defaults)
	GLTFDocument.unregister_gltf_document_extension(clips)
