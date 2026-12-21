extends Node3D
const Nav=preload("res://addons/mazat_structures/production_nav.gd")
const Actor=preload("res://addons/mazat_structures/production_actor.gd")
var world:Node3D
var nav:=Nav.new()
var actor:CharacterBody3D
var door:Node3D
var closed_position:=Vector3.ZERO
var closed_rotation:=Basis.IDENTITY
var half_width:=.64
var angle:=0.0
var target:=0.0
var locked:=false
var tap_on:=false:
 set(value):
  tap_on=value
  if is_instance_valid(world) and world.network.zones.has("room_0") and world.network.zones.room_0.tapOpen!=value:
   world.network.command("room_0","tap")
 get:
  if is_instance_valid(world) and world.network.zones.has("room_0"):return world.network.zones.room_0.tapOpen
  return tap_on
var water:MeshInstance3D
var lamp:OmniLight3D
var clock:=0.0
var nav_dirty:=true
func setup(w:Node3D)->bool:
 if not is_instance_valid(w) or not w.pieces.has("door") or not w.pieces.has("floor"):return false
 world=w;door=w.pieces.door;closed_position=door.position;closed_rotation=door.basis;half_width=w.deform_bounds(door).size.x*.5
 nav.setup(Vector2i(32,32))
 w.repair_actor_mask=2;w.debris_mask|=2
 if not w.configure_services([{"id":"power","source":true,"service":"power","piece":"floor","links":["lamp"]},{"id":"lamp","service":"power","piece":"ceiling","links":[]},{"id":"supply","source":true,"service":"water","piece":"floor","links":["tap"]},{"id":"tap","service":"water","piece":"back_sill","links":[]}]):return false
 lamp=OmniLight3D.new();lamp.position=Vector3(0,2.7,0);lamp.light_color=Color("#ffddaa");lamp.omni_range=5;w.add_child(lamp)
 water=MeshInstance3D.new();var plane:=BoxMesh.new();plane.size=Vector3(1.8,.018,1.6);var mat:=StandardMaterial3D.new();mat.albedo_color=Color(.28,.55,.7,.47);mat.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA;plane.material=mat;water.mesh=plane;water.position=Vector3(0,.02,1.7);w.add_child(water);water.visible=false
 w.transaction_completed.connect(func(_result):nav_dirty=true)
 return true
func idle()->bool:return is_instance_valid(world) and world.active_event.is_empty() and world.pending.is_empty() and world.task<0
func toggle_door()->bool:
 if not idle() or locked or world.health_map.door<=0:return false
 target=PI*.5 if target==0.0 else 0.0;return true
func toggle_lock()->bool:
 if angle!=0.0 or target!=0.0:return false
 locked=not locked;return true
func spawn_actor(at:Vector3)->bool:
 if is_instance_valid(actor):return false
 actor=Actor.new();add_child(actor);actor.global_position=at;return true
func rebuild_nav()->void:
 nav.cells.fill(0)
 for id in world.pieces:
  if world.health_map[id]<=0 or id=="door" and angle>1.4:continue
  var p:Node3D=world.pieces[id];var bounds:AABB=world.deform_bounds(p)
  if bounds.size.y<.6 or id=="window":continue
  var box:AABB=p.global_transform*bounds
  if box.position.y>1.8:continue
  for z in range(maxi(0,floori(box.position.z+16)),mini(31,floori(box.end.z+16))+1):
   for x in range(maxi(0,floori(box.position.x+16)),mini(31,floori(box.end.x+16))+1):nav.set_blocked(Vector2i(x,z),true)
 nav_dirty=false;nav.revision+=1
func route_actor(goal:Vector2i)->bool:
 if not is_instance_valid(actor):return false
 if nav_dirty:rebuild_nav()
 var path:=nav.route(actor.cell(),goal)
 if path.is_empty():return false
 path.pop_front();actor.route=path;return true
func _process(dt:float)->void:
 if not is_instance_valid(world):return
 if idle() and world.health_map.door>0 and absf(angle-target)>.0001:
  var previous:=angle;angle=move_toward(angle,target,dt*2.5);place_door()
  if is_instance_valid(actor) and (door.global_transform*world.deform_bounds(door)).grow(.25).has_point(actor.global_position):
   angle=previous;target=previous;place_door()
  nav_dirty=true;world.shockwaves.refresh_piece(world,"door")
 var room:Dictionary=world.network.zones.get("room_0",{})
 lamp.visible=world.services.online.has("lamp") and room.get("lit",true)
 water.visible=tap_on and world.services.online.has("tap") and room.get("pressure",1)>0
 clock+=dt
 if clock>=.25 and idle():
  clock=0.0
  if water.visible:
   for id in world.pieces:
    if world.health_map[id]>0 and world.pieces[id].global_position.distance_squared_to(water.global_position)<5:
     world.splash(id,.25);world.cool_heat(id,.1)
  if nav_dirty:rebuild_nav()
func place_door()->void:
 var rotation:=Basis(Vector3.UP,angle);door.basis=closed_rotation*rotation;door.position=closed_position+closed_rotation*(Vector3(-half_width,0,0)+rotation*Vector3(half_width,0,0))
func save_gameplay()->Dictionary:return {"angle":angle,"target":target,"locked":locked,"water":tap_on}
func restore_gameplay(data:Dictionary)->bool:
 if not idle() or not data.get("locked") is bool or not data.get("water") is bool:return false
 for key in ["angle","target"]:
  var v:Variant=data.get(key)
  if not (v is float or v is int) or not is_finite(v) or v<0 or v>PI*.5:return false
 angle=data.angle;target=data.target;locked=data.locked;tap_on=data.water;place_door();nav_dirty=true;world.shockwaves.refresh_piece(world,"door");return true
