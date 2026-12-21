extends SceneTree
const World=preload("res://addons/mazat_structures/production_world.gd")
func _initialize()->void:call_deferred("run")
func run()->void:
 var w:=World.new();root.add_child(w);w.structure_key="mechanisms"
 var folder:="res://construction/door-modern-standard"
 if w.configure_supported(folder+"/manifest.json",folder+"/support.json",true)!=OK:push_error("door configure");quit(1);return
 w.set_process(false)
 var leaf:Node3D=w.pieces.leaf0;var start:=leaf.position
 if not w.toggle_mechanism("leaf0"):quit(2);return
 for i in 60:w.mechanisms.tick(1.0/30,w.pieces,w.health_map)
 if leaf.position.distance_to(start)<.1 or w.mechanisms.save()[0][1]!=1.0:quit(3);return
 var saved:Array=w.mechanisms.save()
 w.toggle_mechanism("leaf0",true)
 if w.toggle_mechanism("leaf0"):quit(4);return
 w.toggle_mechanism("leaf0",true);w.toggle_mechanism("leaf0")
 w.health_map.handle0=0
 var before:=leaf.position
 w.mechanisms.tick(.1,w.pieces,w.health_map)
 if not leaf.position.is_equal_approx(before):quit(5);return
 w.mechanisms.restore(saved,w.pieces,w.health_map)
 if not w.mechanisms.valid(saved):quit(6);return
 print("PASS native moving door collider transform, lock, persistence, break stop and wave refresh")
 w.free();quit(0)
