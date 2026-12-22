extends RefCounted
# Relative game-tuning parameters, not engineering material constants.
const MATERIAL={
	"steel":{"yield":.55,"elastic":.30,"plastic":.56,"buckle":.65,"tear":.42,"ductility":1.0},
	"wood":{"yield":.69,"elastic":.17,"plastic":.19,"buckle":.29,"tear":.27,"ductility":.40},
	"concrete":{"yield":.86,"elastic":.05,"plastic":.035,"buckle":.07,"tear":.15,"ductility":.10},
	"stone":{"yield":.90,"elastic":.025,"plastic":.022,"buckle":.04,"tear":.12,"ductility":.06},
	"glass":{"yield":.94,"elastic":.012,"plastic":.003,"buckle":.015,"tear":.22,"ductility":.015}
}
static func blank()->Dictionary:
	return {"elastic":0.0,"plastic":0.0,"buckle":0.0,"crush":0.0,"tear":0.0,"direction":[1.0,0.0,0.0]}
static func valid(s:Variant)->bool:
	if not s is Dictionary or s.size()!=6:return false
	for k in ["elastic","plastic","buckle","crush","tear"]:
		var n=s.get(k)
		if not (n is int or n is float) or not is_finite(float(n)) or n<0 or n>1:return false
	var d=s.get("direction")
	if not d is Array or d.size()!=3:return false
	for n in d:
		if not (n is int or n is float) or not is_finite(float(n)) or absf(n)>1:return false
	return absf(Vector3(d[0],d[1],d[2]).length()-1.0)<.01
static func magnitude(s:Dictionary)->float:
	return maxf(maxf(s.elastic+s.plastic,s.buckle),maxf(s.crush,s.tear))
# A sound member never bends under the load it was authored to carry at rest.
# Its yield point keeps a quarter of the reserve above that load, so members
# still bend after losing neighbours, health or capacity.
static func yield_point(kind:String,resting:float)->float:
	var rest:=clampf(resting,0,1)
	return maxf(float(MATERIAL[kind].yield),rest+(1.0-rest)*.25)
static func advance(old:Dictionary,kind:String,row:Dictionary,damage:float,dt:float,resting:=0.0)->Dictionary:
	var m:Dictionary=MATERIAL[kind];var state:=old.duplicate(true)
	var limit:=yield_point(kind,resting)
	var axial:=clampf(float(row.get("axial_ratio",0.0)),0,4)
	var bend:=clampf(float(row.get("bending_ratio",0.0))+float(row.get("shear_ratio",0.0))*.65,0,4)
	var ratio:=clampf(float(row.get("ratio",0.0)),0,4)
	var yield_load:=maxf(0,ratio-limit)
	var target:=clampf((bend*.60+axial*.08+damage*.20)*m.elastic,0,.45)
	state.elastic=move_toward(state.elastic,target,dt*2.2)
	state.plastic=clampf(state.plastic+dt*yield_load*m.plastic*(.25+bend*.55),0,.64)
	state.buckle=clampf(state.buckle+dt*maxf(0,axial-limit)*m.buckle*.32,0,.60)
	state.crush=clampf(state.crush+dt*maxf(0,axial-limit)*m.ductility*.13,0,.35)
	# Ductile tear begins after accumulated strain; brittle materials crack
	# late, immediately preceding their ordinary V13 break threshold.
	var strain:=maxf(state.plastic+state.buckle*.65,damage*.80)
	state.tear=clampf(state.tear+dt*maxf(0,strain-(.25 if kind=="steel" else .44))*m.tear*2.0,0,1)
	return state
static func impact(old:Dictionary,kind:String,fraction:float,direction:Vector3)->Dictionary:
	var m:Dictionary=MATERIAL[kind];var state:=old.duplicate(true)
	var f:=clampf(fraction,0,1)
	state.plastic=clampf(state.plastic+f*m.plastic*.7,0,.64)
	state.buckle=clampf(state.buckle+f*m.buckle*.18,0,.60)
	state.tear=clampf(state.tear+maxf(0,f-.12)*m.tear*.75,0,1)
	if direction.length_squared()>.001:
		var n:=direction.normalized()
		state.direction=[n.x,n.y,n.z]
	return state

# Buckled/necked members lose effective section stiffness and load capacity.
# The normalized factor is a game mechanic, never a real load rating.
static func capacity_factor(s:Dictionary)->float:
	return clampf(1.0-.45*maxf(0,s.tear-.10)-.35*maxf(0,s.buckle-.10)-.25*maxf(0,s.plastic-.30),.45,1.0)
