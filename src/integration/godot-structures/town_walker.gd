extends CharacterBody3D
## Third-person walker for an exported Mazat town. Put any character scene in
## `character` (an imported VRM or GLB); a capsule stands in without one.
## WASD move, Shift run, Space jump or swim up, mouse look (click to capture,
## Esc to release), E opens doors, F or the left mouse button hits.
@export var town:Node3D
@export var character:PackedScene
## Turn the model half way round if it faces -Z instead of +Z.
@export var model_faces_plus_z:=true
@export var walk_speed:=2.2
@export var run_speed:=6.0
@export var jump_speed:=4.6
@export var hit_damage:=60.0
@export var player_input:=true
const GRAVITY:=9.81
var visual:Node3D
var animator:AnimationPlayer
var spring:SpringArm3D
var camera:Camera3D
var yaw:=0.0
var pitch:=-.25
var swimming:=false
var wish:=Vector3.ZERO
var wants_jump:=false
var reaction:=0.0
var push:=Vector3.ZERO
var ride_grace:=0.0

func _ready()->void:
 collision_layer=2;collision_mask=1|4
 floor_max_angle=deg_to_rad(50);floor_snap_length=.4
 add_to_group("mazat_preview_actor")
 var shape:=CollisionShape3D.new();var capsule:=CapsuleShape3D.new();capsule.radius=.3;capsule.height=1.7
 shape.shape=capsule;shape.position.y=.85;add_child(shape)
 if character!=null:visual=character.instantiate() as Node3D
 if visual==null:
  var mesh:=MeshInstance3D.new();var m:=CapsuleMesh.new();m.radius=.3;m.height=1.7
  var mat:=StandardMaterial3D.new();mat.albedo_color=Color("#d9824b");m.material=mat;mesh.mesh=m;mesh.position.y=.85
  visual=mesh
 add_child(visual)
 animator=find_animator(visual)
 if player_input:
  spring=SpringArm3D.new();spring.position.y=1.55;spring.spring_length=4.5;spring.collision_mask=1
  spring.add_excluded_object(get_rid());add_child(spring)
  camera=Camera3D.new();camera.far=1200;spring.add_child(camera);camera.make_current()

static func find_animator(n:Node)->AnimationPlayer:
 if n is AnimationPlayer:return n
 for c in n.find_children("*","AnimationPlayer",true,false):return c
 return null

func _unhandled_input(event:InputEvent)->void:
 if not player_input:return
 if event is InputEventMouseButton and event.pressed:
  if Input.mouse_mode!=Input.MOUSE_MODE_CAPTURED:Input.mouse_mode=Input.MOUSE_MODE_CAPTURED
  elif event.button_index==MOUSE_BUTTON_LEFT:strike()
 elif event is InputEventMouseMotion and Input.mouse_mode==Input.MOUSE_MODE_CAPTURED:
  yaw-=event.relative.x*.0035;pitch=clampf(pitch-event.relative.y*.0035,-1.3,.6)
 elif event is InputEventKey and event.pressed and not event.echo:
  match event.physical_keycode:
   KEY_ESCAPE:Input.mouse_mode=Input.MOUSE_MODE_VISIBLE
   KEY_E:interact()
   KEY_F:strike()

## What the camera looks at within reach, as a ray result.
func aim(reach:=4.0)->Dictionary:
 var from:=global_position+Vector3.UP*1.5
 var forward:=-camera.global_basis.z if camera!=null else -global_basis.z
 var q:=PhysicsRayQueryParameters3D.create(from,from+forward*reach,1)
 q.exclude=[get_rid()]
 return get_world_3d().direct_space_state.intersect_ray(q)

func interact()->bool:
 var r:=aim()
 return not r.is_empty() and is_instance_valid(town) and town.toggle(r.collider)

func strike()->bool:
 var r:=aim(3.0)
 if r.is_empty() or not is_instance_valid(town):return false
 return town.hit(r.collider,r.position,r.normal,-r.normal*8.0,hit_damage)

# Debris contact and mechanism riding hooks used by the structure runtime.
func receive_debris_sample(sample:Dictionary)->void:
 var strength:=clampf(float(sample.speed)/8.0,0,1)
 reaction=.5;push=-sample.normal*strength*1.5
func on_mazat_ride(_delta:Vector3)->void:
 ride_grace=.11;velocity.y=0.0

func read_input()->void:
 var x:=float(Input.is_physical_key_pressed(KEY_D))-float(Input.is_physical_key_pressed(KEY_A))
 var z:=float(Input.is_physical_key_pressed(KEY_S))-float(Input.is_physical_key_pressed(KEY_W))
 var speed:=run_speed if Input.is_physical_key_pressed(KEY_SHIFT) else walk_speed
 wish=Vector3(x,0,z).limit_length(1).rotated(Vector3.UP,yaw)*speed
 wants_jump=Input.is_physical_key_pressed(KEY_SPACE)

func _physics_process(dt:float)->void:
 if is_instance_valid(town) and not town.ground_ready(global_position):
  velocity=Vector3.ZERO;return
 if player_input:read_input()
 var top:float=town.water_surface(global_position) if is_instance_valid(town) else -INF
 swimming=global_position.y<top-1.1
 var horizontal:=wish*(.55 if swimming else 1.0)
 if reaction>0:reaction=maxf(0,reaction-dt);horizontal=push;push=push.move_toward(Vector3.ZERO,dt*4)
 velocity.x=move_toward(velocity.x,horizontal.x,dt*30);velocity.z=move_toward(velocity.z,horizontal.z,dt*30)
 if ride_grace>0:ride_grace=maxf(0,ride_grace-dt);velocity.y=0
 elif swimming:
  # Float with the head above the surface; Space swims up and out.
  var lift:=(top-1.35-global_position.y)*4.0+(2.0 if wants_jump else 0.0)
  velocity.y=move_toward(velocity.y,lift,dt*12)
 elif is_on_floor():
  velocity.y=jump_speed if wants_jump else 0.0
 else:velocity.y-=GRAVITY*dt
 move_and_slide()
 if global_position.y<-60 and is_instance_valid(town):global_position=town.spawn_point();velocity=Vector3.ZERO
 if spring!=null:spring.rotation=Vector3(pitch,yaw,0)
 var flat:=Vector2(velocity.x,velocity.z)
 if flat.length()>.2:visual.rotation.y=atan2(velocity.x,velocity.z)+(0.0 if model_faces_plus_z else PI)
 animate(flat.length())

func animate(speed:float)->void:
 if animator==null:return
 var wanted:=["swim","idle"] if swimming else ["run","walk","idle"] if speed>4 else ["walk","idle"] if speed>.2 else ["idle"]
 for want in wanted:
  for name in animator.get_animation_list():
   if String(name).to_lower().contains(want):
    if animator.current_animation!=name:animator.play(name,.2)
    return
