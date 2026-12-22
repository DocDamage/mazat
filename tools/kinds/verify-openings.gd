extends SceneTree
## Walks through kits built from reviewed openings. Pass kit folders after `--`:
## godot --headless --path LAB --script verify-openings.gd -- res://models/open_colonial
## Expects the control house, whose two entrances face each other at x = 0.
const Assembly=preload("res://addons/mazat_structures/regional_building.gd")
const Walker=preload("res://addons/mazat_structures/town_walker.gd")
var camera:=Camera3D.new()
func _initialize()->void:call_deferred("run")
func check(ok:bool,message:String)->bool:
 if not ok:
  push_error("FAIL "+message);quit(1)
 return ok
func walk(from:Vector3,direction:float,frames:int,limit:float)->Vector3:
 var walker:=Walker.new()
 walker.player_input=false
 root.add_child(walker)
 walker.global_position=from
 walker.wish=Vector3(0,0,direction*2)
 for i in frames:
  await physics_frame
  if (walker.global_position.z-limit)*direction>0:break
 var at:=walker.global_position
 walker.free()
 return at
func open(path:String)->Node3D:
 var a:=Assembly.new()
 root.add_child(a)
 return a if a.configure(path,"house_93",camera)==OK else null
func run()->void:
 root.add_child(camera)
 var ground:=StaticBody3D.new();var shape:=CollisionShape3D.new();var plane:=BoxShape3D.new()
 plane.size=Vector3(60,1,60);shape.shape=plane;ground.add_child(shape);ground.position.y=-.5
 root.add_child(ground)
 var folders:=OS.get_cmdline_user_args()
 if not check(not folders.is_empty(),"Name at least one kit"):return
 for path in folders:
  var a:=open(path)
  if not check(a!=null,path+" did not configure"):return
  var bind:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(path+"/skin-binding.json"))
  var world:Node3D=a.worlds.main
  var groups:={}
  for action in bind.actions:
   for rec in bind.pieces:
    if rec.logical==action.logical and not groups.has(action.group):groups[action.group]=rec.runtime
  if not check(groups.size()==2,"Expected two entrances"):return
  var stopped:=await walk(Vector3(0,.4,8),-1,420,-6)
  if not check(stopped.z>3.4,"Closed entrance let the walker through "+str(stopped)):return
  var before:={}
  for id in groups.values():
   before[id]=world.pieces[id].transform
   if not check(world.toggle_mechanism(id),"Toggle "+id):return
  for i in 150:await physics_frame
  for id in groups.values():
   if not check(not world.pieces[id].transform.is_equal_approx(before[id]),"Stationary door "+id):return
  var through:=await walk(Vector3(0,.4,8),-1,700,-6)
  if not check(through.z<-5.9 and absf(through.x)<.6,"Blocked on the way in and out "+str(through)):return
  var back:=await walk(Vector3(0,.4,-8),1,700,6)
  if not check(back.z>5.9,"Blocked on the way back "+str(back)):return
  var saved:Dictionary=a.save_supported()
  if not check(saved.get("ok",false),"Save failed"):return
  a.free()
  var fresh:=open(path)
  if not check(fresh!=null and fresh.restore_supported(saved)==OK,"Restore failed"):return
  for id in groups.values():
   if not check(not fresh.worlds.main.pieces[id].transform.is_equal_approx(before[id]),"Lost door state "+id):return
  fresh.free()
  print("PASS ",path," closed doors, both entrances, return walk, restore")
 print("MAZAT OPENINGS VERIFIED ",folders.size())
 quit(0)
