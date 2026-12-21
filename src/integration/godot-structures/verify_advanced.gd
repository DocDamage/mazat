extends SceneTree
const World = preload("res://addons/mazat_structures/advanced_world.gd")
func _initialize() -> void:
	call_deferred("run")
func require_that(condition: bool, msg: String) -> bool:
	if not condition:
		push_error(msg)
		quit(1)
		return false
	return true
func run() -> void:
	var world := World.new();root.add_child(world)
	world.repair_actor_mask=2
	world.max_live_chunks=64
	var paths := OS.get_cmdline_user_args()
	var manifest_path: String=paths[0] if paths.size()>0 else "res://demo/manifest.json"
	var support_path: String=paths[1] if paths.size()>1 else "res://demo/support.json"
	if not require_that(world.configure_supported(manifest_path,support_path,true)==OK,"configure failed"):return
	await physics_frame
	var first := world.save_supported()
	world.max_live_chunks=1
	var hit={"eventId":"hit-1","operations":[{"id":"p0","amount":1000},{"id":"p1","amount":1000},{"id":"back0","amount":1000}],"point":Vector3.ZERO,"impulse":Vector3(2,1,0)}
	if not require_that(not world.apply_event(hit).ok and world.health_map==first.health,"capacity admission mutated state"):return
	world.max_live_chunks=64
	var result: Dictionary=world.apply_event(hit)
	if not require_that(result.ok and world.pieces.roof0.state=="fractured" and world.pieces.roof1.state!="fractured","collapse failed"):return
	if not require_that(world.apply_event(hit).duplicate and world.sequence==1,"event not deduplicated"):return
	var count:=world.live_chunks
	if not require_that(count>0 and count<=64,"fragment count invalid"):return
	await physics_frame
	var saved := world.save_supported()
	var fix={"eventId":"repair-1","operations":[{"id":"p0","amount":1000},{"id":"p1","amount":1000},{"id":"back0","amount":1000},{"id":"roof0","amount":1000}]}
	var obstacle:=StaticBody3D.new()
	obstacle.collision_layer=2;obstacle.collision_mask=0
	var c:=CollisionShape3D.new();var shape:=BoxShape3D.new();shape.size=Vector3(.15,.15,.15);c.shape=shape;obstacle.add_child(c);root.add_child(obstacle);obstacle.position=Vector3.ZERO+Vector3(0,1,0)
	await physics_frame
	if not require_that(not world.apply_event(fix,true).ok and world.live_chunks==count,"occupied repair not refused"):return
	obstacle.queue_free()
	await process_frame
	await physics_frame
	var restored: Dictionary=world.apply_event(fix,true)
	if not require_that(restored.ok and world.live_chunks==0 and world.pieces.roof0.state=="intact","repair failed"):return
	if not require_that(world.restore_supported(saved)==OK and world.live_chunks==count and world.sequence==1,"restore failed"):return
	if not require_that(world.save_supported().debris.keys().size()==saved.debris.keys().size(),"fragment persistence failed"):return
	print("MAZAT ADVANCED GODOT OK pieces=",world.pieces.size()," persistent_fragments=",count," cascade=",result.collapsed)
	world.queue_free()
	await process_frame
	quit()
