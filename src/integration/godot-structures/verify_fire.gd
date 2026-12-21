extends SceneTree
const World=preload("res://addons/mazat_structures/fire_world.gd")
const Thermal=preload("res://addons/mazat_structures/thermal_model.gd")
func _initialize():call_deferred("run")
func check(ok:bool,msg:String)->bool:
 if not ok:push_error(msg);quit(1)
 return ok
func spawn()->Node3D:
 var w:=World.new();w.structure_key="fire_test";w.repair_actor_mask=2;w.debris_mask=5;w.max_live_chunks=24;w.forced_quality=0;w.auto_scale=false
 root.add_child(w)
 if w.configure_supported("res://manifest.json","res://support.json",true)!=OK:push_error("configure");quit(1)
 return w
func run():
 Engine.max_fps=60
 var w:=spawn()
 await physics_frame
 if not check(w.expose_heat("wood"),"heat admit"):return
 var early:Dictionary=JSON.parse_string(JSON.stringify(w.save_supported()))
 w.queue_free()
 for i in 5:await process_frame
 w=spawn()
 if not check(w.restore_supported(early)==OK and w.thermal.states.wood.heat==1.0,"restore live heat"):return
 var peak_steel:=0.0;var peak_warp:=0.0;var seen_wood:=false;var seen_smoke:=false;var frames:=0;var timings:=[];var stamp:=Time.get_ticks_usec()
 while frames<1500:
  await process_frame
  var now:=Time.get_ticks_usec();timings.append((now-stamp)/1000.0);stamp=now;frames+=1
  var heat:Dictionary=w.thermal.states.get("steel",{})
  peak_steel=maxf(peak_steel,float(heat.get("heat",0.0)))
  if not check(not heat.get("burning",false),"steel must not burn"):return
  peak_warp=maxf(peak_warp,w.deformations.steel.buckle)
  seen_wood=seen_wood or w.thermal.states.get("wood",{}).get("burning",false)
  seen_smoke=seen_smoke or w.fire_visuals.stats().active>0
  if w.health_map.wood<=0 and w.health_map.stone<=0 and w.field.records.size()>0:break
 if not check(seen_wood and peak_steel>.1 and peak_warp>.01 and seen_smoke,"heat propagation/steel deformation/fire visuals"):return
 if not check(w.health_map.wood<=0 and w.health_map.stone<=0 and w.field.records.size()>0,"thermal collapse and fragments "+str(w.health_map)):return
 timings.sort()
 print("FIRE_CHAIN frames=",frames," median_ms=",timings[int(timings.size()*.5)]," p95_ms=",timings[int(timings.size()*.95)]," max_ms=",timings.back()," heat_steel=",peak_steel," steel_buckle=",peak_warp," health=",w.health_map," debris=",w.field.stats()," heat=",w.thermal.metrics)
 # Wait for world idle and turn off new stress updates before serializing.
 w.stress_enabled=false
 for i in 30:await process_frame
 # Secondary debris may still have an uncommitted contact after 30 frames.
 # Only retry the two documented busy replies. Keep the original snapshot
 # and restore assertions, and fail on timeouts or any other error.
 var snapshot:Dictionary=w.save_supported()
 var wait_count:=0
 while snapshot.get("ok",true)==false and wait_count<240:
  if not check(snapshot.get("reason","") in ["wait for secondary impacts","wait for adaptive transaction"],"unhandled save error "+str(snapshot)):return
  wait_count+=1
  await process_frame
  snapshot=w.save_supported()
 print("Fire save waited additional frames ",wait_count)
 var data:Dictionary=JSON.parse_string(JSON.stringify(snapshot))
 if not check(data.get("kind")=="structure-runtime-fire","save kind "+str(data.get("reason",""))):return
 w.queue_free()
 for i in 5:await process_frame
 var fresh:=spawn();fresh.stress_enabled=false
 if not check(fresh.restore_supported(data)==OK and fresh.health_map.wood==0 and fresh.field.records.size()>0,"restore collapsed fire state"):return
 fresh.queue_free()
 for i in 10:await process_frame
 print("PASS fire propagation, combustible differentiation, worker heat deformation and structural collapse, save/restore")
 quit()
