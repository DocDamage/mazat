extends SceneTree
const World=preload("res://addons/mazat_structures/production_world.gd")
const Game=preload("res://addons/mazat_structures/production_gameplay.gd")
func _initialize()->void:call_deferred("run")
func check(ok:bool,msg:String)->bool:
 if not ok:push_error(msg);quit(1)
 return ok
func run()->void:
 var w:=World.new();w.structure_key="gameplay";w.stress_enabled=false;w.fire_enabled=false;root.add_child(w)
 if not check(w.configure_supported("res://interior/manifest.json","res://interior/support.json",true)==OK,"interior load"):return
 var game:=Game.new();root.add_child(game)
 if not check(game.setup(w) and game.toggle_lock() and not game.toggle_door() and game.toggle_lock() and game.toggle_door(),"door lock"):return
 var before:Vector3=w.pieces.door.position
 for i in 40:game._process(.02)
 if not check(game.angle>1.5 and w.pieces.door.position.distance_to(before)>.5,"physical door rotation"):return
 game.tap_on=true;game._process(.3)
 if not check(game.water.visible and not w.wetness.is_empty(),"water service cooling"):return
 var save:=game.save_gameplay();game.tap_on=false
 if not check(game.restore_gameplay(save) and game.tap_on,"gameplay restore"):return
 if not check(game.spawn_actor(Vector3(5,.8,5)) and game.route_actor(Vector2i(30,30)),"native actor route"):return
 game.actor.receive_debris_sample({"speed":8.0,"normal":Vector3.LEFT})
 if not check(game.actor.animation_state=="ragdoll","actor response"):return
 game.queue_free();w.queue_free();await process_frame
 print("PASS native gameplay door collider, lock, water service, state, actor navigation and contact response")
 quit()
