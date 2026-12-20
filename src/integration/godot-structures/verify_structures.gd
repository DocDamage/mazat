extends SceneTree
const World = preload("res://addons/mazat_structures/structure_world.gd")
func _initialize() -> void:
	call_deferred("verify")
func require(ok: bool, message: String) -> bool:
	if not ok:
		push_error(message)
		quit(1)
	return ok
func verify() -> void:
	var args := OS.get_cmdline_user_args()
	if not require(args.size() == 1,"Pass kit manifest path"): return
	var stage := World.new()
	stage.max_live_chunks = 12
	stage.debris_lifetime = 1.0
	root.add_child(stage)
	if not require(stage.configure(args[0],true) == OK,"Import/manifest validation failed"): return
	if not require(stage.pieces.size() == 11, "Expected 11 starter instances"): return
	var p = stage.pieces["front_window"]
	if not require(p.state == "intact" and p.active.find_children("*","StaticBody3D",true,false).size() == 1,"Initial static state"): return
	if not require(stage.damage("front_window",50.0,Vector3.ZERO,Vector3(1,0,0)) and p.state == "damaged","Damaged transition"): return
	if not require(stage.damage("front_window",100.0,Vector3.ZERO,Vector3(2,1,0)) and p.state == "fractured","Fractured transition"): return
	if not require(stage.live_chunks > 0 and stage.live_chunks <= 12,"Debris cap"): return
	if not require(p.active.find_children("*","StaticBody3D",true,false).is_empty(),"Ghost intact collision"): return
	var save := stage.save_state()
	if not require(stage.restore_state(save) == OK,"Save round trip"): return
	if not require(not stage.damage("front_window",100,Vector3.ZERO,Vector3.ZERO),"Duplicate fracture rejected"): return
	await create_timer(1.3).timeout
	if not require(stage.live_chunks == 0,"Debris budget not released"): return
	print("MAZAT STRUCTURE OK 11 pieces, damage, fracture, cap, cleanup, save")
	quit()
