extends SceneTree
## Detailed kits: they stand on their own, the door opens, the upper floor can be
## reached, and ornament falls with the wall that carries it and only then.
## Usage: --script verify-details.gd -- res://models/detail_dutch ...
const Assembly=preload("res://addons/mazat_structures/regional_building.gd")
const Walker=preload("res://addons/mazat_structures/town_walker.gd")
var camera:=Camera3D.new()
func _initialize()->void:call_deferred("run")
func check(ok:bool,message:String)->bool:
 if not ok:
  push_error(message)
  quit(1)
 return ok
func assemble(path:String)->Node3D:
 var a:=Assembly.new()
 root.add_child(a)
 return a if a.configure(path,"house_93",camera)==OK else null
func lost(a:Node3D)->Dictionary:
 var out:={}
 for rid in a.worlds:
  for id in a.worlds[rid].pieces:
   if a.worlds[rid].health_map[id]<=0:out[rid+"/"+id]=true
 return out
func hurt(a:Node3D)->String:
 for rid in a.worlds:
  for id in a.worlds[rid].pieces:
   if a.worlds[rid].health_map[id]<a.worlds[rid].maximum[id]:return rid+"/"+id
 return ""
func quiet(a:Node3D)->void:
 var calm:=0
 for i in 3600:
  await physics_frame
  var busy:bool=a.reconcile
  for w in a.worlds.values():
   if not w.active_event.is_empty() or not w.pending.is_empty() or w.task>=0:busy=true
  calm=0 if busy else calm+1
  if calm>40:return
func save(a:Node3D)->Dictionary:
 var data:={}
 for i in 60:
  data=a.save_supported()
  if data.get("ok",false):return data
  for j in 15:await physics_frame
 return data
func run()->void:
 root.add_child(camera)
 var folders:=OS.get_cmdline_user_args()
 if not check(not folders.is_empty(),"Name at least one kit"):return
 for path in folders:
  var a:=assemble(path)
  if not check(a!=null,path+" did not configure"):return
  if not check(a.worlds.has("p0_roof"),path+" has no roof section"):return
  var bind:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(path+"/skin-binding.json"))
  var door:=""
  for rec in bind.pieces:
   if rec.logical==bind.actions[0].logical:door=rec.runtime
  var main:Node3D=a.worlds.main
  var pose:Transform3D=main.pieces[door].transform
  if not check(main.toggle_mechanism(door),path+" door"):return
  for i in 300:await physics_frame
  if not check(not main.pieces[door].transform.is_equal_approx(pose),path+" door is stuck"):return
  if not check(hurt(a)=="",path+" lost "+hurt(a)+" while standing"):return
  var walker:=Walker.new()
  walker.player_input=false
  root.add_child(walker)
  walker.global_position=Vector3(-3.1,0.45,-2.62)
  walker.wish=Vector3(0,0,2)
  for i in 360:
   await physics_frame
   if walker.global_position.z>2.52:break
  if not check(walker.global_position.y>2.94 and walker.is_on_floor(),path+" upper floor unreachable "+str(walker.global_position)):return
  walker.free()
  # Break the wall piece that is the only carrier of some ornament.
  var carriers:={}
  for rid in a.links:
   if not rid.contains("detail"):continue
   for id in a.links[rid]:
    var from:Array=a.links[rid][id]
    if from.size()==1 and from[0][0]=="main":
     var key:String=from[0][1]
     if not carriers.has(key):carriers[key]=[]
     carriers[key].append([rid,id])
  if not check(not carriers.is_empty(),path+" no ornament hangs on one wall piece"):return
  var hit:=""
  for key in carriers:
   if hit=="" or (key.contains("sill") and not hit.contains("sill")):hit=key
  if not check(main.queue_surface_hit(hit,"break_wall",main.pieces[hit].global_position,Vector3.UP,Vector3.FORWARD*8,main.maximum[hit]*4),path+" hit"):return
  await quiet(a)
  var gone:=lost(a)
  if not check(gone.has("main/"+hit),path+" wall piece survived"):return
  for pair in carriers[hit]:
   if not check(gone.has(pair[0]+"/"+pair[1]),path+" "+pair[1]+" hangs in the air"):return
  for rid in a.links:
   for id in a.links[rid]:
    if not check(gone.has(rid+"/"+id) or a.supported(rid,id),path+" "+id+" has no support left"):return
  var total:=0
  for w in a.worlds.values():total+=w.pieces.size()
  if not check(gone.size()<total*.5,path+" lost %d of %d pieces to one hit"%[gone.size(),total]):return
  var saved:Dictionary=await save(a)
  if not check(saved.get("ok",false),path+" save "+str(saved.get("reason",""))):return
  a.free()
  a=assemble(path)
  if not check(a!=null and a.restore_supported(saved)==OK,path+" reload"):return
  var back:=lost(a)
  if not check(back.size()==gone.size() and back.has_all(gone.keys()),path+" damage changed on reload"):return
  a.free()
  print("PASS ",path.get_file()," pieces ",total,", one wall hit took ",gone.size()," with ",carriers[hit].size()," carried directly")
 print("MAZAT DETAILS VERIFIED")
 quit(0)
