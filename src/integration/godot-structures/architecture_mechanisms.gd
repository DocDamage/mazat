extends RefCounted
# All transforms are expressed in the host world's local axes. The production
# world admits at most one time slice per render frame after worker commits.
const DWELL := 1.5
const MAX_QUEUE := 8
const TREAD_SPEED := .16
var groups:Dictionary = {}
var by_piece:Dictionary = {}
var panels:Dictionary = {}
var clock := 0.0
var cursor := 0
var last_updates := 0
var peak_updates := 0

func vec(a:Array)->Vector3:
 return Vector3(a[0],a[1],a[2])

func finite_number(n:Variant)->bool:
 return (n is float or n is int) and is_finite(n)

func vector_ok(a:Variant)->bool:
 return a is Array and a.size()==3 and a.all(finite_number)

func setup(rows:Array,pieces:Dictionary)->bool:
 groups.clear()
 by_piece.clear()
 panels.clear()
 clock=0;cursor=0
 for m in rows:
  if not m is Dictionary or not m.get("id") is String or not pieces.has(m.id) or by_piece.has(m.id):return false
  if not m.get("kind") in ["hinge","slide","loop"] or not m.get("group") is String:return false
  if not vector_ok(m.get("axis")) or not is_equal_approx(vec(m.axis).length(),1.0) or not vector_ok(m.get("pivot")):return false
  if not finite_number(m.get("amount")) or absf(m.amount)>8:return false
  if m.kind=="loop" and (m.amount<=0 or not finite_number(m.get("phase")) or m.phase<0 or m.phase>=1 or not vector_ok(m.get("forward",[0,0,1]))):return false
  var key:String=m.group
  if not groups.has(key):
   groups[key]={"powered":true,"members":[],"value":0.0,"target":0,"locked":false,"kind":m.kind,"queue":[],"dwell":0.0,"emergency":false,"blocked":false,"broken":false,"cursor":0,"phases":[],"supports":[],"floor":null,"max_stop":1,"debt":0.0,"gates":[],"drive":"","stop":-1,"sensor":m.get("automatic",0.0),"occupied":false}
  var g:Dictionary=groups[key]
  if g.kind!=m.kind:return false
  if not finite_number(g.sensor) or g.sensor<0 or g.sensor>12:return false
  var p:Node3D=pieces[m.id]
  var row:Dictionary=m.duplicate()
  row.base=p.position;row.rotation=p.quaternion
  row.half=vec(p.states.intact.colliders[0].size)*.5
  row.direction=vec(m.axis);row.origin=vec(m.pivot)
  row.forward_dir=vec(m.get("forward",[0,0,1]))
  g.members.append(row);by_piece[m.id]=g
  p.set_meta("mechanism_moving",true)
  if m.kind=="loop":g.phases.append(0.0)
  if m.kind=="slide" and (m.id=="floor" or m.id.ends_with("_floor") or m.id=="deck" or m.id.ends_with("_deck")):
   g.floor=row
   if m.id.ends_with("floor"):g.max_stop=2
  var prefix:String=m.id.left(m.id.find("_")+1) if m.id.begins_with("p") and m.id.contains("_") else ""
  if key.ends_with("escalator"):prefix=key.trim_suffix("escalator")
  if key.ends_with("lift"):prefix=key.trim_suffix("lift")
  if m.get("drive",false) and not g.supports.has(prefix+"motor"):
   for item in ["motor","upper_comb","entry_comb"]:g.supports.append(prefix+item)
  if key==prefix+"rotor" and pieces.has(prefix+"spindle") and not g.supports.has(prefix+"spindle"):g.supports.append(prefix+"spindle")
  if g.sensor>0 and pieces.has(prefix+"sensor") and not g.supports.has(prefix+"sensor"):g.supports.append(prefix+"sensor")
  for support in ["jambL","jambR","jambT","motor_base","rail0","rail2","skirt0","skirt2","base","housing","leg0","leg1","leg2","leg3"]:
   var id:String=prefix+support
   if pieces.has(id) and not g.supports.has(id):g.supports.append(id)
 for g in groups.values():
  if g.kind!="loop" and g.members.size()>10:return false
  if g.kind=="loop":g.members.sort_custom(func(a,b):return a.phase<b.phase)
  if g.floor!=null and g.floor.get("lift",false):
   var stops:Variant=g.floor.get("stops")
   var tall:bool=g.floor.get("tall",false)
   if not finite_number(stops) or stops!=floor(stops):return false
   if stops<(5 if tall else 2) or stops>(20 if tall else 4):return false
   g.max_stop=int(stops)-1
   var prefix:String=g.floor.id.trim_suffix("floor")
   for item in ["guide0","guide2","cable0","cable2","drive_beam","traction_drive"]:
    if not pieces.has(prefix+item):return false
    g.supports.append(prefix+item)
   if tall:g.supports.append_array([prefix+"jambL",prefix+"jambR"])
   for i in range(int(stops)):
    var key:String=prefix+"landing_"+str(i)
    var gate:Dictionary=groups.get(key,{})
    var panel:String=prefix+"call"+str(i)
    if gate.is_empty() or gate.members.size()!=2 or not pieces.has(panel):return false
    gate.drive=g.floor.group;gate.stop=i;g.gates.append(key)
    panels[panel]=i;by_piece[panel]=g
    for leaf in gate.members:
     if leaf.get("landing",-1)!=i:return false
     g.supports.append(leaf.id)
    if not tall:
     for side in ["_0","_2"]:g.supports.append(prefix+"post"+str(i)+side)
    var slab:String=prefix+"landing"+str(i)
    if pieces.has(slab):g.supports.append(slab)
 return true

func drive_for(g:Dictionary)->Dictionary:
 return g if g.is_empty() or g.drive=="" else groups[g.drive]

func at_open_landing(id:String)->bool:
 var g:Dictionary=drive_for(by_piece.get(id,{}))
 if g.is_empty() or g.broken or g.floor==null or not is_equal_approx(g.value,g.target):return false
 if g.gates.is_empty():return true
 return is_equal_approx(groups[g.gates[g.target]].value,1.0)

func toggle(id:String,lock_it:=false)->bool:
 var g:Dictionary=drive_for(by_piece.get(id,{}))
 if g.is_empty():return false
 if lock_it:g.locked=not g.locked;return true
 if not g.powered or g.locked or g.emergency:return false
 if panels.has(id):return call_stop(id,panels[id])
 if by_piece[id].stop>=0:return call_stop(id,by_piece[id].stop)
 if g.floor!=null:return call_stop(id,1 if g.target==0 else 0)
 g.target=1-g.target
 return true

func queue_limit(g:Dictionary)->int:
 return int(g.max_stop)+1 if g.floor!=null and g.floor.get("tall",false) else MAX_QUEUE

func call_stop(id:String,stop:int)->bool:
 var g:Dictionary=drive_for(by_piece.get(id,{}))
 if g.is_empty() or not g.powered or g.floor==null or stop<0 or stop>g.max_stop or g.locked or g.emergency:return false
 if g.target==stop or stop in g.queue:return true
 if g.dwell<=0 and g.queue.is_empty() and is_equal_approx(g.value,g.target):
  g.target=stop
 elif g.queue.size()<queue_limit(g):g.queue.append(stop)
 else:return false
 return true

func emergency_stop(id:String,enabled:bool)->bool:
 var g:Dictionary=drive_for(by_piece.get(id,{}))
 if g.is_empty():return false
 g.emergency=enabled
 return true

func running(g:Dictionary)->bool:
 var drive:=drive_for(g)
 if not drive.powered or drive.locked or drive.emergency:return false
 if g.sensor>0:return true
 if g.stop>=0:
  var state:=1.0 if is_equal_approx(drive.value,g.stop) and drive.target==g.stop else 0.0
  return not is_equal_approx(g.value,state)
 if g.kind=="loop":return g.target==1
 return not is_equal_approx(g.value,g.target) or not g.queue.is_empty() or g.dwell>0.0

func has_work()->bool:
 for g in groups.values():
  if running(g):return true
 return false

func route(u:float)->Vector2:
 var k:=u*24.0
 if k<10:return Vector2(k*.2,k*.28)
 if k<12:return Vector2(2-(k-10)*.3,2.8)
 if k<22:return Vector2(1.4-(k-12)*.2,2.8-(k-12)*.28)
 return Vector2(-.6+(k-22)*.3,0)

func pose(m:Dictionary,t:float)->Transform3D:
 var pos:Vector3=m.base
 var q:Quaternion=m.rotation
 match m.kind:
  "hinge":
   var h:=Quaternion(m.direction,t*m.amount)
   pos=m.origin+h*(pos-m.origin);q=h*q
  "slide":pos+=m.direction*t*m.amount
  "loop":
   var delta:=route(fposmod(m.phase+t,1.0))-route(m.phase)
   pos+=m.direction*delta.x*m.amount+m.forward_dir*delta.y*m.amount
 return Transform3D(Basis(q),pos)

func apply(m:Dictionary,t:float,pieces:Dictionary)->void:
 var p:Node3D=pieces[m.id]
 p.transform=pose(m,t)
 var world:Node=p.get_parent()
 if world.get("shockwaves")!=null:world.shockwaves.refresh_piece(world,m.id)

func rider_delta(actor:Node3D,delta:Vector3)->void:
 actor.global_position+=delta
 if actor is CharacterBody3D:actor.velocity.y=0.0
 if actor.has_method("on_mazat_ride"):actor.on_mazat_ride(delta)

# The actor's centre is the origin, unless its host supplies a different
# foot offset. Movement is committed for every rider only after a clear sweep.
func check_riders(g:Dictionary,next:float,world:Node3D,actors:Array,riders:Array)->bool:
 if g.kind=="loop" and not actors.is_empty():
  var first:Dictionary=g.members[0]
  var landing:Vector3=first.base+Vector3.UP*(first.half.y+2.0*first.amount)+first.forward_dir*(3.27*first.amount)
  for passenger in actors:
   if not is_instance_valid(passenger) or not passenger is Node3D:continue
   var location:Vector3=world.to_local(passenger.global_position)-Vector3.UP*float(passenger.get_meta("mazat_foot_offset",.75))
   if (location-landing).dot(first.forward_dir)>-.45*first.amount and location.distance_squared_to(landing)<.26:return false
 for actor in actors:
  if not is_instance_valid(actor) or not actor is Node3D or actor.is_queued_for_deletion():continue
  var centre:Vector3=world.to_local(actor.global_position)
  var offset:float=actor.get_meta("mazat_foot_offset",.75)
  var radius:float=actor.get_meta("mazat_radius",.25)
  var feet:=centre-Vector3.UP*offset
  var height:float=actor.get_meta("mazat_height",1.5)
  if g.kind=="loop":
   var m:Dictionary=g.members[0]
   var start:Vector3=m.base+Vector3.UP*m.half.y
   var along:float=(feet-start).dot(m.forward_dir)/m.amount
   var lateral:float=absf((feet-start).dot(Vector3.UP.cross(m.forward_dir)))
   if lateral>m.half.x-radius or along<-.14 or along>=2.8:continue
   var track_y:float=start.y+clampf(along/2.8,0,1)*2*m.amount
   if absf(feet.y-track_y)>.24*m.amount:continue
   var travel:=fposmod(next-g.value,1.0)*24*.28
   var advance:=minf(2.8-along,travel)
   var end_y:float=start.y+clampf((along+advance)/2.8,0,1)*2*m.amount
   if along+travel>=2.8:advance+=.47
   riders.append([actor,m.forward_dir*advance*m.amount+Vector3.UP*(end_y-feet.y)])
   continue
  if g.floor!=null:
   var floor_row:Dictionary=g.floor
   var floor_pose:=pose(floor_row,g.value)
   var local:=floor_pose.affine_inverse()*feet
   var half:Vector3=floor_row.half
   if absf(local.x)>half.x+radius or absf(local.z)>half.z+radius:continue
   var rise:float=(next-g.value)*floor_row.amount
   if absf(local.y-half.y)<.13:
    var width:float=half.x-(.18*floor_row.amount/2.8 if floor_row.id.ends_with("floor") else .1*floor_row.amount/1.4)
    var depth:float=half.z-(.18*floor_row.amount/2.8 if floor_row.id.ends_with("floor") else .07*floor_row.amount/1.4)
    if absf(local.x)>width-radius or absf(local.z)>depth-radius:return false
    riders.append([actor,Vector3.UP*rise])
    continue
   # Someone underneath, on the roof or crossing the threshold halts travel.
   var roof_y:float=half.y+(2.7/2.8*floor_row.amount if floor_row.id.ends_with("floor") else 0.0)
   if local.y+height>=-half.y+minf(0.0,rise) and local.y<=roof_y+maxf(0.0,rise):return false
   continue
  for m in g.members:
   var half:Vector3=m.half
   for t in [g.value,(g.value+next)*.5,next]:
    var local:=pose(m,t).affine_inverse()*feet
    if local.y+height>=-half.y and local.y<=half.y and absf(local.x)<half.x+radius and absf(local.z)<half.z+radius:return false
 return true

# Test only the director's bounded set of physical fragments. Cosmetic
# debris cannot halt a machine. Never let a fragment become a passenger.
func debris_blocked(g:Dictionary,next:float,world:Node3D)->bool:
 var active:Dictionary=world.secondary_director.physical_bodies
 if active.is_empty():return false
 var inv:=world.global_transform.affine_inverse()
 var bounds:Array[AABB]=[]
 if g.kind=="loop":
  var first:Dictionary=g.members[0]
  var landing:Vector3=first.base+Vector3.UP*(first.half.y+2.0*first.amount)+first.forward_dir*(3.27*first.amount)
  bounds.append(AABB(landing-Vector3(.4,.1,.4),Vector3(.8,1.5,.8)))
 else:
  for m in g.members:
   var local:=AABB(-m.half,m.half*2.0)
   var before:=pose(m,g.value)*local
   var after:=pose(m,next)*local
   bounds.append(before.merge(after).grow(.13))
 for handle in active:
  if not is_instance_id_valid(handle):continue
  var body:=instance_from_id(handle) as RigidBody3D
  if not is_instance_valid(body) or not body.is_inside_tree():continue
  var pos:=inv*body.global_position
  for box in bounds:
   if box.has_point(pos):return true
 return false

func intact(g:Dictionary,health:Dictionary)->bool:
 for m in g.members:
  if health.get(m.id,0)<=0:return false
 for id in g.supports:
  if health.get(id,0)<=0:return false
 return true

func update_sensor(g:Dictionary,pieces:Dictionary,actors:Array)->void:
 var first:Dictionary=g.members[0]
 var world:Node3D=pieces[first.id].get_parent()
 var nearby:=false
 for actor in actors:
  if not is_instance_valid(actor) or not actor is Node3D or actor.is_queued_for_deletion():continue
  var p:Vector3=world.to_local(actor.global_position)-first.origin
  if absf(p.y-float(actor.get_meta("mazat_foot_offset",.75)))<1 and p.x*p.x+p.z*p.z<g.sensor*g.sensor:
   nearby=true;break
 if nearby or g.occupied:g.target=int(nearby)
 g.occupied=nearby

func tick(dt:float,pieces:Dictionary,health:Dictionary,budget:=16,actors:Array=[])->void:
 last_updates=0
 clock=minf(.1,clock+dt)
 if clock<1.0/30 or groups.is_empty() or budget<=0:return
 var elapsed:=clock
 clock=0.0
 var available:=groups.values()
 for g in available:
  if running(g):g.debt=minf(.1,g.debt+elapsed)
 for i in available.size():
  if last_updates>=budget:break
  var g:Dictionary=available[(cursor+i)%available.size()]
  if not running(g):continue
  if g.kind!="loop" and g.members.size()>budget-last_updates:continue
  var step:float=g.debt
  g.debt=0.0
  var drive:=drive_for(g)
  g.broken=not intact(drive,health)
  if g.stop>=0:g.target=int(is_equal_approx(drive.value,g.stop) and drive.target==g.stop)
  if g.sensor>0:update_sensor(g,pieces,actors)
  if g.broken:continue
  if g.dwell>0.0:
   g.dwell=maxf(0.0,g.dwell-step)
   if g.dwell>0.0:continue
  if g.floor!=null and is_equal_approx(g.value,g.target) and not g.queue.is_empty():
   g.target=g.queue.pop_front()
  if not g.gates.is_empty():
   var closed:=true
   g.blocked=false
   for key in g.gates:
    if groups[key].value>0:
     closed=false
     g.blocked=g.blocked or groups[key].blocked
   if not closed:continue
  var speed:=2.4 if g.stop>=0 or g.sensor>0 else .65
  if g.floor!=null and g.floor.get("tall",false):speed=.65+1.1*minf(1.0,absf(g.target-g.value))
  var next:float=fposmod(g.value+step*TREAD_SPEED,1.0) if g.kind=="loop" else move_toward(g.value,g.target,step*speed)
  if is_equal_approx(next,g.value):continue
  var world:Node3D=pieces[g.members[0].id].get_parent()
  var riders:Array=[]
  g.blocked=debris_blocked(g,next,world) or not check_riders(g,next,world,actors,riders)
  if g.blocked:continue
  g.value=next
  if g.floor!=null and is_equal_approx(next,g.target):g.dwell=DWELL
  # Rigid assemblies commit atomically. Independent treads round-robin at
  # the current phase, so a saturated loop cannot monopolize every frame.
  var count:=mini(g.members.size(),budget-last_updates)
  for j in count:
   var index:int=(g.cursor+j)%g.members.size()
   apply(g.members[index],next,pieces)
   if g.kind=="loop":g.phases[index]=next
   last_updates+=1
  if g.kind=="loop":g.cursor=(g.cursor+count)%g.members.size()
  for r in riders:rider_delta(r[0],world.global_basis*r[1])
 cursor=(cursor+1)%available.size()
 peak_updates=maxi(peak_updates,last_updates)

func save()->Array:
 var result:Array=[]
 for id in groups:
  var g:Dictionary=groups[id]
  var row:=[id,g.value,g.target,g.locked,g.queue.duplicate(),g.dwell,g.emergency]
  if g.kind=="loop":row.append(g.phases.duplicate())
  result.append(row)
 return result

func valid(rows:Variant)->bool:
 if not rows is Array or rows.size()!=groups.size():return false
 var seen:Dictionary={}
 for r in rows:
  if not r is Array or not r.size() in [4,7,8] or not groups.has(r[0]) or seen.has(r[0]):return false
  var g:Dictionary=groups[r[0]]
  if not finite_number(r[1]) or r[1]<0 or r[1]>g.max_stop or not finite_number(r[2]) or r[2]!=floor(r[2]) or r[2]<0 or r[2]>g.max_stop or not r[3] is bool:return false
  if r.size()>4:
   if not r[4] is Array or r[4].size()>queue_limit(g) or not finite_number(r[5]) or r[5]<0 or r[5]>DWELL or not r[6] is bool:return false
   if g.floor==null and (r[5]!=0 or not r[4].is_empty()):return false
   for stop in r[4]:
    if not finite_number(stop) or stop!=floor(stop) or stop<0 or stop>g.max_stop:return false
   if r.size()>7:
    if g.kind!="loop" or not r[7] is Array or r[7].size()!=g.phases.size():return false
    for v in r[7]:
     if not finite_number(v) or v<0 or v>=1:return false
  seen[r[0]]=true
 return true

func restore(rows:Array,pieces:Dictionary,health:Dictionary)->void:
 for r in rows:
  var g:Dictionary=groups[r[0]]
  g.value=r[1];g.target=int(r[2]);g.locked=r[3]
  g.queue=r[4].map(func(n):return int(n)) if r.size()>4 else []
  g.dwell=r[5] if r.size()>4 else 0.0
  g.emergency=r[6] if r.size()>4 else false
  g.debt=0.0;g.blocked=false;g.broken=not intact(g,health)
  for i in g.members.size():
   var m:Dictionary=g.members[i]
   var phase:float=g.value
   if g.kind=="loop":
    if r.size()==8:phase=r[7][i]
    g.phases[i]=phase
   if health.get(m.id,0)>0:apply(m,phase,pieces)
