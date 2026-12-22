extends SceneTree
const Assembly=preload("res://addons/mazat_structures/regional_building.gd")
const Walker=preload("res://addons/mazat_structures/town_walker.gd")
var camera:=Camera3D.new()
func _initialize()->void:call_deferred("run")
func check(ok:bool,message:String)->bool:
 if not ok:
  push_error(message)
  quit(1)
 return ok
func run()->void:
 root.add_child(camera)
 for id in ["colonial","craftsman","medieval_european"]:
  var a:=Assembly.new()
  root.add_child(a)
  camera.global_position=Vector3(0,2,7)
  if not check(a.configure("res://models/"+id,"house_93",camera)==OK,id+" failed to load"):return
  var w:Node3D=a.worlds.main
  var paint:Node=w.get_node("PaintedFinish")
  var door:String="p0_f0_w1_door"
  if not check(paint.layers.has(door) and paint.layers[door].visible,id+" missing entry finish"):return
  if not check(paint.layers[door].get_parent()==w.pieces[door],"Detached door trim"):return
  camera.global_position=Vector3(90,30,80)
  paint.refresh()
  if not check(not paint.layers[door].visible,"Remote trim"):return
  camera.global_position=Vector3(0,2,7)
  var health:float=w.health_map[door]
  w.health_map[door]=health*0.8
  paint.refresh()
  if not check(not paint.layers[door].visible,"Damaged trim"):return
  w.health_map[door]=health
  paint.refresh()
  if not check(paint.layers[door].visible and w.toggle_mechanism(door),"Door did not open"):return
  for i in 160:await physics_frame
  var walker:=Walker.new()
  walker.player_input=false
  root.add_child(walker)
  walker.global_position=Vector3(2 if id=="colonial" else 0,0.42,6.33 if id=="craftsman" else 4.33)
  walker.wish=Vector3(0,0,-1.7)
  for i in 230:
   await physics_frame
   if walker.global_position.z<2.95:break
  var p:=walker.global_position
  if not check(p.z<2.95 and p.y>0.15 and walker.is_on_floor(),id+" entry blocked at "+str(p)):return
  print("PASS ",id," entry ",p," appearance count ",paint.layers.size()," range and health gates")
  walker.free()
  a.free()
 print("MAZAT FINISH VERIFIED")
 quit(0)
