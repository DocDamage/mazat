extends Node3D
const RingShader=preload("res://addons/mazat_structures/shockwave_ring.gdshader")
const Bank=[preload("res://addons/mazat_structures/fx_audio/shockwave_0.wav"),preload("res://addons/mazat_structures/fx_audio/shockwave_1.wav"),preload("res://addons/mazat_structures/fx_audio/shockwave_2.wav")]
@export var quality_source:Node
@export var audio_enabled:=true
var slots:Array[Dictionary]=[]
var voices:Array[AudioStreamPlayer3D]=[]
var count:=0
var sounds:=0
var peak:=0
var skipped:=0
func _ready()->void:
 top_level=true;global_transform=Transform3D.IDENTITY
 var quad:=QuadMesh.new();quad.size=Vector2(2,2)
 var sphere:=SphereMesh.new();sphere.radial_segments=12;sphere.rings=6;sphere.radius=.5;sphere.height=1.0
 for i in 8:
  var ring:=MeshInstance3D.new();ring.mesh=quad;ring.rotation.x=-PI*.5;ring.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
  var ring_mat:=ShaderMaterial.new();ring_mat.shader=RingShader;ring.material_override=ring_mat;ring.visible=false;add_child(ring)
  var flash:=MeshInstance3D.new();flash.mesh=sphere;flash.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
  var mat:=StandardMaterial3D.new();mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED;mat.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA;mat.blend_mode=BaseMaterial3D.BLEND_MODE_ADD;mat.albedo_color=Color(1,.58,.17,.75);flash.material_override=mat;flash.visible=false;add_child(flash)
  slots.append({"ring":ring,"mat":ring_mat,"flash":flash,"flash_mat":mat,"age":2.0,"radius":0.0,"strength":0.0})
 for i in 4:
  var voice:=AudioStreamPlayer3D.new();voice.max_distance=60;voice.unit_size=6;voice.max_polyphony=1;add_child(voice);voices.append(voice)
func burst(e:Dictionary,quality:int)->void:
 var cap:int=[8,6,4,2][clampi(quality,0,3)]
 var camera:=get_viewport().get_camera_3d()
 if is_instance_valid(camera) and camera.global_position.distance_to(e.origin)>[60,45,32,22][clampi(quality,0,3)]:skipped+=1;return
 var occupied:=0
 for s in slots:
  if s.age<.55:occupied+=1
 if occupied<cap:
  for s in slots:
   if s.age<.55:continue
   s.age=0.0;s.radius=e.radius;s.strength=e.strength;s.ring.global_position=e.origin;s.flash.global_position=e.origin
   s.ring.visible=true;s.flash.visible=true;s.ring.scale=Vector3.ONE*.05;s.flash.scale=Vector3.ONE*.25
   count+=1;peak=maxi(peak,occupied+1);break
 else:skipped+=1
 if audio_enabled:
  var max_voices:int=[4,3,2,1][clampi(quality,0,3)]
  var n:=0
  for v in voices:
   if v.playing:n+=1
  if n<max_voices:
   for v in voices:
    if v.playing:continue
    v.stream=Bank[sounds%Bank.size()];v.global_position=e.origin;v.volume_db=linear_to_db((.15+.4*e.strength)/sqrt(1.0+n));v.pitch_scale=1.07-.18*e.strength;v.play();sounds+=1;break
func _process(dt:float)->void:
 for s in slots:
  if s.age>=.55:continue
  s.age+=dt
  var t:=clampf(s.age/.35,0,1)
  s.ring.scale=Vector3.ONE*maxf(.05,s.radius*t)
  s.mat.set_shader_parameter("opacity",clampf(1.0-s.age/.55,0,1)*s.strength)
  s.flash.scale=Vector3.ONE*(.25+s.radius*.16*clampf(s.age/.12,0,1))
  s.flash_mat.albedo_color=Color(1,.58,.17,clampf(1.0-s.age/.15,0,1)*s.strength*.75)
  s.flash.visible=s.age<.15;s.ring.visible=s.age<.55
func stats()->Dictionary:
 return {"bursts":count,"sounds":sounds,"peak":peak,"skipped":skipped}
func _exit_tree()->void:
 for v in voices:
  if is_instance_valid(v):v.stop();v.stream=null
 slots.clear();voices.clear()
