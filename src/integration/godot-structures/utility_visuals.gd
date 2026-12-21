extends Node3D
## Cosmetic, per-assembly renderer. Solver state stays authoritative even when
## the camera is elsewhere. Each effect class uses a single instanced draw.
const WATER:=0
const BULBS:=1
const SPRAY:=2
const ARC:=3
const LIMITS:=[64,64,160,42]
const WATER_SHADER:="""
shader_type spatial;
render_mode blend_mix, cull_back, depth_draw_never;
varying vec3 point;
void vertex() {
    point = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}
void fragment() {
    vec2 p = point.xz;
    float a = sin(dot(p,vec2(5.0,3.0)) + TIME * 1.8);
    float b = sin(dot(p,vec2(-3.0,7.0)) - TIME * 1.2);
    float peak = smoothstep(1.4, 2.0, a+b);
    float rim = pow(1.0-clamp(dot(NORMAL,VIEW),0.0,1.0),2.0);
    ALBEDO = mix(vec3(0.025,0.21,0.31),vec3(0.15,0.68,0.79),0.25+0.5*rim+0.18*peak);
    ROUGHNESS = 0.18;
    EMISSION = vec3(0.08,0.17,0.19)*peak;
    ALPHA = 0.48+0.27*rim;
}
"""
var building:Node3D
var batches:Array[MultiMesh]=[]
var lights:Array[OmniLight3D]=[]
var used:=[0,0,0,0]
var clock:=0.0
var sequence:=0
var selected:=""
var quality:=0

func setup(host:Node3D)->void:
 building=host
 if not is_inside_tree():host.add_child(self)
 var material:=ShaderMaterial.new()
 material.shader=Shader.new()
 material.shader.code=WATER_SHADER
 make_batch(material)
 for tint in [Color(1,.86,.51),Color(.47,.9,1,.73),Color(.65,.87,1)]:
  var m:=StandardMaterial3D.new()
  m.shading_mode=BaseMaterial3D.SHADING_MODE_UNSHADED
  m.albedo_color=tint
  if tint.a<.99:m.transparency=BaseMaterial3D.TRANSPARENCY_ALPHA
  make_batch(m)
 # A pair of shadowless local lights shared by all visible floors.
 for i in 2:
  var bulb:=OmniLight3D.new()
  bulb.shadow_enabled=false
  bulb.visible=false
  bulb.light_color=Color(1,.8,.55)
  bulb.light_energy=1.5
  bulb.omni_range=4.0
  lights.append(bulb)
  add_child(bulb)
 refresh()

func make_batch(mat:Material)->void:
 var box:=BoxMesh.new()
 box.material=mat
 var mm:=MultiMesh.new()
 mm.transform_format=MultiMesh.TRANSFORM_3D
 mm.mesh=box
 mm.instance_count=LIMITS[batches.size()]
 mm.visible_instance_count=0
 var group:=MultiMeshInstance3D.new()
 group.multimesh=mm
 group.cast_shadow=GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
 add_child(group)
 batches.append(mm)

func stamp(kind:int,at:Vector3,dimensions:Vector3,rotation:=Basis.IDENTITY)->void:
 if used[kind]>=LIMITS[kind]:return
 var basis:=rotation*Basis.from_scale(dimensions)
 batches[kind].set_instance_transform(used[kind],Transform3D(basis,at))
 used[kind]+=1

func stroke(kind:int,start:Vector3,finish:Vector3,width:float)->void:
 var d:=finish-start
 if d.length_squared()<.000001:return
 var axis:=Vector3.RIGHT if absf(d.normalized().y)>.98 else Vector3.UP
 stamp(kind,(start+finish)*.5,Vector3(width,width,d.length()),Basis.looking_at(d,axis))

func center(zone:Dictionary)->Vector3:
 var p:Array=zone.center
 return Vector3(p[0],p[1],p[2])

func fixture(zone:Dictionary,role:String)->Node3D:
 for ref in zone.roles.get(role,[]):
  var w:Node3D=building.worlds.get(ref.key)
  if not is_instance_valid(w):continue
  var piece:Node3D=w.pieces.get(ref.id)
  if is_instance_valid(piece):return piece
 return null

func burst_point(zone:Dictionary)->Vector3:
 # A branch and riser may share one pressure reading. Emit at the damaged part.
 var ratio:=1.0
 var point:=anchor(zone,"pipe")
 for ref in zone.roles.pipe:
  var w:Node3D=building.worlds[ref.key]
  var damage:float=w.health_map[ref.id]/w.maximum[ref.id]
  if damage<ratio:
   point=to_local(w.pieces[ref.id].global_position)
   ratio=damage
 return point

func anchor(zone:Dictionary,role:String)->Vector3:
 var p:=fixture(zone,role)
 return to_local(p.global_position) if p!=null else center(zone)+Vector3.UP*.75

func arc(zone:Dictionary)->void:
 var wire:=fixture(zone,"wire")
 var panel:=fixture(zone,"panel")
 var p:=panel if is_instance_valid(panel) and (not is_instance_valid(wire) or panel.world.health_map[panel.record.pieceId]<.8*panel.max_health) else wire
 var origin:=to_local(p.global_position) if is_instance_valid(p) else center(zone)+Vector3.UP
 var last:=origin
 for i in 6:
  var phase:=float(sequence*7+i*13)
  var point:=origin+Vector3(.064*i-.11,.08*sin(phase),.113+.052*cos(phase*7))
  stroke(ARC,last,point,.009+.005*cos(phase))
  last=point

func spray(zone:Dictionary,is_pipe:bool)->void:
 var origin:=burst_point(zone) if is_pipe else anchor(zone,"sprinkler")
 var floor_y:=center(zone).y+float(zone.depth)
 var head:=maxf(.03,origin.y-floor_y)
 var reach:=clampf(float(zone.pressure),.15,1.0)
 var rays:=3 if is_pipe else (12 if quality<2 else 6)
 var steps:=6 if is_pipe else 2
 var rotation:=atan2(center(zone).z-origin.z,center(zone).x-origin.x)
 for j in rays:
  var angle:=rotation+(.18*(j-1) if is_pipe else TAU*j/rays)
  var horizontal:=Vector3(cos(angle),0,sin(angle))*reach*(1.25 if is_pipe else 1.62)
  var rise:=reach*(.58 if is_pipe else 0.0)
  for i in steps:
   var t:float=(i+fmod(sequence*.43+j*.37,1.0))/steps
   var next:=minf(1.0,t+(.14 if is_pipe else .045))
   var a:=origin+t*horizontal+Vector3.UP*(rise*t-(head+rise)*t*t)
   var b:=origin+next*horizontal+Vector3.UP*(rise*next-(head+rise)*next*next)
   stroke(SPRAY,a,b,.025 if is_pipe else .011)

func _process(dt:float)->void:
 clock+=dt
 if clock<(.085 if quality<2 else .13):return
 clock=0
 refresh()

func refresh()->void:
 if not is_instance_valid(building) or batches.is_empty():return
 sequence+=1
 used.fill(0)
 var cam:=get_viewport().get_camera_3d()
 var eye:=to_local(cam.global_position) if is_instance_valid(cam) else Vector3.ZERO
 var candidates:Array[Dictionary]=[]
 if building.ready_for_events:
  var main:Node3D=building.worlds.get("main")
  if main!=null:quality=clampi(main.policy.level,0,3)
  for key in building.network.zones:
   var z:Dictionary=building.network.zones[key]
   var near:=center(z).distance_squared_to(eye)
   if near>110.0*110.0:continue
   candidates.append({"zone":z,"d":near,"score":-1.0 if key==selected else near})
 candidates.sort_custom(func(a,b):return a.score<b.score)
 var lit:=0
 var showers:=0
 var max_lights:int=[2,1,1,0][quality]
 var spray_budget:int=[6,4,3,2][quality]
 for row in candidates:
  var z:Dictionary=row.zone
  var h:=float(z.depth)
  var area:Array=z["size"]
  if h>.0005:
   stamp(WATER,center(z)+Vector3.UP*(h*.5+.003),Vector3(maxf(.04,area[0]-.12),h,maxf(.04,area[1]-.12)))
  if z.lit:
   var hub:=fixture(z,"lamp")
   if hub!=null:
    var p:=to_local(hub.global_position)-Vector3.UP*.049
    stamp(BULBS,p,Vector3(.29,.045,.17))
    if lit<max_lights and row.d<400:
     lights[lit].position=p-Vector3.UP*.13
     lit+=1
  if row.d>2500:continue
  if z.arcing and used[ARC]<LIMITS[ARC]:arc(z)
  if z.leaking and z.flow>0 and showers<spray_budget:
   spray(z,true);showers+=1
  if z.spraying and showers<spray_budget:
   spray(z,false);showers+=1
 for i in lights.size():lights[i].visible=i<lit
 for i in batches.size():batches[i].visible_instance_count=used[i]
