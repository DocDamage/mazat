extends "res://addons/mazat_structures/structure_world.gd"
## Explicit opt-in controller. Engine-native collision / rigid bodies remain
## authoritative; no browser capsule simulation is duplicated here.
const Support = preload("res://addons/mazat_structures/support_graph.gd")
@export_flags_3d_physics var repair_actor_mask: int = 0
signal transaction_completed(result: Dictionary)
var graph: RefCounted
var health_map: Dictionary = {}
var event_ids: Dictionary = {}
var event_order: Array = []
var sequence := 0
var pending: Array = []
var scheduled := false
var busy := false

func configure_supported(manifest_path: String, profile_path: String, allow_raw := false) -> Error:
	var m = JSON.parse_string(FileAccess.get_file_as_string(manifest_path))
	var p = JSON.parse_string(FileAccess.get_file_as_string(profile_path))
	if not m is Dictionary or not p is Dictionary: return ERR_INVALID_DATA
	graph = Support.new()
	if not graph.setup(m,p): return ERR_INVALID_DATA
	health_map = graph.initial_health()
	var initial: Dictionary = graph.solve(health_map)
	if initial.is_empty() or not initial.broken.is_empty(): return ERR_INVALID_DATA
	persistent_debris = true
	return configure(manifest_path,allow_raw)

# Host submits one stable combat hit ID per building; queue to leave physics
# query callbacks before creating/removing collision objects.
func queue_event(event: Dictionary, repair := false) -> bool:
	if pending.size() >= 256 or graph == null: return false
	pending.append({"event":event.duplicate(true),"repair":repair})
	if not scheduled:
		scheduled = true
		call_deferred("flush_events")
	return true
func flush_events() -> void:
	scheduled = false
	var batch := pending.duplicate()
	pending.clear()
	for item in batch: transaction_completed.emit(apply_event(item.event,item.repair))
func damage(_id: String, _amount: float, _point: Vector3, _impulse: Vector3) -> bool:
	# Prevent the old single-piece API from silently bypassing the graph.
	push_warning("Use queue_event with a stable ID for advanced structures")
	return false

func reject(reason: String) -> Dictionary:
	return {"ok":false,"reason":reason,"sequence":sequence}
func event_id_valid(id: Variant) -> bool:
	if not id is String: return false
	var regex := RegEx.new()
	regex.compile("^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$")
	return regex.search(id) != null
func changes_for(next: Dictionary) -> Array:
	var changes := []
	for id in graph.order:
		var old: String = graph.state_for(id,health_map); var new_state: String = graph.state_for(id,next)
		if old != new_state: changes.append({"id":id,"from":old,"state":new_state,"health":next[id]})
	return changes
func preflight(changes: Array) -> String:
	var projected := live_chunks
	for change in changes:
		var piece: Node3D = pieces[change.id]
		if change.from == "fractured":
			for body in piece.active.get_children():
				if body is RigidBody3D: projected -= 1
		if change.state == "fractured": projected += piece.states.fractured.chunks.size()
		if change.state != "fractured" and not clear_repair(piece,change.state): return "repair occupied or actor collision mask unconfigured"
	if projected > max_live_chunks: return "debris capacity; retry after deliberate cleanup/repair"
	return ""
func clear_repair(piece: Node3D, state_name: String) -> bool:
	# Destruction may change a damaged mesh too; if the new solid shape is a
	# subset this is conservative. The actor mask is mandatory for repairs.
	if repair_actor_mask == 0: return false
	var exclude: Array[RID] = []
	for old in piece.active.get_children():
		if old is CollisionObject3D: exclude.append(old.get_rid())
	for b in piece.states[state_name].colliders:
		var q := PhysicsShapeQueryParameters3D.new()
		var shape := BoxShape3D.new(); shape.size = vec(b.size); q.shape = shape
		q.transform = piece.global_transform * Transform3D(Basis.IDENTITY,vec(b.center))
		q.collision_mask = repair_actor_mask; q.exclude = exclude
		q.collide_with_areas = false; q.collide_with_bodies = true
		if not get_world_3d().direct_space_state.intersect_shape(q,1).is_empty(): return false
	return true
func plan_event(event: Dictionary, repair := false) -> Dictionary:
	if busy or graph == null or pieces.is_empty(): return reject("unavailable or busy")
	var id = event.get("eventId")
	if not event_id_valid(id) or not event.get("operations") is Array or event.operations.is_empty() or event.operations.size() > 2000: return reject("invalid event")
	if event_ids.has(id): return {"ok":true,"duplicate":true,"sequence":sequence,"changes":[]}
	var point = event.get("point",Vector3.ZERO); var impulse = event.get("impulse",Vector3.ZERO)
	if not point is Vector3 or not impulse is Vector3 or not point.is_finite() or not impulse.is_finite(): return reject("invalid hit vectors")
	var proposed := health_map.duplicate(); var seen := {}
	for op in event.operations:
		if not op is Dictionary or not pieces.has(op.get("id")) or seen.has(op.id) or not Support.positive(op.get("amount")): return reject("invalid operation")
		seen[op.id] = true
		proposed[op.id] = clampf(float(proposed[op.id])+float(op.amount)*(1.0 if repair else -1.0),0.0,float(graph.records[op.id].maxHealth))
	var result: Dictionary = graph.solve(proposed)
	if result.is_empty() or (repair and not result.broken.is_empty()): return reject("unstable repair or invalid graph")
	var changes := changes_for(result.health)
	return {"ok":true,"changes":changes,"health":result.health,"point":point,"impulse":impulse,"direct":seen,"collapsed":result.broken,"id":id}

func apply_event(event: Dictionary, repair := false) -> Dictionary:
	var plan:=plan_event(event,repair)
	if not plan.ok or plan.get("duplicate",false):return plan
	var why := preflight(plan.changes)
	if why != "": return reject(why)
	commit_changes(plan.health,plan.changes,plan.point,plan.impulse,plan.direct)
	var id:String=plan.id
	sequence += 1; event_ids[id] = sequence; event_order.append(id)
	if event_order.size() > 4096: event_ids.erase(event_order.pop_front())
	for change in plan.changes: piece_state_changed.emit(change.id,change.state)
	return {"ok":true,"duplicate":false,"changes":plan.changes,"collapsed":plan.collapsed,"sequence":sequence}
func commit_changes(next: Dictionary, changes: Array, point: Vector3, impulse: Vector3, direct: Dictionary = {}) -> void:
	busy = true
	# Repair before fracture so removed persistent chunks release capacity.
	var direct_count := 0
	for change in changes:
		if change.state=="fractured" and direct.has(change.id): direct_count+=1
	var sorted := changes.duplicate(); sorted.sort_custom(func(a,b): return int(a.state == "fractured") < int(b.state == "fractured"))
	for change in sorted:
		var piece: Node3D = pieces[change.id]
		piece.health = next[change.id]; piece.state = change.state
		piece.rebuild(point,impulse/maxf(1.0,direct_count) if direct.has(change.id) else Vector3.ZERO)
	for id in pieces: pieces[id].health = next[id]
	health_map = next.duplicate()
	busy = false

# Versioned game save separate from authoring recipe. Persist every admitted
# rigid fragment's local transform, velocities and sleeping state.
func save_supported() -> Dictionary:
	var debris := {}
	for id in pieces:
		var piece: Node3D = pieces[id]
		if piece.state != "fractured": continue
		var fragments := {}
		for body in piece.active.get_children():
			if body is RigidBody3D:
				var q: Quaternion = body.quaternion
				fragments[str(body.name)] = {"position":array3(body.position),"rotation":[q.x,q.y,q.z,q.w],"linear":array3(body.linear_velocity),"angular":array3(body.angular_velocity),"sleeping":body.sleeping}
		debris[id] = fragments
	var ledger := []
	for id in event_order: ledger.append([id,event_ids[id]])
	return {"version":1,"kind":"structure-runtime-native","kitRevision":manifest.kitRevision,"manifestSha256":manifest.current.sha256,"supportProfile":graph.profile.duplicate(true),"sequence":sequence,"events":ledger,"health":health_map.duplicate(),"debris":debris}
func array3(v: Vector3) -> Array:
	return [v.x,v.y,v.z]
func valid_fragment(data: Variant) -> bool:
	if not data is Dictionary or not valid_vector(data.get("position"),3) or not valid_vector(data.get("rotation"),4) or not valid_vector(data.get("linear"),3) or not valid_vector(data.get("angular"),3) or not data.get("sleeping") is bool: return false
	var r: Array = data.rotation
	return absf(Quaternion(r[0],r[1],r[2],r[3]).length()-1.0)<.001 and vec(data.position).length()<10000.0 and vec(data.linear).length()<1000.0 and vec(data.angular).length()<1000.0
func fragment_clear(piece: Node3D, def: Dictionary, data: Dictionary) -> bool:
	if repair_actor_mask == 0: return false
	var q := PhysicsShapeQueryParameters3D.new()
	var collider: CollisionShape3D = piece.shape_for(def)
	q.shape = collider.shape
	collider.free()
	var r: Array = data.rotation
	q.transform = piece.global_transform * Transform3D(Basis(Quaternion(r[0],r[1],r[2],r[3])),vec(data.position))
	q.collision_mask = repair_actor_mask
	# Existing debris are being restored or replaced. The host supplies a
	# mask containing avatars/creatures, not the building/debris layer.
	return get_world_3d().direct_space_state.intersect_shape(q,1).is_empty()
func restore_supported(data: Dictionary) -> Error:
	if busy or not pending.is_empty() or graph == null or data.get("version") != 1 or data.get("kind") != "structure-runtime-native" or data.get("kitRevision") != manifest.kitRevision or data.get("manifestSha256") != manifest.current.sha256 or data.get("supportProfile") != graph.profile: return ERR_INVALID_DATA
	if not data.get("health") is Dictionary or data.health.size()!=pieces.size() or not data.get("debris") is Dictionary or not data.get("events") is Array or data.events.size()>4096 or not (data.get("sequence") is int or data.get("sequence") is float) or data.sequence < 0 or data.sequence > 9007199254740991 or data.sequence != floor(data.sequence): return ERR_INVALID_DATA
	var next := {}; var debris_count := 0; var expected_fractures := 0
	for id in pieces:
		var h = data.health.get(id)
		if not (h is int or h is float) or not is_finite(float(h)) or h<0 or h>graph.records[id].maxHealth: return ERR_INVALID_DATA
		next[id] = float(h)
		if graph.state_for(id,next)=="fractured":
			expected_fractures += 1
			var chunks: Array = pieces[id].states.fractured.chunks
			var saved = data.debris.get(id)
			if not saved is Dictionary or saved.size()!=chunks.size(): return ERR_INVALID_DATA
			for def in chunks:
				if not valid_fragment(saved.get(def.id)) or not fragment_clear(pieces[id],def,saved[def.id]): return ERR_INVALID_DATA
				debris_count += 1
	if expected_fractures!=data.debris.size() or debris_count>max_live_chunks: return ERR_INVALID_DATA
	var ledger := {}; var ledger_order := []; var last := 0
	for row in data.events:
		if not row is Array or row.size()!=2 or not event_id_valid(row[0]) or ledger.has(row[0]) or not (row[1] is int or row[1] is float) or row[1]!=floor(row[1]) or row[1]<=last or row[1]>data.sequence: return ERR_INVALID_DATA
		last=int(row[1]);ledger[row[0]]=last;ledger_order.append(row[0])
	var stable: Dictionary = graph.solve(next)
	if stable.is_empty() or not stable.broken.is_empty(): return ERR_INVALID_DATA
	var changes := changes_for(next)
	if preflight(changes)!="": return ERR_BUSY
	commit_changes(next,changes,Vector3.ZERO,Vector3.ZERO)
	for id in data.debris:
		for body in pieces[id].active.get_children():
			if not body is RigidBody3D: continue
			var fragment: Dictionary = data.debris[id][str(body.name)]
			var r: Array=fragment.rotation
			body.position=vec(fragment.position);body.quaternion=Quaternion(r[0],r[1],r[2],r[3]).normalized()
			body.linear_velocity=vec(fragment.linear);body.angular_velocity=vec(fragment.angular);body.sleeping=fragment.sleeping
	sequence=int(data.sequence);event_ids=ledger;event_order=ledger_order
	for change in changes:piece_state_changed.emit(change.id,change.state)
	return OK
func save_state() -> Dictionary:
	return save_supported()
func restore_state(data: Dictionary) -> Error:
	return restore_supported(data)

# World-space hit projected onto each oriented collider. Units are game damage.
func queue_impact(event_id: String, point: Vector3, impulse: Vector3, damage_amount: float, radius: float) -> bool:
	if not event_id_valid(event_id) or not point.is_finite() or not impulse.is_finite(): return false
	if not Support.positive(damage_amount) or not Support.positive(radius): return false
	var ops := []
	for id in pieces:
		var piece: Node3D=pieces[id]
		if piece.state=="fractured": continue
		var pos: Vector3=piece.to_local(point)
		var distance := radius
		for box in piece.states[piece.state].colliders:
			var delta: Vector3=(pos-vec(box.center)).abs()-.5*vec(box.size)
			distance=minf(distance,delta.max(Vector3.ZERO).length())
		if distance<radius:
			var t := 1.0-distance/radius
			ops.append({"id":id,"amount":damage_amount*t*t})
	return not ops.is_empty() and queue_event({"eventId":event_id,"point":point,"impulse":impulse,"operations":ops})
