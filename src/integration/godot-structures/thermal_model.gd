extends RefCounted
# Fictional normalized gameplay parameters, never real temperature or engineering data.
const MATERIALS={
 "wood":{"fuel":1.0,"ignite":.48,"cool":.10,"consume":.20,"wear":.15,"soft":.52,"warp":.20,"damage":.22},
 "steel":{"fuel":0.0,"ignite":2.0,"cool":.23,"consume":0.0,"wear":.075,"soft":.72,"warp":.65,"damage":.035},
 "concrete":{"fuel":0.0,"ignite":2.0,"cool":.18,"consume":0.0,"wear":.10,"soft":.38,"warp":.12,"damage":.066},
 "stone":{"fuel":0.0,"ignite":2.0,"cool":.21,"consume":0.0,"wear":.055,"soft":.28,"warp":.07,"damage":.035},
 "glass":{"fuel":0.0,"ignite":2.0,"cool":.25,"consume":0.0,"wear":.12,"soft":.48,"warp":.035,"damage":.12}
}
const INTERVALS=[.20,.28,.4,.6]
const ADMISSIONS=[24,16,8,4]
var kinds:Dictionary={}
var states:Dictionary={}
var active:Dictionary={}
var links:Dictionary={}
var max_active:=128
var metrics:={"steps":0,"peak_active":0,"dropped":0,"transfers":0}
static func fresh(kind:String)->Dictionary:
 return {"heat":0.0,"fuel":MATERIALS[kind].fuel,"wear":0.0,"burning":false}
static func valid(s:Variant,kind:String)->bool:
 if not s is Dictionary or s.size()!=4 or not s.get("burning") is bool:return false
 for key in ["heat","fuel","wear"]:
  var n:Variant=s.get(key)
  if not (n is float or n is int) or not is_finite(float(n)) or n<0 or n>1:return false
 return s.fuel<=MATERIALS[kind].fuel and (not s.burning or (s.fuel>0 and MATERIALS[kind].fuel>0))
static func factor(s:Dictionary,kind:String)->float:
 return clampf(1.0-MATERIALS[kind].soft*s.heat-.37*s.wear,.16,1)
static func damage(s:Dictionary,kind:String)->float:
 var m:Dictionary=MATERIALS[kind]
 return clampf((m.damage if s.burning else 0.0)+m.damage*maxf(0,s.heat-.58)*.7,0,.35)
static func deform(old:Dictionary,s:Dictionary,kind:String,dt:float)->Dictionary:
 var d:=old.duplicate(true)
 var ex:float=maxf(0,s.heat-.35)*MATERIALS[kind].warp*dt
 d.elastic=clampf(d.elastic+ex*.20,0,.45);d.plastic=clampf(d.plastic+ex*.32,0,.64)
 d.buckle=clampf(d.buckle+ex*.38,0,.60);d.tear=clampf(d.tear+ex*.14+s.wear*dt*.015,0,1)
 return d
func setup(nodes:Dictionary,materials:Dictionary)->bool:
 kinds=materials
 for id in nodes:links[id]=[]
 for id in nodes:
  var authored:Variant=nodes[id].get("fireLinks",[])
  if not authored is Array or authored.size()>12:return false
  var seen:={}
  for target in authored:
   if not target is String or target==id or not links.has(target) or seen.has(target):return false
   seen[target]=true
   if links[id].has(target):continue
   if links[id].size()>=12 or links[target].size()>=12:return false
   links[id].append(target);links[target].append(id)
 for id in nodes:
  for edge in nodes[id].supports:
   if not links[id].has(edge.id) and links[id].size()<12 and links[edge.id].size()<12:
    links[id].append(edge.id);links[edge.id].append(id)
 return true
func excite(id:String,value:float,hp:Dictionary)->bool:
 if not kinds.has(id) or hp.get(id,0)<=0 or not is_finite(value) or value<=0 or value>1:return false
 if not active.has(id) and active.size()>=max_active:metrics.dropped+=1;return false
 var s:Dictionary=states.get(id,fresh(kinds[id])).duplicate()
 s.heat=maxf(s.heat,value);states[id]=s;active[id]=true
 metrics.peak_active=maxi(metrics.peak_active,active.size());return true
func cool(id:String,value:float)->bool:
 if not states.has(id) or not is_finite(value) or value<=0 or value>1:return false
 var s:Dictionary=states[id].duplicate()
 s.heat=clampf(s.heat-value,0,1)
 if s.heat<.35:s.burning=false
 states[id]=s;return true
func reset(id:String)->void:
 states.erase(id);active.erase(id)
func step(dt:float,hp:Dictionary,quality:int)->void:
 dt=clampf(dt,0,.6)
 var incoming:={}
 for id in active:
  if hp.get(id,0)<=0:continue
  var s:Dictionary=states[id];var m:Dictionary=MATERIALS[kinds[id]]
  if s.heat<.06:continue
  var output:float=(.62 if s.burning or (s.fuel>0 and s.heat>=m.ignite) else s.heat*.12)*dt
  for target in links[id]:
   if hp.get(target,0)>0:
    incoming[target]=minf(1,float(incoming.get(target,0))+output);metrics.transfers+=1
 var admitted:=0
 for id in incoming:
  if incoming[id]<=.005 or active.has(id):continue
  if admitted>=ADMISSIONS[clampi(quality,0,3)] or active.size()>=max_active:metrics.dropped+=1;continue
  active[id]=true;admitted+=1
 for id in active.keys():
  if hp.get(id,0)<=0:reset(id);continue
  var m:Dictionary=MATERIALS[kinds[id]]
  var s:Dictionary=states.get(id,fresh(kinds[id])).duplicate()
  s.heat=clampf(s.heat+float(incoming.get(id,0))-m.cool*dt,0,1)
  s.burning=s.fuel>0 and (s.heat>.32 if s.burning else s.heat>=m.ignite)
  if s.burning:
   s.fuel=clampf(s.fuel-m.consume*dt,0,1);s.heat=clampf(s.heat+.54*dt,0,1)
   if s.fuel==0:s.burning=false
  s.wear=clampf(s.wear+m.wear*maxf(0,s.heat-.28)*dt,0,1)
  states[id]=s
  if s.heat<.006 and not s.burning:
   s.heat=0;active.erase(id)
   if s.wear==0 and s.fuel==m.fuel:states.erase(id)
 metrics.steps+=1;metrics.peak_active=maxi(metrics.peak_active,active.size())
func valid_save(data:Variant,hp:Dictionary)->bool:
 if not data is Dictionary or data.size()>kinds.size():return false
 var n:=0
 for id in data:
  var h:Variant=hp.get(id)
  if not kinds.has(id) or not (h is float or h is int) or not is_finite(float(h)) or h<=0 or not valid(data[id],kinds[id]):return false
  if data[id].heat>0 or data[id].burning:n+=1
 return n<=max_active
func restore(data:Dictionary)->void:
 states=data.duplicate(true);active.clear()
 for id in states:
  if states[id].heat>0 or states[id].burning:active[id]=true
