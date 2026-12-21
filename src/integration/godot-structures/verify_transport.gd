extends SceneTree
const World=preload("res://addons/mazat_structures/production_world.gd")
const Actor=preload("res://addons/mazat_structures/production_actor.gd")
var failed:=false
var assertions:=0
func _initialize()->void:call_deferred("run")
func check(condition:bool,description:String)->void:
 assertions+=1
 if not condition:
  failed=true
  push_error(description)

func fixture(kind:String)->Node3D:
 var w:=World.new()
 w.structure_key="transport_"+kind
 w.stress_enabled=false;w.fire_enabled=false;w.enable_gpu=false
 root.add_child(w)
 var folder:="res://construction/"+kind+"-modern-standard/"
 check(w.configure_supported(folder+"manifest.json",folder+"support.json",true)==OK,"configure "+kind)
 w.set_process(false)
 return w

func advance(w:Node3D,frames:int,actors:Array,budget:=10)->void:
 for i in frames:
  w.mechanisms.tick(1.0/30,w.pieces,w.health_map,budget,actors)
  check(w.mechanisms.last_updates<=budget,"frame callback limit")

func run()->void:
 var rider:=Actor.new()
 root.add_child(rider);rider.set_physics_process(false)
 var lift:=fixture("elevator")
 rider.global_position=Vector3(0,.93,0)
 check(lift.call_elevator("floor",1) and lift.call_elevator("side0",2),"queue two recognized stops")
 check(not lift.call_elevator("floor",3),"reject invalid stops")
 var g:Dictionary=lift.mechanisms.groups.lift
 advance(lift,10,[rider])
 check(rider.global_position.y>1.3 and rider.ride_grace>0,"on-board lift motion")
 var save:Dictionary=lift.save_supported()
 check(save.has("production"),"production archive")
 var saved:Variant=JSON.parse_string(JSON.stringify(save.production.mechanisms))
 check(lift.mechanisms.valid(saved),"queued saved state")
 var prior_y:=rider.global_position.y
 check(lift.emergency_stop("floor",true),"latch stop")
 advance(lift,10,[rider])
 check(is_equal_approx(prior_y,rider.global_position.y) and not lift.call_elevator("floor",0),"stop latches")
 check(lift.emergency_stop("floor",false),"reset")
 g.queue.clear()
 lift.mechanisms.restore(saved,lift.pieces,lift.health_map)
 check(g.queue==[2],"stop queue round trip")
 advance(lift,37,[rider])
 check(is_equal_approx(g.value,1.0) and is_equal_approx(rider.global_position.y,3.73),"first lift arrival")
 advance(lift,30,[rider])
 check(is_equal_approx(g.value,1.0) and g.dwell>0,"stop dwell")
 advance(lift,65,[rider])
 check(is_equal_approx(g.value,2.0) and is_equal_approx(rider.global_position.y,6.53),"queued lift arrival")
 var blocker:=Actor.new()
 root.add_child(blocker);blocker.set_physics_process(false)
 blocker.global_position=Vector3(0,4.79,0)
 lift.call_elevator("floor",0)
 advance(lift,60,[rider,blocker])
 check(g.blocked and rider.global_position.y>6.45,"no crushing on descent")
 blocker.global_position=Vector3.RIGHT*10
 advance(lift,12,[rider,blocker])
 check(not g.blocked and rider.global_position.y<6.1,"resume when clear")
 lift.health_map.side0=0
 prior_y=rider.global_position.y
 advance(lift,8,[rider])
 check(is_equal_approx(prior_y,rider.global_position.y),"broken car stops")
 saved[0][4]=[7]
 check(not lift.mechanisms.valid(saved),"bad stop rejected")
 lift.free()
 var escalator:=fixture("escalator")
 rider.global_position=Vector3(0,.96,0)
 check(escalator.toggle_mechanism("step0"),"start loop")
 var loop:Dictionary=escalator.mechanisms.groups.escalator
 for budget in [10,12,16]:
  var before:Array=loop.phases.duplicate()
  advance(escalator,3,[rider],budget)
  for i in loop.members.size():
   check(before[i]!=loop.phases[i],"every tread receives an update")
 blocker.global_position=Vector3(0,2.96,3.27)
 var stopped:float=loop.value
 advance(escalator,5,[rider,blocker])
 check(loop.blocked and is_equal_approx(stopped,loop.value),"occupied upper landing stops escalator")
 blocker.global_position=Vector3.RIGHT*10
 var conveyor_save:Array=escalator.mechanisms.save()
 var poses:=escalator.pieces.step0.position as Vector3
 advance(escalator,3,[])
 escalator.mechanisms.restore(conveyor_save,escalator.pieces,escalator.health_map)
 check(escalator.pieces.step0.position.is_equal_approx(poses),"restore staggered tread phases")
 advance(escalator,80,[rider])
 check(rider.global_position.z>=3.2 and is_equal_approx(rider.global_position.y,2.96),"dismount without following return")
 escalator.health_map.motor_base=0
 var previous:float=loop.value
 advance(escalator,10,[])
 check(previous==loop.value,"broken motor stops treads")
 escalator.free()
 var door:=fixture("door")
 rider.global_position=Vector3(0,.75,.22)
 door.toggle_mechanism("leaf0")
 advance(door,10,[rider])
 check(door.mechanisms.groups.door.blocked and door.mechanisms.groups.door.value==0,"hinge obstruction")
 rider.global_position=Vector3(2,.75,2)
 var debris:=RigidBody3D.new()
 root.add_child(debris);debris.global_position=Vector3(0,1.0,.09)
 door.secondary_director.body_activated(door,debris)
 advance(door,5,[rider])
 check(door.mechanisms.groups.door.value==0 and door.mechanisms.groups.door.blocked,"sweep includes physical fragments")
 door.secondary_director.body_released(debris)
 debris.free()
 advance(door,10,[rider])
 check(door.mechanisms.groups.door.value>0,"clear hinge")
 door.free()
 var platform:=fixture("platform")
 rider.global_position=Vector3(0,1.73,0)
 platform.call_elevator("deck",1)
 advance(platform,50,[rider])
 check(is_equal_approx(rider.global_position.y,3.13),"platform carry")
 check(not platform.call_elevator("deck",2),"platform stop range")
 platform.free();rider.free();blocker.free()
 if not failed:print("PASS transport: ",assertions," checks covering actors, interlocks, calls, dwell, obstruction, pose budgets, and persistence")
 quit(1 if failed else 0)
