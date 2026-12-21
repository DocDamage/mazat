extends RefCounted
# Calibrated game units, NOT engineering strength values. Capacity and weight
# come from the explicit authored support graph; stiffness is relative.
const MATERIALS={
	"stone":{"impact":1.0,"stiffness":1.0,"residual":.13,"exponent":1.3,"fatigue":.24,"fall":.90,"mode":0,"shards":5},
	"concrete":{"impact":.85,"stiffness":1.15,"residual":.20,"exponent":1.15,"fatigue":.18,"fall":.85,"mode":0,"shards":5},
	"wood":{"impact":.70,"stiffness":.55,"residual":.30,"exponent":.85,"fatigue":.12,"fall":.65,"mode":1,"shards":3},
	"glass":{"impact":1.85,"stiffness":.90,"residual":.04,"exponent":1.8,"fatigue":.55,"fall":1.8,"mode":2,"shards":7},
	"steel":{"impact":.40,"stiffness":1.6,"residual":.44,"exponent":.70,"fatigue":.08,"fall":.55,"mode":3,"shards":2}
}
static func infer(name:String,fallback:String)->String:
	name=name.to_lower()
	if "steel" in name or "metal" in name:return "steel"
	if "glass" in name and not "window" in name:return "glass"
	if "timber" in name or "wood" in name or "deck" in name:return "wood"
	if "concrete" in name or "floor" in name:return "concrete"
	if "stone" in name or "masonry" in name or "window" in name or "arch" in name:return "stone"
	return fallback if MATERIALS.has(fallback) else "stone"

# Pure worker data. Topological load transfer follows only the explicit
# authored DAG; no all-pairs checks or physics-server access.
static func evaluate(order:Array,nodes:Dictionary,maximum:Dictionary,kinds:Dictionary,hp:Dictionary,extra:Dictionary,dt:float,cap:int,deform_factors:Dictionary={},thermal_damage:Dictionary={})->Dictionary:
	var alive:={};var rooted:={};var load:={};var capacity:={};var stiffness:={};var rows:={};var shear:={};var bending:={};var residual:={}
	for id in order:
		if hp[id]<=0:continue
		var n:Dictionary=nodes[id];var m:Dictionary=MATERIALS[kinds[id]]
		var fraction:=clampf(hp[id]/maximum[id],0,1)
		alive[id]=true
		residual[id]=(m.residual+(1.0-m.residual)*pow(fraction,m.exponent))*float(deform_factors.get(id,1.0))
		capacity[id]=float(n.capacity)*residual[id]
		stiffness[id]=float(m.stiffness)*maxf(.04,fraction*fraction)*float(deform_factors.get(id,1.0))
		var external=extra.get(id,0.0)
		load[id]=float(n.weight)+float(external.get("weight",0.0) if external is Dictionary else external)
		shear[id]=float(external.get("shear",0.0) if external is Dictionary else 0.0)
		bending[id]=float(external.get("bending",0.0) if external is Dictionary else 0.0)
		if n.foundation:rooted[id]=true
		else:
			for edge in n.supports:
				if rooted.has(edge.id):rooted[id]=true;break
	for i in range(order.size()-1,-1,-1):
		var id=order[i]
		if not rooted.has(id):continue
		var supports:Array=nodes[id].supports;var sum:=0.0
		for edge in supports:
			if rooted.has(edge.id):sum+=float(edge.share)*stiffness[edge.id]
		if sum>0:
			for edge in supports:
				if rooted.has(edge.id):
					var fraction:float=float(edge.share)*stiffness[edge.id]/sum
					load[edge.id]+=float(load[id])*fraction
					shear[edge.id]+=float(shear[id])*fraction
					bending[edge.id]+=float(bending[id])*fraction
	var candidates:=[]
	for id in order:
		if not alive.has(id):continue
		var n:Dictionary=nodes[id];var m:Dictionary=MATERIALS[kinds[id]]
		var local_support:bool=n.foundation
		for edge in n.supports:
			if alive.has(edge.id):local_support=true;break
		var axial:float=load[id]/capacity[id]
		var lateral:float=shear[id]/(float(n.get("shearCapacity",n.capacity*.65))*residual[id])
		var moment:float=bending[id]/(float(n.get("bendingCapacity",n.capacity*.55))*residual[id])
		var ratio:=Vector3(axial,lateral,moment).length()
		var amount:=0.0;var reason:="stable"
		if not local_support:
			# Sequential loss of support propagates one dependency layer at
			# a time. Unsupported modules hang briefly in the game model.
			amount=maximum[id]*m.fall*dt;reason="unsupported"
		elif not rooted.has(id):reason="unrooted"
		elif ratio>1.0:
			amount=maximum[id]*m.fatigue*clampf(.25+(ratio-1.0)*1.6,.25,4.0)*dt;reason="overload"
		# Repeated subcritical load near yield causes much slower damage.
		elif ratio>.88 and hp[id]<maximum[id]*.98:
			amount=maximum[id]*m.fatigue*.035*((ratio-.88)/.12)*dt;reason="fatigue"
		var heat_damage:float=maximum[id]*float(thermal_damage.get(id,0.0))*dt
		if heat_damage>amount:amount=heat_damage;reason="thermal"
		rows[id]={"load":load[id],"capacity":capacity[id],"ratio":ratio,"shear":shear[id],"bending":bending[id],"axial_ratio":axial,"shear_ratio":lateral,"bending_ratio":moment,"rooted":rooted.has(id),"reason":reason,"crack":1.0-hp[id]/maximum[id]}
		if amount>0:
			var damage:=minf(hp[id],amount)
			candidates.append({"id":id,"amount":damage,"reason":reason,"priority":(4.0 if not local_support else 0.0)+damage/maximum[id]})
	candidates.sort_custom(func(a,b):return a.priority>b.priority if a.priority!=b.priority else a.id<b.id)
	var ops:=[]
	for i in mini(cap,candidates.size()):
		var c:Dictionary=candidates[i]
		ops.append({"id":c.id,"amount":c.amount,"reason":c.reason})
	return {"rows":rows,"operations":ops,"waiting":candidates.size()}
