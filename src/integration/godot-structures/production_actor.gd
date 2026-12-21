extends CharacterBody3D
# Preview actor; actual avatar controllers may implement the same contact hook.
var route:Array[Vector2i]=[]
var ride_grace:=0.0
# The driver has applied the swept displacement, including vertical travel.
# Let the actor walk off under player/AI control without double gravity.
func on_mazat_ride(_delta:Vector3)->void:
 ride_grace=.11
 velocity.y=0.0
var reaction:=0.0
var animation_state:="idle"
var push:=Vector3.ZERO
var visual:MeshInstance3D
func _ready()->void:
 collision_layer=2;collision_mask=1|4
 add_to_group("mazat_preview_actor")
 var shape:=CollisionShape3D.new();var capsule:=CapsuleShape3D.new();capsule.radius=.25;capsule.height=1.5;shape.shape=capsule;add_child(shape)
 visual=MeshInstance3D.new();var mesh:=CapsuleMesh.new();mesh.radius=.25;mesh.height=1.5;var mat:=StandardMaterial3D.new();mat.albedo_color=Color("#4a78b6");mesh.material=mat;visual.mesh=mesh;add_child(visual)
func cell()->Vector2i:return Vector2i(floori(global_position.x+16),floori(global_position.z+16))
func receive_debris_sample(sample:Dictionary)->void:
 var strength:=clampf(float(sample.speed)/8.0,0,1)
 animation_state="ragdoll" if strength>.7 else "stagger" if strength>.25 else "flinch"
 reaction=.65;push=-sample.normal*strength*1.5
func _physics_process(dt:float)->void:
 var horizontal:=Vector3.ZERO
 if reaction>0:
  reaction=maxf(0,reaction-dt);horizontal=push;push=push.move_toward(Vector3.ZERO,dt*4.0)
  visual.rotation.z=sin(reaction/.65*PI)*(1.35 if animation_state=="ragdoll" else .25)
 elif not route.is_empty():
  var p:=route[0];var diff:=Vector3(p.x-15.5-global_position.x,0,p.y-15.5-global_position.z)
  if diff.length()<.08:route.pop_front()
  else:horizontal=diff.normalized()*2.0
 else:animation_state="idle"
 velocity.x=horizontal.x;velocity.z=horizontal.z
 if ride_grace>0:
  ride_grace=maxf(0.0,ride_grace-dt)
  velocity.y=0.0
  if horizontal.is_zero_approx():return
 elif not is_on_floor():velocity.y-=9.81*dt
 else:velocity.y=0
 move_and_slide()
