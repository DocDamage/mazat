extends SceneTree
# Run from the exported identity project with --headless --fixed-fps 60.
const Assembly=preload("res://addons/mazat_structures/regional_building.gd")
const Walker=preload("res://addons/mazat_structures/town_walker.gd")
# Distances in metres at the midpoints of consecutive fitted slab edges.
const ROUTES={"walkL":[[-7.8303,-1.3713],[-6.7448,-0.8544],[-5.6356,0.4493],[-3.1106,5.6305],[6.673,18.2533]],"walkR":[[-14.2117,-15.0567],[-9.717,-11.3678],[-4.8078,-7.1474],[1.099,-0.4931],[15.369,5.9087]],"road":[[-11.021,-8.214],[-8.2309,-6.1111],[-5.2217,-3.3491],[-1.0058,2.5687],[11.021,12.081]],"lane":[[3.4318,-3.6279],[1.7238,-4.2729],[0.3574,-3.6092],[-0.852,-2.4775],[-2.6088,-0.0961],[-3.2982,0.9583],[-3.6496,1.7391],[-3.8032,2.6909],[-3.7252,3.745],[-2.2862,4.7672],[-1.2712,4.4939],[-0.4375,4.0582],[0.2261,3.4726],[1.0328,2.4486],[2.7115,-0.0109],[3.3644,-1.1476],[3.5987,-1.8894],[3.627,-2.808],[3.4318,-3.6279]],"path":[[-12.453,5.95],[-4.6473,2.2204],[3.1585,-1.5091],[10.9642,-5.2387],[12.1221,-4.3335],[10.017,5.95]]}
var camera:=Camera3D.new()
func _initialize()->void:call_deferred("run")
func at(pair:Array)->Vector3:
 return Vector3(pair[0],0,pair[1])
func follow(label:String,targets:Array,mode:String)->bool:
 var w:=Walker.new()
 w.player_input=false
 root.add_child(w)
 w.global_position=targets.front()+Vector3.UP*.68
 for i in 37:await physics_frame
 var ok:=w.is_on_floor()
 var peak:=w.global_position.y
 for i in range(1,targets.size()):
  var dest:Vector3=targets[i]
  var budget:=480+int(60*w.global_position.distance_to(dest))
  var arrived:=false
  for tick in budget:
   var delta:Vector3=dest-w.global_position
   delta.y=0
   if delta.length()<.052:
    arrived=true
    break
   if w.global_position.y<-.2:break
   w.wish=delta.normalized()*minf(1.58,delta.length()*8)
   await physics_frame
   peak=maxf(peak,w.global_position.y)
  ok=ok and arrived and (mode=="exit" or w.is_on_floor())
  if not ok:break
 if mode=="loft":ok=ok and w.global_position.y>2.89 and w.global_position.y<3.02
 var state:=[w.global_position,peak]
 w.free()
 print("PASS " if ok else "FAIL ",label," ",mode," end ",state[0]," peak ",state[1])
 return ok
func run()->void:
 root.add_child(camera)
 camera.global_position=Vector3(0,4,4)
 var total:=0
 for id in ["courtyard_house","retail_wing","retail_strip","queen","court","landing"]:
  var a:=Assembly.new()
  root.add_child(a)
  if a.configure("res://models/"+id,"walk_"+id,camera)!=OK:
   push_error(id)
   quit(1)
   return
  for i in 6:await physics_frame
  var ok:=true
  if id in ["queen","court","landing"]:
   var layers:Array=["walkL","walkR","road"] if id=="queen" else ["lane"] if id=="court" else ["path"]
   for layer in layers:
    var path:Array=[]
    for point in ROUTES[layer]:path.append(at(point))
    if layer!="lane":
     path[0]=path[0].move_toward(path[1],.43)
     path[-1]=path[-1].move_toward(path[-2],.43)
    if not await follow(id+" "+layer,path,"cross"):ok=false
    total+=1
  else:
   var w:Node3D=a.worlds.main
   var door:Node3D=w.pieces["p0_parcel_leaf"]
   var center:=door.global_position
   center.y=0
   var u:Vector3
   if id=="courtyard_house":u=Vector3(-13.5,0,20.3).normalized()
   elif id=="retail_wing":u=Vector3(5.7,0,-8.5).normalized()
   else:u=Vector3(6,0,-8.9).normalized()
   if not w.toggle_mechanism("p0_parcel_leaf"):
    push_error(id+" cannot toggle door")
    quit(1)
    return
   for i in 150:await physics_frame
   if not await follow(id,[center+u*.88,center-u*.24],"exit"):ok=false
   total+=1
   if id!="courtyard_house":
    var ramp:Node3D=w.pieces["p0_loft_ramp"]
    var mid:=ramp.global_position
    mid.y=0
    if not await follow(id,[mid-u*2.54,mid+u*2.77],"loft"):ok=false
    total+=1
  a.free()
  if not ok:
   quit(1)
   return
 print("MAZAT WALKS VERIFIED ",total)
 quit(0)
