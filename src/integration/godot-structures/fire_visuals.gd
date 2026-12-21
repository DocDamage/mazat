extends Node3D
# Shared cosmetic fire pool, no collision, physics or authoritative effects.
@export var quality_source:Node
@export var forced_quality:=-1
var rows:Dictionary={}
var slots:Array[Dictionary]=[]
var clock:=0.0
var peak:=0
var visible_count:=0
var level:=0
var soft:ImageTexture
func _ready()->void:
 top_level=true;global_transform=Transform3D.IDENTITY
 var img:=Image.create(32,32,false,Image.FORMAT_RGBA8)
 for y in 32:
  for x in 32:
   var p:=Vector2((x-15.5)/15.5,(y-15.5)/15.5)
   var a:=pow(maxf(0,1-p.length_squared()),1.7)*(.82+.18*sin(x*1.7+y*.9)*cos(y*2.2-x*.6))
   img.set_pixel(x,y,Color(1,1,1,a))
 soft=ImageTexture.create_from_image(img)
 var flame_material:=particle_material(true)
 var smoke_material:=particle_material(false)
 for i in 12:
  var flame:=make_emitter(flame_material,true)
  var smoke:=make_emitter(smoke_material,false)
  slots.append({"flame":flame,"smoke":smoke,"key":"","burn":false})
func particle_material(flame:bool)->ParticleProcessMaterial:
 var p:=ParticleProcessMaterial.new()
 p.direction=Vector3.UP;p.spread=23.0 if flame else 30.0;p.gravity=Vector3(0,.70 if flame else .25,0)
 p.initial_velocity_min=.35;p.initial_velocity_max=1.9 if flame else .9
 p.scale_min=.24 if flame else .5;p.scale_max=.75 if flame else 1.1
 var gradient:=Gradient.new()
 gradient.offsets=PackedFloat32Array([0.0,.2,.65,1.0])
 gradient.colors=PackedColorArray([Color(1,.82,.25,.1),Color(1,.45,.09,.8),Color(.9,.16,.025,.5),Color(.34,.08,.02,0.0)]) if flame else PackedColorArray([Color(.25,.24,.23,0),Color(.27,.26,.25,.32),Color(.40,.39,.38,.24),Color(.45,.44,.43,0)])
 var ramp:=GradientTexture1D.new();ramp.gradient=gradient;p.color_ramp=ramp
 var curve:=Curve.new();curve.max_value=2;curve.add_point(Vector2(0,.4));curve.add_point(Vector2(.5,1));curve.add_point(Vector2(1,1.9 if not flame else .25))
 var scale:=CurveTexture.new();scale.curve=curve;p.scale_curve=scale
 return p
func make_emitter(pm:ParticleProcessMaterial,flame:bool)->GPUParticles3D:
 var node:=GPUParticles3D.new();node.amount=24 if flame else 16;node.lifetime=.9 if flame else 2.6;node.local_coords=false;node.emitting=false;node.visibility_aabb=AABB(Vector3(-4,-2,-4),Vector3(8,10,8))
 node.process_material=pm
 var m:=StandardMaterial3D.new();m.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED;m.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA;m.billboard_mode=BaseMaterial3D.BILLBOARD_PARTICLES;m.vertex_color_use_as_albedo=true;m.albedo_texture=soft
 if flame:m.blend_mode=BaseMaterial3D.BLEND_MODE_ADD
 var quad:=QuadMesh.new();quad.size=Vector2.ONE;quad.material=m;node.draw_pass_1=quad;node.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
 add_child(node);return node
func update_world(key:String,value:Array[Dictionary])->void:
 if not rows.has(key) and rows.size()>=64:return
 rows[key]=value.slice(0,24)
func remove_world(key:String)->void:
 rows.erase(key)
func _process(dt:float)->void:
 clock+=dt
 if clock<.15:return
 clock=0
 level=clampi(forced_quality if forced_quality>=0 else (quality_source.quality() if is_instance_valid(quality_source) else 0),0,3)
 var limit:int=[12,8,5,3][level]
 var density:float=[1.0,.75,.5,.35][level]
 var radius:float=[55.0,42.0,30.0,20.0][level]
 var camera:=get_viewport().get_camera_3d()
 var chosen:Array[Dictionary]=[]
 for key in rows:
  for r in rows[key]:
   if not r.burning:continue
   var distance:float=camera.global_position.distance_to(r.point) if is_instance_valid(camera) else 0.0
   if distance>radius:continue
   var row:Dictionary=r.duplicate();row.key=key+"/"+r.id;row.score=distance-(8.0 if r.burning else 0.0)
   chosen.append(row)
 chosen.sort_custom(func(a,b):return a.score<b.score if a.score!=b.score else a.key<b.key)
 chosen.resize(mini(limit,chosen.size()))
 var wanted:={}
 for row in chosen:wanted[row.key]=row
 for slot in slots:
  if slot.key!="" and not wanted.has(slot.key):
   slot.flame.emitting=false;slot.smoke.emitting=false;slot.key="";slot.burn=false
 for row in chosen:
  var index:=-1
  for i in slots.size():
   if slots[i].key==row.key:index=i;break
  if index<0:
   for i in slots.size():
    if slots[i].key=="":index=i;break
  if index<0:continue
  var s:Dictionary=slots[index]
  var changed:bool=s.key!=row.key
  var flame:GPUParticles3D=s.flame;var smoke:GPUParticles3D=s.smoke
  flame.global_position=row.point;smoke.global_position=row.point+Vector3.UP*.25
  flame.amount_ratio=density*row.heat;smoke.amount_ratio=density*row.heat
  if changed:
   flame.restart();smoke.restart();s.key=row.key
  flame.emitting=row.burning;smoke.emitting=row.burning
  s.burn=row.burning
 visible_count=0
 for slot in slots:
  if slot.burn:visible_count+=1
 peak=maxi(peak,visible_count)
func stats()->Dictionary:
 return {"active":visible_count,"peak":peak,"quality":level,"allocated_particles":480}
