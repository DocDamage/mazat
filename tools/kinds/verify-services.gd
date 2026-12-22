extends "res://verify-rooms.gd"
## Furnished kits: every seat and fixture can be stood at, a blocked entrance is
## felt, and power survives loss, damage, saving, reloading and repair.
func read(path:String,name:String)->Dictionary:return JSON.parse_string(FileAccess.get_file_as_string(path+"/"+name))
func assemble(path:String)->Node3D:
 var a:=Assembly.new()
 root.add_child(a)
 return a if a.configure(path,"house_93",camera)==OK else null
func quiet(a:Node3D)->void:
 for i in 1200:
  await process_frame
  var busy:=false
  for w in a.worlds.values():
   if not w.active_event.is_empty() or not w.pending.is_empty() or w.task>=0:busy=true
  if not busy and i>20:return
## The runtime refuses to save while debris is still falling, so try again.
func settle_and_save(a:Node3D)->Dictionary:
 var data:={}
 for i in 60:
  data=a.save_supported()
  if data.get("ok",false):return data
  for j in 15:await physics_frame
 return data
func floor_zone(a:Node3D,level:int)->Dictionary:return a.network.zones["p0_home_%d"%level]
func state(a:Node3D)->String:
 var text:=""
 for z in a.network.zones.values():
  text+="%s powered %s lit %s pressure %.2f depth %.2f tripped %s;"%[z.key,z.powered,z.lit,z.pressure,z.depth,z.tripped]
 for rid in a.worlds:
  for id in a.worlds[rid].pieces:
   if a.worlds[rid].health_map[id]<a.worlds[rid].maximum[id]:text+=" "+id
 return text
func all_on(a:Node3D)->bool:
 for z in a.network.zones.values():
  if not z.powered or not z.lit or z.pressure<=0:return false
 return true
func run()->void:
 root.add_child(camera)
 var ground:=StaticBody3D.new();var shape:=CollisionShape3D.new();var plane:=BoxShape3D.new()
 plane.size=Vector3(60,1,60);shape.shape=plane;ground.add_child(shape);ground.position.y=-.5
 root.add_child(ground)
 var folders:=OS.get_cmdline_user_args()
 if not check(not folders.is_empty(),"Name at least one kit"):return
 for path in folders:
  var a:=assemble(path)
  if not check(a!=null,path+" did not configure"):return
  var rooms:=read(path,"skin-rooms.json")
  var services:=read(path,"skin-services.json")
  var bind:=read(path,"skin-binding.json")
  if not check(services.revision==bind.revision and rooms.revision==bind.revision,"Services belong to another revision"):return
  var where:={}
  for rec in bind.pieces:where[rec.logical]=rec
  for portal in rooms.portals:
   if portal.kind=="door" and not check(a.worlds.main.toggle_mechanism(where[portal.pieces[0]].runtime),"Open "+portal.id):return
  for i in 150:await physics_frame
  # Stand where each fixture and seat is used.
  var body:=PhysicsShapeQueryParameters3D.new();var capsule:=CapsuleShape3D.new()
  capsule.radius=.28;capsule.height=1.6;body.shape=capsule;body.collision_mask=1|4
  var stands:=0
  for f in services.fixtures:
   var spots:=[] if f.stand==null else [f.stand]
   for seat in f.seats:spots.append(seat.stand)
   for at in spots:
    body.transform=Transform3D(Basis(),point(at)+Vector3.UP*.88)
    var hit:Array=root.get_world_3d().direct_space_state.intersect_shape(body,1)
    if not check(hit.is_empty(),"%s: no space at %s %s %s"%[path,f.id,str(at),str(hit[0].collider.get_parent().name) if not hit.is_empty() else ""]):return
    stands+=1
  for room in rooms.rooms:
   var count:int=await follow(room.route)
   if not check(count==room.route.size(),"%s: %s stopped at waypoint %d of %d %s"%[path,room.name,count,room.route.size(),str(room.route[mini(count,room.route.size()-1)])]):return
  # A crate in the entrance stops the same walk.
  var crate:=StaticBody3D.new();var side:=CollisionShape3D.new();var box:=BoxShape3D.new()
  var gate:Vector3=point(rooms.rooms[0].route[2])
  box.size=Vector3(1.6,1.6,1.6);side.shape=box;crate.add_child(side);root.add_child(crate);crate.global_position=gate+Vector3.UP*.9
  await physics_frame
  var stopped:int=await follow(rooms.rooms[0].route)
  crate.free()
  if not check(stopped<rooms.rooms[0].route.size(),"Walked through a blocked entrance"):return
  await process_frame
  var low:=floor_zone(a,0)
  if not check(all_on(a),"Services did not start "+state(a)):return
  if not check(a.network.command(low.key,"main") and not low.lit and not low.loadOn and not floor_zone(a,1).lit,"Power loss"):return
  if not check(a.network.command(low.key,"backup") and all_on(a),"Battery"):return
  a.network.command(low.key,"backup");a.network.command(low.key,"main")
  # Cut the wire behind one named appliance.
  var piece:={}
  for c in services.connections:
   if c.kind=="power" and c.floor==0 and c.to.ends_with("_fridge"):piece=where[c.pieces[-1]]
  if not check(not piece.is_empty(),"No fridge connection"):return
  var w:Node3D=a.worlds[piece.section]
  if not check(w.queue_surface_hit(piece.runtime,"cut_wire",w.pieces[piece.runtime].global_position,Vector3.BACK,Vector3.FORWARD*4,w.maximum[piece.runtime]*4),"Hit the wire"):return
  await quiet(a)
  for i in 30:await process_frame
  if not check(w.health_map[piece.runtime]<=0 and low.tripped and not low.lit and not floor_zone(a,1).powered,"A cut wire trips the breaker"):return
  if not check(not a.network.command(low.key,"reset"),"Breaker reset on a cut wire"):return
  await quiet(a)
  var saved:Dictionary=await settle_and_save(a)
  if not check(saved.get("ok",false),"Save "+str(saved.get("reason",""))):return
  a.free()
  a=assemble(path)
  if not check(a!=null and a.restore_supported(saved)==OK,"Reload with damage"):return
  low=floor_zone(a,0);w=a.worlds[piece.section]
  if not check(low.tripped and not low.lit and w.health_map[piece.runtime]<=0,"Damage was lost on reload"):return
  if not check(w.queue_event({"eventId":"mend_wire","operations":[{"id":piece.runtime,"amount":w.maximum[piece.runtime]}]},true),"Queue a repair"):return
  await quiet(a)
  if not check(w.health_map[piece.runtime]>=w.maximum[piece.runtime] and a.network.command(low.key,"reset"),"Repair and reset"):return
  if not check(all_on(a),"Service did not return after repair"):return
  saved=await settle_and_save(a)
  a.free()
  a=assemble(path)
  if not check(saved.get("ok",false) and a!=null and a.restore_supported(saved)==OK and all_on(a),"Restored service did not survive a reload"):return
  a.free()
  print("PASS ",path," ",rooms.rooms.size()," rooms, ",stands," stands, power cut, repaired and reloaded")
 print("MAZAT SERVICES VERIFIED ",folders.size())
 quit(0)
