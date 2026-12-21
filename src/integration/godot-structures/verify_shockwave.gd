extends SceneTree
const World=preload("res://addons/mazat_structures/explosion_world.gd")
const Director=preload("res://addons/mazat_structures/secondary_director.gd")
const Model=preload("res://addons/mazat_structures/shockwave_model.gd")
func _initialize():call_deferred("run")
func check(ok:bool,msg:String)->bool:
 if not ok:push_error(msg);quit(1)
 return ok
func make_world(d:Node,key:String,x:float,profile:="res://support.json")->Node3D:
 var w:=World.new();w.structure_key=key;w.secondary_director=d;w.position=Vector3(x,1,0);w.repair_actor_mask=2;w.debris_mask=5;w.max_live_chunks=16;w.forced_quality=0;w.auto_scale=false;w.crack_visuals=false
 root.add_child(w)
 if w.configure_supported("res://manifest.json",profile,true)!=OK:push_error("configure "+key);quit(1)
 return w
func run():
 Engine.max_fps=60
 var d:=Director.new();d.max_global_physics=32;root.add_child(d)
 var center:=make_world(d,"center",0);var steel:=make_world(d,"steel",-3,"res://support-steel.json");var wood:=make_world(d,"wood",3,"res://support-wood.json");var far:=make_world(d,"far",20)
 await physics_frame
 var pulse:Node=center.shockwaves
 if not check(pulse==steel.shockwaves and pulse==wood.shockwaves and pulse==far.shockwaves,"shared region wave director"):return
 var e:={"id":"test_pulse","origin":Vector3(0,1,0),"radius":8.0,"strength":1.0,"heat":1.0}
 if not check(pulse.submit(e) and not pulse.submit(e),"admission/dedupe"):return
 var frames:=0;var times:=[];var stamp:=Time.get_ticks_usec()
 while (center.health_map.solid>0 or steel.health_map.solid>=120 or wood.health_map.solid>=120) and frames<600:
  await process_frame
  var now:=Time.get_ticks_usec();times.append((now-stamp)/1000.0);stamp=now;frames+=1
 if not check(center.health_map.solid==0 and steel.health_map.solid<120 and wood.health_map.solid<120 and far.health_map.solid==120,"cross structure damage "+str([center.health_map,steel.health_map,wood.health_map,far.health_map])):return
 if not check(steel.thermal.states.get("solid",{}).get("heat",0)>0 and steel.deformations.solid.plastic>0 and wood.thermal.states.get("solid",{}).get("heat",0)>0,"thermal and deformation coupling"):return
 if not check(center.field.records.size()>0 and pulse.fx.stats().bursts==1 and pulse.fx.stats().sounds==1,"fracture and pooled visual/audio"):return
 # Existing active debris should receive a velocity kick from a later pulse.
 for i in 12:await process_frame
 var pre:int=pulse.counts.body_kicks
 pulse.submit({"id":"followup","origin":Vector3(0,1,0),"radius":8.0,"strength":.5,"heat":0.0})
 for i in 40:await process_frame
 if not check(pulse.counts.body_kicks>pre,"existing rigid debris kick "+str(pulse.stats())):return
 times.sort()
 print("WAVE_CHAIN frames=",frames," median_ms=",times[int(times.size()*.5)]," p95_ms=",times[int(times.size()*.95)]," max_ms=",times.back()," hp=",[center.health_map.solid,steel.health_map.solid,wood.health_map.solid,far.health_map.solid]," metrics=",pulse.stats()," fx=",pulse.fx.stats()," center_fragments=",center.field.stats())
 print("PASS cross-structure shockwave, range exclusion, heat/strain, real fracture, pooled FX/audio and existing rigid debris impulse")
 for w in [center,steel,wood,far]:w.queue_free()
 await process_frame;d.queue_free()
 for i in 10:await process_frame
 quit()
