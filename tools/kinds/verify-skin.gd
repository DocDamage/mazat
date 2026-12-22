extends SceneTree
const Assembly=preload("res://addons/mazat_structures/regional_building.gd")
const Toon=preload("res://addons/mazat_structures/apply_structure_toon.gd")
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
 var prior:={}
 for id in ["colonial","craftsman","medieval_european"]:
  var path:String="res://models/"+id
  var a:=Assembly.new()
  root.add_child(a)
  if not check(a.configure(path,"house_93",camera)==OK,id+" did not configure"):return
  var bind:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(path+"/skin-binding.json"))
  var actions:Array=bind.actions
  if not check(actions.size()==1 and actions[0].action=="toggle","Entrance binding"):return
  var world:Node3D=a.worlds.main
  var door:String=""
  for rec in bind.pieces:
   if rec.logical==actions[0].logical:door=rec.runtime
  if not check(world.mechanisms.by_piece.has(door),"Unbound door"):return
  if not prior.is_empty():
   if not check(a.restore_supported(prior)==ERR_INVALID_DATA,"Accepted changed structure"):return
  var pose:Transform3D=world.pieces[door].transform
  if not check(world.toggle_mechanism(door),"Toggle door"):return
  for i in 150:await physics_frame
  if not check(not world.pieces[door].transform.is_equal_approx(pose),"Stationary door"):return
  var walker:=Walker.new()
  walker.player_input=false
  root.add_child(walker)
  walker.global_position=Vector3(-3.1,0.45,-2.62)
  walker.wish=Vector3(0,0,2)
  for i in 360:
   await physics_frame
   if walker.global_position.z>2.52:break
  if not check(walker.global_position.y>2.94 and walker.is_on_floor(),"Upper floor unreachable "+str(walker.global_position)):return
  walker.free()
  var saved:Dictionary=a.save_supported()
  if not check(saved.get("ok",false),"Save failed"):return
  a.free()
  var fresh:=Assembly.new()
  root.add_child(fresh)
  if not check(fresh.configure(path,"house_93",camera)==OK,"Reopen failed"):return
  var count:=Toon.apply(fresh,Color(0.38,0.38,0.45),0.42,0.025)
  if not check(count>0 and fresh.restore_supported(saved)==OK,"Cosmetic restore"):return
  if not check(not fresh.worlds.main.pieces[door].transform.is_equal_approx(pose),"Lost door state"):return
  prior=saved
  fresh.free()
  print("PASS ",id," door, upper floor, save, toon surfaces ",count)
 print("MAZAT SKINS VERIFIED")
 quit(0)
