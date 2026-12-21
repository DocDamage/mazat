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
 for l in lines:
  var k:=randi()%l.size()
  if keep_away>0 and Vector2(l[k].x-q.x,l[k].z-q.z).length()<keep_away:continue
  line=l;index=k;direction=1 if randf()<.5 else -1
  global_position=town.global_transform*l[k]+Vector3.UP*.2
  velocity=Vector3.ZERO
  return true
 return false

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
