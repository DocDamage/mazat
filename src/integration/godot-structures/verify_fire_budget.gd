extends SceneTree
const World=preload("res://addons/mazat_structures/fire_world.gd")
func _initialize():call_deferred("run")
func check(ok:bool,msg:String)->bool:
 if not ok:push_error(msg);quit(1)
 return ok
func run():
 Engine.max_fps=60
 var w:=World.new();w.structure_key="budget";w.repair_actor_mask=2;w.max_live_chunks=32;w.forced_quality=3;w.auto_scale=false;w.max_active_heat=48;w.crack_visuals=false
 root.add_child(w)
 if not check(w.configure_supported("res://manifest.json","res://support.json",true)==OK,"configure"):return
 await physics_frame
 var admitted:=0
 for id in w.graph.order:
  if w.expose_heat(id,1.0):admitted+=1
 if not check(admitted==mini(48,w.pieces.size()),"admission cap"):return
 var stamp:=Time.get_ticks_usec();var times:=[];var peak_physics:=0;var peak_triangles:=0
 for i in 180:
  await process_frame
  var now:=Time.get_ticks_usec();times.append((now-stamp)/1000.0);stamp=now
  var stats:Dictionary=w.field.stats()
  peak_physics=maxi(peak_physics,int(stats.physics));peak_triangles=maxi(peak_triangles,int(stats.resident_triangles))
 if not check(w.thermal.metrics.peak_active<=48 and w.thermal.metrics.steps>0 and w.fire_visuals.stats().peak<=12 and peak_physics<=32,"thermal and debris budget"):return
 times.sort()
 print("FIRE_BUDGET modules=",w.pieces.size()," admitted=",admitted," thermal=",w.thermal.metrics," visuals=",w.fire_visuals.stats()," peak_physics=",peak_physics," peak_triangles=",peak_triangles," median_ms=",times[int(times.size()*.5)]," p95_ms=",times[int(times.size()*.95)]," max_ms=",times.back())
 w.queue_free()
 for i in 10:await process_frame
 print("PASS large-scene thermal admission, bounded propagation and pooled visuals")
 quit()
