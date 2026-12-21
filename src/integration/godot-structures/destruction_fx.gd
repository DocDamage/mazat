extends Node3D
const Profile=preload("res://addons/mazat_structures/destruction_fx_profile.gd")
const AudioBank=preload("res://addons/mazat_structures/destruction_audio_bank.gd")
const Policy=preload("res://addons/mazat_structures/debris_policy.gd")
@export var audio_enabled:=true
@export var visuals_enabled:=true
@export var forced_quality:=-1
@export var quality_source:Node
@export var focus:Node3D
var slots:Array[Dictionary]=[]
var voices:Array[AudioStreamPlayer3D]=[]
var pending:Array[Dictionary]=[]
var policy:=Policy.new()
var level:=0
var clock:=0.0
var serial:=0
var counts:={"accepted":0,"dropped":0,"merged":0,"bursts":0,"sounds":0,"peak_particles":0,"peak_voices":0,"peak_queue":0,"peak_emitters":0}
var soft:ImageTexture
var solid:ImageTexture
var fade:GradientTexture1D
var expansion:CurveTexture
func _ready()->void:
 top_level=true
 global_transform=Transform3D.IDENTITY
 soft=make_texture(true);solid=make_texture(false)
 var g:=Gradient.new();g.offsets=PackedFloat32Array([0.0,.10,.65,1.0]);g.colors=PackedColorArray([Color(1,1,1,0),Color.WHITE,Color(1,1,1,.54),Color(1,1,1,0)])
 fade=GradientTexture1D.new();fade.gradient=g
 var curve:=Curve.new();curve.max_value=2.0;curve.add_point(Vector2(0,.35));curve.add_point(Vector2(.45,1.0));curve.add_point(Vector2(1,1.8))
 expansion=CurveTexture.new();expansion.curve=curve
 for i in 24:
  var node:=GPUParticles3D.new()
  node.emitting=false;node.one_shot=true;node.explosiveness=1.0;node.amount=48;node.local_coords=false
  node.visibility_aabb=AABB(Vector3(-12,-12,-12),Vector3(24,24,24))
  var process:=ParticleProcessMaterial.new();process.color_ramp=fade;node.process_material=process
  var mesh:=QuadMesh.new();mesh.size=Vector2.ONE
  var mat:=StandardMaterial3D.new();mat.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED;mat.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA;mat.billboard_mode=BaseMaterial3D.BILLBOARD_PARTICLES;mat.vertex_color_use_as_albedo=true;mat.albedo_texture=soft
  mesh.material=mat;node.draw_pass_1=mesh
  node.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF;add_child(node)
  slots.append({"node":node,"process":process,"mat":mat,"until":0.0,"count":0})
 for i in 12:
  var voice:=AudioStreamPlayer3D.new();voice.unit_size=4.0;voice.max_distance=65.0;voice.max_polyphony=1;add_child(voice);voices.append(voice)
func make_texture(cloud:bool)->ImageTexture:
 var img:=Image.create(32,32,false,Image.FORMAT_RGBA8)
 for y in 32:
  for x in 32:
   var p:=Vector2((x-15.5)/15.5,(y-15.5)/15.5)
   var noise:=.88+.12*sin(x*1.73+y*.93)*cos(y*2.17-x*.61)
   var a:=pow(maxf(0,1-p.length_squared()),1.8)*noise if cloud else (1.0 if absf(p.x)+absf(p.y)*.72<.8 else 0.0)
   img.set_pixel(x,y,Color(1,1,1,a))
 return ImageTexture.create_from_image(img)
func submit(row:Dictionary)->void:
 if not row.get("point") is Vector3 or not row.point.is_finite() or not row.get("normal") is Vector3 or not row.normal.is_finite() or not row.get("damage") is float or not is_finite(row.damage) or row.damage<=0:return
 var key:String=str(row.get("world",""))+"/"+str(row.get("piece",""))
 row=row.duplicate();row.key=key;row.stamp=clock
 for i in pending.size():
  if pending[i].key==key:
   if row.damage>pending[i].damage:pending[i]=row
   counts.merged+=1;return
 if pending.size()>=64:counts.dropped+=1;return
 pending.append(row);counts.accepted+=1;counts.peak_queue=maxi(counts.peak_queue,pending.size())
func active_particles()->int:
 var n:=0
 for slot in slots:
  if slot.until>clock:n+=int(slot.count)
 return n
func active_emitters()->int:
 var n:=0
 for slot in slots:
  if slot.until>clock:n+=1
 return n
func play_channel(row:Dictionary,ch:Array,limit:Dictionary)->void:
 if active_emitters()>=limit.emitters:return
 var count:=mini(48,mini(int(limit.particles)-active_particles(),maxi(2,roundi(float(ch[1])*limit.density*clampf(.4+row.damage,.4,1.4)))))
 if count<2:return
 for i in mini(slots.size(),int(limit.emitters)):
  var slot:Dictionary=slots[i]
  if slot.until>clock:continue
  var node:GPUParticles3D=slot.node
  var pm:ParticleProcessMaterial=slot.process
  var cloud:bool=ch[0] in ["dust","smoke"]
  slot.mat.albedo_texture=soft if cloud else solid
  slot.mat.blend_mode=BaseMaterial3D.BLEND_MODE_ADD if ch[0]=="sparks" else BaseMaterial3D.BLEND_MODE_MIX
  pm.scale_curve=expansion if cloud else null
  var tint:Color=ch[6]
  tint.a=.32 if ch[0]=="smoke" else (.55 if ch[0]=="dust" else 1.0)
  pm.color=tint;pm.direction=row.normal.normalized() if row.normal.length_squared()>.01 else Vector3.UP
  pm.spread=85.0 if cloud else 55.0;pm.gravity=Vector3(0,ch[4],0)
  pm.initial_velocity_min=ch[3]*.3;pm.initial_velocity_max=ch[3]*clampf(.65+row.damage,.65,1.5)
  pm.scale_min=ch[5]*.55;pm.scale_max=ch[5]*1.45
  pm.angular_velocity_min=-100.0;pm.angular_velocity_max=100.0
  node.amount_ratio=float(count)/48.0;node.lifetime=ch[2];node.global_position=row.point;node.restart();node.emitting=true
  slot.until=clock+float(ch[2])+.1;slot.count=count;counts.bursts+=1
  counts.peak_particles=maxi(counts.peak_particles,active_particles());counts.peak_emitters=maxi(counts.peak_emitters,active_emitters())
  return
func play_audio(row:Dictionary,limit:Dictionary)->void:
 if not audio_enabled:return
 var n:=0
 for v in voices:
  if v.playing:n+=1
 if n>=limit.voices:return
 for i in mini(voices.size(),int(limit.voices)):
  var voice:=voices[i]
  if voice.playing:continue
  var bank:Array=AudioBank.BANK.get(row.kind,AudioBank.BANK.stone)
  serial+=1;voice.stream=bank[serial%bank.size()];voice.global_position=row.point;voice.pitch_scale=clampf(1.13-row.damage*.23+sin(serial*2.1)*.055,.78,1.22)
  voice.volume_db=linear_to_db(clampf(.17+row.damage*.50,.17,.67)/sqrt(1.0+n));voice.play()
  counts.sounds+=1;counts.peak_voices=maxi(counts.peak_voices,n+1);return
func _process(dt:float)->void:
 clock+=dt
 policy.observe(dt*1000.0,pending.size(),0)
 level=clampi(forced_quality if forced_quality>=0 else maxi(policy.level,quality_source.quality() if is_instance_valid(quality_source) else 0),0,3)
 var lim:Dictionary=Profile.LIMITS[level]
 var camera:Node3D=focus if is_instance_valid(focus) else get_viewport().get_camera_3d()
 pending.sort_custom(func(a,b):return a.damage>b.damage)
 for i in mini(pending.size(),int(lim.events)):
  var row:Dictionary=pending.pop_front()
  if clock-row.stamp>.25 or (is_instance_valid(camera) and camera.global_position.distance_to(row.point)>lim.range):
   counts.dropped+=1;continue
  if visuals_enabled:
   for ch in Profile.channels(row.kind,row.damage,row.broken,row.internal):play_channel(row,ch,lim)
  play_audio(row,lim)
 # Do not replay a long backlog after a catastrophic collapse.
 for i in range(pending.size()-1,-1,-1):
  if clock-pending[i].stamp>.25:pending.remove_at(i);counts.dropped+=1
func stats()->Dictionary:
 var s:=counts.duplicate();s.particles=active_particles();s.emitters=active_emitters();s.quality=level;s.queued=pending.size();return s
func _exit_tree()->void:
 for voice in voices:
  if is_instance_valid(voice):
   voice.stop();voice.stream=null
 for slot in slots:
  if is_instance_valid(slot.node):slot.node.emitting=false
 pending.clear();slots.clear();voices.clear()
