extends SceneTree
## Walks every route in skin-rooms.json, then breaks the stair and checks that
## upstairs is cut off. Pass kit folders after `--`.
const Assembly=preload("res://addons/mazat_structures/regional_building.gd")
const Walker=preload("res://addons/mazat_structures/town_walker.gd")
var camera:=Camera3D.new()
func _initialize()->void:call_deferred("run")
func check(ok:bool,message:String)->bool:
 if not ok:
  push_error("FAIL "+message);quit(1)
 return ok
func point(a:Array)->Vector3:return Vector3(a[0],a[1],a[2])
## Follow the waypoints on foot. Returns how many were reached.
func follow(route:Array)->int:
 var walker:=Walker.new()
 walker.player_input=false
 root.add_child(walker)
 walker.global_position=point(route[0])+Vector3.UP*.1
 var reached:=1
 for i in range(1,route.size()):
  var goal:=point(route[i])
  var arrived:=false
  for f in 300:
   var gap:=goal-walker.global_position
   if Vector2(gap.x,gap.z).length()<.12:
    arrived=absf(gap.y)<.45
    break
   var flat:=Vector3(gap.x,0,gap.z)
   walker.wish=flat.normalized()*minf(2.0,maxf(.5,flat.length()*6))
   await physics_frame
  if not arrived:break
  reached+=1
 walker.free()
 return reached
func run()->void:
 root.add_child(camera)
 var ground:=StaticBody3D.new();var shape:=CollisionShape3D.new();var plane:=BoxShape3D.new()
 plane.size=Vector3(60,1,60);shape.shape=plane;ground.add_child(shape);ground.position.y=-.5
 root.add_child(ground)
 var folders:=OS.get_cmdline_user_args()
 if not check(not folders.is_empty(),"Name at least one kit"):return
 for path in folders:
  var a:=Assembly.new()
  root.add_child(a)
  if not check(a.configure(path,"house_93",camera)==OK,path+" did not configure"):return
  var world:Node3D=a.worlds.main
  var plan:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(path+"/skin-rooms.json"))
  var bind:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(path+"/skin-binding.json"))
  var runtime:={}
  for rec in bind.pieces:runtime[rec.logical]=rec.runtime
  if not check(plan.revision==bind.revision,"Rooms belong to another revision"):return
  for portal in plan.portals:
   if portal.kind=="door" and not check(world.toggle_mechanism(runtime[portal.pieces[0]]),"Open "+portal.id):return
  for i in 150:await physics_frame
  for room in plan.rooms:
   var count:int=await follow(room.route)
   if not check(count==room.route.size(),"%s: %s stopped at waypoint %d of %d %s"%[path,room.id,count,room.route.size(),str(room.route[mini(count,room.route.size()-1)])]):return
  var stair:=""
  for s in plan.stairs:
   if s.kind=="stair":stair=runtime[s.piece]
  var full:float=world.health_map[stair]
  if not check(world.queue_surface_hit(stair,"rooms_check",world.pieces[stair].global_position,Vector3.UP,Vector3.DOWN*6,full*3),"Hit the stair"):return
  for i in 900:
   await physics_frame
   if world.health_map[stair]<=0 and world.active_event.is_empty() and world.pending.is_empty() and world.task<0:break
  if not check(world.health_map[stair]<=0,"Stair survived"):return
  for i in 120:await physics_frame
  for room in plan.rooms:
   if room.floor>0:
    var count:int=await follow(room.route)
    if not check(count<room.route.size(),"Reached "+room.id+" without a stair"):return
  a.free()
  print("PASS ",path," ",plan.rooms.size()," rooms walked, upstairs cut off without its stair")
 print("MAZAT ROOMS VERIFIED ",folders.size())
 quit(0)
