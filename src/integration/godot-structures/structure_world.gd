extends Node3D
## Import a verified MAZAT structure kit with no VRM plugin dependency.
## Physics layers are configured by the host game (not hard-coded into avatar rigs).
signal piece_state_changed(id: String, state: String)
@export var max_live_chunks: int = 64
@export var debris_lifetime: float = 12.0
@export var persistent_debris: bool = false
@export_flags_3d_physics var solid_layer: int = 1
@export_flags_3d_physics var debris_layer: int = 4
@export_flags_3d_physics var solid_mask: int = 1
@export_flags_3d_physics var debris_mask: int = 1
const Piece = preload("res://addons/mazat_structures/destructible_piece.gd")
const Surfaces = preload("res://addons/mazat_structures/structure_surfaces.gd")
var live_chunks := 0
var pieces: Dictionary = {}
var hulls := {}
var asset_cache: Dictionary = {}
var validated_models: Dictionary = {}
var base_dir: String
var raw_models := false
var manifest: Dictionary

func configure(path: String, allow_raw := false) -> Error:
	if not pieces.is_empty():
		return ERR_ALREADY_IN_USE
	base_dir = path.get_base_dir()
	raw_models = allow_raw
	var parsed = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not parsed is Dictionary or parsed.get("version") != 1 or parsed.get("kind") != "structure":
		return ERR_INVALID_DATA
	manifest = parsed
	# Preflight the whole kit before creating physics nodes.
	var ids := {}
	var initial_chunks := 0
	if not manifest.get("pieces") is Array or not manifest.get("assets") is Dictionary or not (manifest.get("damagedAt") is float or manifest.get("damagedAt") is int):
		return ERR_INVALID_DATA
	if not is_finite(float(manifest.damagedAt)) or manifest.damagedAt <= 0 or manifest.damagedAt >= 1:
		return ERR_INVALID_DATA
	var records: Array = manifest.pieces
	if records.is_empty() or records.size() > 2000:
		return ERR_INVALID_DATA
	for p in records:
		if not p is Dictionary or not p.get("pieceId") is String or not p.get("piece") is String or not p.get("state") in ["intact","damaged","fractured"] or not valid_vector(p.get("translation"),3) or not valid_vector(p.get("rotation"),4) or not (p.get("maxHealth") is float or p.get("maxHealth") is int):
			return ERR_INVALID_DATA
		if p.maxHealth <= 0 or not is_finite(float(p.maxHealth)) or ids.has(p.pieceId) or not manifest.assets.has(p.piece):
			return ERR_INVALID_DATA
		ids[p.pieceId] = true
		for state in ["intact", "damaged", "fractured"]:
			var asset = manifest.assets[p.piece]
			if not asset is Dictionary or not asset.get("states") is Dictionary or not asset.states.get(state) is Dictionary:
				return ERR_INVALID_DATA
			var spec: Dictionary = asset.states[state]
			if not validate_model(spec):
				return ERR_FILE_CORRUPT
			if p.state == "fractured" and state == "fractured":
				initial_chunks += spec.chunks.size()
			var preview := load_model(spec)
			if preview == null:
				return ERR_CANT_OPEN
			if state == "fractured":
				for chunk in spec.chunks:
					var mesh := preview.find_child(chunk.id, true, false) as MeshInstance3D
					if mesh == null or mesh.mesh == null:
						preview.free()
						return ERR_INVALID_DATA
					if chunk.get("hull",false):
						var key: String = spec.sha256 + "/" + chunk.id
						if not hulls.has(key):
							var hull := mesh.mesh.create_convex_shape(true,true)
							if hull == null or hull.points.size()<4:
								preview.free()
								return ERR_INVALID_DATA
							hull.margin = .001
							hulls[key]=hull
			preview.free()
	if persistent_debris and initial_chunks > max_live_chunks:
		return ERR_OUT_OF_MEMORY
	for p in records:
		var piece: Node3D = Piece.new()
		piece.name = "piece_" + p.pieceId
		add_child(piece)
		piece.position = vec(p.translation)
		var q: Array = p.rotation
		piece.quaternion = Quaternion(q[0], q[1], q[2], q[3]).normalized()
		pieces[p.pieceId] = piece
		piece.configure(self, p, manifest.assets[p.piece].states, manifest.damagedAt)
	return OK

static func valid_vector(v: Variant, n: int) -> bool:
	if not v is Array or v.size() != n:
		return false
	for x in v:
		if not (x is int or x is float) or not is_finite(float(x)):
			return false
	return true

static func vec(v: Array) -> Vector3:
	return Vector3(v[0],v[1],v[2])

func validate_model(spec: Dictionary) -> bool:
	var relative: String = spec.get("path", "")
	# Restrict all files to content-addressed GLB states. No traversal or URLs.
	var re := RegEx.new()
	re.compile("^states/[0-9a-f]{64}\\.glb$")
	if re.search(relative) == null or relative != "states/" + str(spec.get("sha256","")) + ".glb" or not (spec.get("bytes") is int or spec.get("bytes") is float) or spec.bytes <= 28 or spec.bytes > 50000000:
		return false
	if not spec.get("colliders") is Array or not spec.get("chunks") is Array or spec.colliders.size() > 64 or spec.chunks.size() > 64:
		return false
	for b in spec.colliders + spec.chunks:
		if not b is Dictionary or not b.get("id") is String or not valid_vector(b.get("center"),3) or not valid_vector(b.get("size"),3) or b.size[0] <= 0 or b.size[1] <= 0 or b.size[2] <= 0:
			return false
	var ids := {}
	for b in spec.chunks:
		if ids.has(b.id) or not b.get("hull",false) is bool: return false
		ids[b.id]=true
		if b.get("hull",false):
			var volume = b.get("volume")
			if not (volume is float or volume is int) or not is_finite(volume) or volume<=0 or volume>1000000: return false
			if not b.get("material") in ["wood","stone","concrete","glass","steel"]: return false
	if validated_models.has(relative):
		return validated_models[relative] == [spec.sha256,spec.bytes]
	var path := base_dir.path_join(relative)
	if raw_models:
		if not FileAccess.file_exists(path) or FileAccess.get_sha256(path) != spec.sha256 or FileAccess.get_file_as_bytes(path).size() != spec.bytes:
			return false
	elif not ResourceLoader.exists(path, "PackedScene"):
		return false
	validated_models[relative] = [spec.sha256,spec.bytes]
	return true

func load_model(spec: Dictionary) -> Node3D:
	var path := base_dir.path_join(spec.path)
	if not asset_cache.has(path):
		if not raw_models:
			var imported = ResourceLoader.load(path, "PackedScene")
			if imported == null:
				return null
			asset_cache[path] = imported
		else:
			var doc := GLTFDocument.new()
			var state := GLTFState.new()
			# Multi-surface fracture shells must share exact boundary vertices.
			# Godot per-surface vertex compression can separate these boundaries.
			if doc.append_from_file(path,state,GLTFDocument.IMPORT_FLAG_FORCE_DISABLE_MESH_COMPRESSION) != OK:
				return null
			var root := doc.generate_scene(state) as Node3D
			if root == null:
				return null
			# Cache an in-memory PackedScene; preserve generated ownership.
			_set_owner(root, root)
			Surfaces.dress(root)
			var packed := PackedScene.new()
			if packed.pack(root) != OK:
				root.free()
				return null
			root.free()
			asset_cache[path] = packed
	return asset_cache[path].instantiate() as Node3D

func _set_owner(root: Node, owner: Node) -> void:
	for child in root.get_children():
		child.owner = owner
		_set_owner(child, owner)

func reserve_chunk() -> bool:
	if live_chunks >= max(0, max_live_chunks):
		return false
	live_chunks += 1
	return true

func release_chunk() -> void:
	live_chunks = maxi(0, live_chunks - 1)

func damage(id: String, amount: float, point: Vector3, impulse: Vector3) -> bool:
	if not pieces.has(id):
		return false
	return pieces[id].apply_damage(amount,point,impulse)

func save_state() -> Dictionary:
	var result := {}
	for id in pieces:
		result[id] = {"health":pieces[id].health,"state":pieces[id].state}
	return {"version":1,"pieces":result}

func restore_state(data: Dictionary) -> Error:
	if data.get("version") != 1 or not data.get("pieces") is Dictionary or data.pieces.size() != pieces.size():
		return ERR_INVALID_DATA
	for id in pieces:
		if not data.pieces.has(id) or not pieces[id].valid_save(data.pieces[id]):
			return ERR_INVALID_DATA
	for id in pieces:
		pieces[id].restore(data.pieces[id])
	return OK
