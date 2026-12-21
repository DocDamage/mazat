extends SceneTree
const World=preload("res://addons/mazat_structures/explosion_world.gd")
func _initialize():call_deferred("run")
func check(ok:bool,msg:String)->bool:
 if not ok:push_error(msg);quit(1)
 return ok
func run():
 Engine.max_fps=60
 var w:=World.new();w.structure_key="budget";w.repair_actor_mask=2;w.max_live_chunks=32;w.forced_quality=3;w.auto_scale=false;w.crack_visuals=false;w.stress_enabled=false
 root.add_child(w)
 if not check(w.configure_supported("res://manifest.json","res://support.json",true)==OK,"configure"):return
 await physics_frame
 var pulse:Node=w.shockwaves;pulse.forced_quality=3
 for i in 30:pulse.submit({"id":"storm_"+str(i),"origin":Vector3(4,2,3),"radius":16.0,"strength":.45,"heat":.2})
 if not check(pulse.waves.size()==8 and pulse.counts.peak_targets<=12 and pulse.counts.dropped>=22,"wave queue/admission caps"):return
 var stamp:=Time.get_ticks_usec();var times:=[];var peak_dispatch:=0;var previous:=0
 for i in 210:
  await process_frame
  var now:=Time.get_ticks_usec();times.append((now-stamp)/1000.0);stamp=now
  var count:int=pulse.counts.dispatched
  peak_dispatch=maxi(peak_dispatch,count-previous);previous=count
 if not check(peak_dispatch<=1 and pulse.waves.is_empty() and pulse.fx.stats().peak<=2,"adaptive dispatch, expiry and visual cap"):return
 times.sort()
 print("WAVE_BUDGET modules=",w.pieces.size()," median_ms=",times[int(times.size()*.5)]," p95_ms=",times[int(times.size()*.95)]," max_ms=",times.back()," peak_dispatch=",peak_dispatch," stats=",pulse.stats()," fx=",pulse.fx.stats())
 w.queue_free()
 for i in 10:await process_frame
 print("PASS mass wave queue, quality dispatch and shared FX cap")
 quit()
