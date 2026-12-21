extends SceneTree
const World=preload("res://addons/mazat_structures/effects_world.gd")
const Director=preload("res://addons/mazat_structures/secondary_director.gd")
const Profile=preload("res://addons/mazat_structures/destruction_fx_profile.gd")
const AudioBank=preload("res://addons/mazat_structures/destruction_audio_bank.gd")
func _initialize():call_deferred("run")
func check(ok:bool,msg:String)->bool:
 if not ok:push_error(msg);quit(1)
 return ok
func make_world(d:Node,key:String,y:float)->Node3D:
 var w:=World.new();w.structure_key=key;w.secondary_director=d;w.position=Vector3(0,y,0)
 w.repair_actor_mask=2;w.debris_mask=5;w.forced_quality=0;w.max_live_chunks=16;w.stress_enabled=false;w.crack_visuals=false
 root.add_child(w)
 if w.configure_supported("res://manifest.json","res://support.json",true)!=OK:push_error("configure");quit(1)
 return w
func run():
 Engine.max_fps=60
 for kind in AudioBank.BANK:
  if not check(AudioBank.BANK[kind].size()==3 and AudioBank.BANK[kind][0].get_length()>.4,"audio assets"):return
 if not check(Profile.channels("steel",.9,true,false)[0][0]=="sparks" and Profile.channels("steel",.9,true,true)[0][0]!="sparks","material sparks / internal exclusion"):return
 var d:=Director.new();d.max_global_physics=24;root.add_child(d)
 var top:=make_world(d,"top",8.5);var middle:=make_world(d,"middle",4.5);var bottom:=make_world(d,"bottom",1.0)
 var fx:Node3D=top.destruction_effects
 if not check(fx==middle.destruction_effects and fx==bottom.destruction_effects,"shared effect pool"):return
 fx.forced_quality=0
 await physics_frame
 var id:String=top.pieces.keys()[0]
 top.queue_surface_hit(id,"start",Vector3(0,8.5,1),Vector3.BACK,Vector3.ZERO,999)
 var frames:=0;var timings:=[];var stamp:=Time.get_ticks_usec()
 while (bottom.health_map[id]>0 or fx.counts.accepted<3) and frames<1200:
  await process_frame
  var now:=Time.get_ticks_usec();timings.append((now-stamp)/1000.0);stamp=now;frames+=1
 if not check(bottom.health_map[id]==0 and fx.counts.accepted>=3,"real chain effect admission "+str(fx.stats())):return
 for i in 8:await process_frame
 if not check(fx.counts.bursts>=3 and fx.counts.sounds>=1 and fx.counts.peak_particles<=768 and fx.counts.peak_voices<=12,"real chain effects "+str(fx.stats())):return
 timings.sort()
 print("FX_CHAIN frames=",frames," median_ms=",timings[int(timings.size()*.5)]," p95_ms=",timings[int(timings.size()*.95)]," max_ms=",timings.back()," stats=",fx.stats()," secondary=",d.stats())
 # Duplicate committed event and repair do not emit effects.
 var accepted:int=fx.counts.accepted
 if not check(top.queue_event({"eventId":"start","operations":[{"id":id,"amount":999}]}),"duplicate submit"):return
 await top.transaction_completed
 if not check(fx.counts.accepted==accepted,"duplicate effects"):return
 # Settle all existing effects, then simulate a large burst of impact requests.
 for i in 230:await process_frame
 fx.forced_quality=3
 for i in 120:
  fx.submit({"world":"test","piece":str(i),"point":Vector3(0,2,0),"normal":Vector3.UP,"kind":"concrete","damage":1.0,"broken":true,"internal":false})
 if not check(fx.pending.size()==64,"queue cap"):return
 var particles:=0;var emitters:=0;var voices:=0
 for i in 60:
  await process_frame
  particles=maxi(particles,fx.active_particles());emitters=maxi(emitters,fx.active_emitters())
  var n:=0
  for voice in fx.voices:
   if voice.playing:n+=1
  voices=maxi(voices,n)
 if not check(particles<=112 and emitters<=6 and voices<=3 and fx.pending.is_empty(),"adaptive pressure cap"):return
 print("FX_STORM requests=120 peak_particles=",particles," peak_emitters=",emitters," peak_voices=",voices," stats=",fx.stats())
 print("PASS committed damage effects, three-world cascade, shared FX pool, duplicate gate, material channels, audio assets and pressure caps")
 for w in [top,middle,bottom]:w.queue_free()
 await process_frame;d.queue_free()
 for i in 10:await process_frame
 quit()
