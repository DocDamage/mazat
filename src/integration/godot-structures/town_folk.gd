extends "res://addons/mazat_structures/town_walker.gd"
## A townsperson: walks the sidewalks, paths and crosswalks of loaded tiles,
## turning onto a connecting walk at each end or back the way it came.
var line:=PackedVector3Array()
var index:=0
var direction:=1
var pace:=1.3

func _init()->void:
 player_input=false

func _ready()->void:
 super._ready()
 pace=randf_range(1.0,1.6)

## Start on a random walk near a point. False when no tile near it is ready.
func place_near(at:Vector3,reach:=60.0,keep_away:=0.0)->bool:
 var lines:Array=town.walk_lines(at,reach)
 lines.shuffle()
 var q:Vector3=town.to_local(at)
 # Prefer a clear first leg over spawning at the end of a clipped path.
 var best:=0.0
 var start:=Vector3.ZERO
 for l:PackedVector3Array in lines:
  var step:int=1 if randf()<.5 else -1
  for d:int in [step,-step]:
   for i in range(l.size()-1):
    var k:int=i if d>0 else i+1
    var target:=l[k+d]
    var length:=l[k].distance_to(target)
    if length<0.4:continue
    var point:=l[k].move_toward(target,minf(3.5,length*0.28))
    var distance:=Vector2(point.x-q.x,point.z-q.z).length()
    if distance<keep_away or distance>reach:continue
    var run:=point.distance_to(target)
    if run<=best:continue
    # Test the same body and collision mask used by the walker.
    var pose:=global_transform
    var world:Vector3=town.to_global(point)
    var ray:=PhysicsRayQueryParameters3D.create(world+Vector3.UP,world-Vector3.UP*1.5,1)
    var hit:=get_world_3d().direct_space_state.intersect_ray(ray)
    if hit.is_empty() or hit.normal.y<0.75 or absf(hit.position.y-world.y)>0.65:continue
    pose.origin=hit.position+Vector3.UP*0.045
    var travel:Vector3=town.to_global(point.move_toward(target,7.0))-town.to_global(point)
    if test_move(pose,travel):continue
    best=run;start=pose.origin;line=l;index=k+d;direction=d
    if best>=7.0:break
   if best>=7.0:break
  if best>=7.0:break
 if best<=0.0:return false
 global_position=start
 velocity=Vector3.ZERO
 return true

func _physics_process(dt:float)->void:
 wish=Vector3.ZERO;wants_jump=false
 if line.size()>=2 and is_instance_valid(town):
  var target:Vector3=town.global_transform*line[index]
  var to:=Vector3(target.x-global_position.x,0,target.z-global_position.z)
  if to.length()<.4:advance()
  else:wish=to.normalized()*pace
 super._physics_process(dt)

func advance()->void:
 var next:=index+direction
 if next>=0 and next<line.size():index=next;return
 var turn:Array=town.continue_walk(town.global_transform*line[index],line)
 if turn.is_empty():direction=-direction;index=clampi(index+direction,0,line.size()-1)
 else:line=turn[0];index=turn[1];direction=turn[2]
