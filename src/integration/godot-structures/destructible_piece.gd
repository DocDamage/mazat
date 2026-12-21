extends Node3D
var world: Node3D
var record: Dictionary
var states: Dictionary
var state: String
var health: float
var max_health: float
var damaged_at: float
var active: Node3D

func configure(host: Node3D, p: Dictionary, defs: Dictionary, fraction: float) -> void:
	world = host
	record = p
	states = defs
	max_health = p.maxHealth
	damaged_at = fraction
	state = p.state
	health = max_health if state == "intact" else max_health * damaged_at if state == "damaged" else 0.0
	rebuild(Vector3.ZERO,Vector3.ZERO)

func shape_for(b: Dictionary) -> CollisionShape3D:
	var c := CollisionShape3D.new()
	if b.get("hull",false):
		c.shape = world.hulls[states.fractured.sha256 + "/" + b.id]
		return c
	var shape := BoxShape3D.new()
	shape.size = world.vec(b.size)
	c.shape = shape
	return c

func disable_old(node: Node) -> void:
	for child in node.get_children():
		disable_old(child)
	if node is CollisionObject3D:
		node.collision_layer = 0
		node.collision_mask = 0

func rebuild(point: Vector3, impulse: Vector3) -> void:
	if is_instance_valid(active):
		disable_old(active)
		remove_child(active)
		active.queue_free()
	active = Node3D.new()
	active.name = state
	add_child(active)
	var spec: Dictionary = states[state]
	var model: Node3D = world.load_model(spec)
	if model == null:
		push_error("MAZAT structure state missing: " + record.pieceId)
		return
	if state != "fractured":
		active.add_child(model)
		# Water surfaces are visual: hosts swim through them, nothing stands on them.
		if record.get("surface","") == "water":
			return
		var body := StaticBody3D.new()
		body.set_meta("mazat_piece_id",record.pieceId)
		body.collision_layer = world.solid_layer
		body.collision_mask = world.solid_mask
		active.add_child(body)
		if spec.get("surfaceCollision",false):
			for mesh in model.find_children("*","MeshInstance3D",true,false):
				var surface := CollisionShape3D.new()
				surface.shape = mesh.mesh.create_trimesh_shape()
				body.add_child(surface)
				surface.global_transform = mesh.global_transform
			return
		for b in spec.colliders:
			var collider := shape_for(b)
			collider.position = world.vec(b.center)
			body.add_child(collider)
		return
	# Each authored fragment is a separate native body. Cosmetic overflow is
	# visible only and never contributes phantom collisions.
	var weights := {}
	var total := 0.0
	for b in spec.chunks:
		var distance := point.distance_to(to_global(world.vec(b.center)))
		var weight := 1.0/(.12+distance*distance)
		weights[b.id]=weight
		total+=weight
	for b in spec.chunks:
		var source := model.find_child(b.id,true,false) as MeshInstance3D
		if source == null:
			push_error("Missing declared chunk " + b.id)
			continue
		var visual := MeshInstance3D.new()
		visual.mesh = source.mesh
		if not world.reserve_chunk():
			active.add_child(visual)
			visual.position = world.vec(b.center)
			continue
		var debris := RigidBody3D.new()
		debris.name = b.id
		debris.set_meta("mazat_piece_id",record.pieceId)
		debris.collision_layer = world.debris_layer
		debris.collision_mask = world.debris_mask
		var size: Vector3 = world.vec(b.size)
		var kind: String = b.get("material","stone")
		if kind == "mat_glass": kind="glass"
		if kind == "mat_trim": kind="wood"
		var density: float = {"wood":620.0,"glass":2500.0,"stone":2350.0,"concrete":2200.0,"steel":7850.0}.get(kind,1600.0)
		debris.mass = clampf(float(b.get("volume",size.x*size.y*size.z))*density,.05,5000.0)
		var surface := PhysicsMaterial.new()
		surface.friction = .32 if kind=="glass" else .62 if kind=="wood" else .48 if kind=="steel" else .84
		surface.bounce = .12 if kind=="wood" else .035
		debris.physics_material_override=surface
		debris.angular_damp=.45
		debris.center_of_mass_mode=RigidBody3D.CENTER_OF_MASS_MODE_CUSTOM
		debris.center_of_mass=Vector3.ZERO
		debris.continuous_cd = true
		debris.add_child(visual)
		debris.add_child(shape_for(b))
		active.add_child(debris)
		debris.position = world.vec(b.center)
		debris.tree_exited.connect(world.release_chunk, CONNECT_ONE_SHOT)
		var push := impulse.limit_length(1200.0)*(float(weights[b.id])/maxf(total,1e-12))
		var lever := (point-debris.global_position).limit_length(.35*size.length())
		debris.apply_impulse(push.limit_length(18.0*debris.mass),lever)
		if not world.persistent_debris:
			var timer := Timer.new()
			timer.one_shot = true
			timer.wait_time = maxf(1.0,world.debris_lifetime)
			debris.add_child(timer)
			timer.timeout.connect(debris.queue_free)
			timer.start()
	model.free()

func apply_damage(amount: float, point: Vector3, impulse: Vector3) -> bool:
	if not is_finite(amount) or amount <= 0.0 or not point.is_finite() or not impulse.is_finite() or state == "fractured":
		return false
	health = maxf(0.0,health-amount)
	var next := state_for_health(health)
	if next != state:
		state = next
		rebuild(point,impulse)
		world.piece_state_changed.emit(record.pieceId,state)
	return true

func state_for_health(h: float) -> String:
	return "fractured" if h <= 0.0 else "damaged" if h <= max_health*damaged_at else "intact"

func valid_save(data: Variant) -> bool:
	if not data is Dictionary:
		return false
	var h = data.get("health")
	if not (h is float or h is int):
		return false
	return is_finite(float(h)) and h >= 0.0 and h <= max_health and data.get("state") == state_for_health(float(h))

func restore(data: Dictionary) -> void:
	health = data.health
	if state != data.state:
		state = data.state
		rebuild(Vector3.ZERO,Vector3.ZERO)
