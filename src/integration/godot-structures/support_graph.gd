extends RefCounted
## Deterministic fictional support graph. Same dependency order and repeated
## collapse rule as src/kinds/structure/advanced/support-graph.js.
var records: Dictionary = {}
var nodes: Dictionary = {}
var order: Array = []
var profile: Dictionary = {}
var threshold: float
var visited: Dictionary = {}
var visiting: Dictionary = {}
static func positive(x: Variant) -> bool:
	return (x is float or x is int) and is_finite(float(x)) and x > 0 and x <= 1000000.0
static func valid_id(x: Variant) -> bool:
	if not x is String: return false
	var regex := RegEx.new()
	regex.compile("^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$")
	return regex.search(x) != null
func setup(manifest: Dictionary, raw: Dictionary) -> bool:
	records.clear(); nodes.clear(); order.clear(); visited.clear(); visiting.clear()
	if manifest.get("kind") != "structure" or manifest.get("version") != 1 or not manifest.get("pieces") is Array or manifest.pieces.size() < 1 or manifest.pieces.size() > 2000: return false
	if raw.get("kind") != "structure-support" or raw.get("version") != 1 or raw.get("kitRevision") != manifest.get("kitRevision") or raw.get("manifestSha256") != manifest.get("current", {}).get("sha256"): return false
	if not raw.get("nodes") is Array or not positive(raw.get("damagedCapacity")) or raw.damagedCapacity > 1 or not positive(manifest.get("damagedAt")) or manifest.damagedAt >= 1: return false
	profile = raw.duplicate(true); threshold = manifest.damagedAt
	for p in manifest.pieces:
		if not p is Dictionary or not valid_id(p.get("pieceId")) or records.has(p.pieceId) or not positive(p.get("maxHealth")) or not p.get("state") in ["intact","damaged","fractured"]: return false
		records[p.pieceId] = p
	if raw.nodes.size() != records.size(): return false
	for item in raw.nodes:
		if not item is Dictionary or not valid_id(item.get("id")) or not records.has(item.id) or nodes.has(item.id) or not positive(item.get("weight")) or not positive(item.get("capacity")) or not item.get("foundation") is bool or not item.get("supports") is Array or item.supports.size() > 16: return false
		if (item.foundation and not item.supports.is_empty()) or (not item.foundation and item.supports.is_empty()): return false
		var seen := {}
		for edge in item.supports:
			if not edge is Dictionary or not valid_id(edge.get("id")) or not records.has(edge.id) or edge.id == item.id or seen.has(edge.id) or not positive(edge.get("share")): return false
			seen[edge.id] = true
		var n: Dictionary = item.duplicate(true)
		n.supports.sort_custom(func(a,b): return a.id < b.id)
		nodes[n.id] = n
	var remaining := {}; var dependents := {}; var ready := []
	for id in nodes:
		remaining[id]=nodes[id].supports.size();dependents[id]=[]
		if remaining[id]==0:ready.append(id)
	for id in nodes:
		for edge in nodes[id].supports:dependents[edge.id].append(id)
	ready.sort()
	while not ready.is_empty():
		var id: String=ready.pop_front();order.append(id)
		for child in dependents[id]:
			remaining[child]-=1
			if remaining[child]==0:ready.append(child);ready.sort()
	return order.size()==nodes.size()
func state_for(id: String, hp: Dictionary) -> String:
	var h: float = hp[id]
	return "fractured" if h <= 0 else "damaged" if h <= float(records[id].maxHealth)*threshold else "intact"
func initial_health() -> Dictionary:
	var hp := {}
	for id in records:
		var p: Dictionary = records[id]
		hp[id] = 0.0 if p.state == "fractured" else float(p.maxHealth)*threshold if p.state == "damaged" else float(p.maxHealth)
	return hp
func solve(health: Dictionary) -> Dictionary:
	var hp := health.duplicate()
	var broken: Array = []
	for pass_index in range(order.size()+1):
		var rooted := {}; var loads := {}; var failed := {}
		for id in order:
			if hp[id] <= 0: continue
			var n: Dictionary = nodes[id]; var supported: bool = n.foundation
			for edge in n.supports:
				if rooted.has(edge.id): supported = true
			if supported: rooted[id] = true
			else: failed[id] = "unsupported"
			loads[id] = float(n.weight)
		for i in range(order.size()-1,-1,-1):
			var id: String = order[i]
			if not rooted.has(id): continue
			var total := 0.0
			for edge in nodes[id].supports:
				if rooted.has(edge.id): total += float(edge.share)
			if total > 0.0:
				for edge in nodes[id].supports:
					if rooted.has(edge.id): loads[edge.id] += float(loads[id])*float(edge.share)/total
		for id in order:
			if rooted.has(id):
				var cap: float = float(nodes[id].capacity)*(float(profile.damagedCapacity) if state_for(id,hp)=="damaged" else 1.0)
				if loads[id] > cap+0.00000001: failed[id] = "overload"
		if failed.is_empty(): return {"health":hp,"broken":broken,"loads":loads,"passes":pass_index}
		for id in order:
			if failed.has(id):
				hp[id] = 0.0
				broken.append({"id":id,"reason":failed[id],"pass":pass_index+1})
	return {}
