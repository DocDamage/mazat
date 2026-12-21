extends SceneTree
const World=preload("res://addons/mazat_structures/stress_world.gd")
const Model=preload("res://addons/mazat_structures/stress_model.gd")
func _initialize():call_deferred("run")
func check(ok:bool,msg:String)->bool:
	if not ok:push_error(msg);quit(1)
	return ok
func frames(n:int)->void:
	for i in n:await process_frame
func run():
	Engine.max_fps=60
	var nodes={"a":{"weight":1,"capacity":10,"foundation":true,"supports":[]},"b":{"weight":1,"capacity":10,"foundation":true,"supports":[]},"roof":{"weight":12,"capacity":20,"foundation":false,"supports":[{"id":"a","share":1},{"id":"b","share":1}]},"top":{"weight":1,"capacity":10,"foundation":false,"supports":[{"id":"roof","share":1}]}}
	var order=["a","b","roof","top"]
	var mx={"a":100.0,"b":100.0,"roof":100.0,"top":100.0}
	var kinds={"a":"stone","b":"stone","roof":"concrete","top":"glass"}
	var a:=Model.evaluate(order,nodes,mx,kinds,mx,{},.2,8)
	if not check(absf(a.rows.a.load-7.5)<.001 and a.operations.is_empty(),"shared load"):return
	var hp:=mx.duplicate();hp.a=0
	var b:=Model.evaluate(order,nodes,mx,kinds,hp,{},.2,8)
	if not check(b.rows.b.load==14 and b.operations.size()==1 and b.operations[0].id=="b","redistribution"):return
	hp.b=0
	var c:=Model.evaluate(order,nodes,mx,kinds,hp,{},.2,8)
	if not check(c.rows.roof.reason=="unsupported" and c.rows.top.reason=="unrooted" and c.operations.size()==1,"progressive dependency layer"):return
	hp.roof=0
	var d:=Model.evaluate(order,nodes,mx,kinds,hp,{},.2,8)
	if not check(d.operations[0].id=="top","next dependency layer"):return
	var lateral:=Model.evaluate(order,nodes,mx,kinds,mx,{"roof":{"weight":0.0,"shear":20.0,"bending":20.0}},.2,8)
	if not check(lateral.rows.roof.shear_ratio>1.0 and lateral.rows.roof.bending_ratio>1.0 and not lateral.operations.is_empty(),"lateral moment load"):return
	var big_order:=[];var big_nodes:={};var big_hp:={};var big_kinds:={}
	for i in 2000:
		var id:=str(i);big_order.append(id);big_hp[id]=100.0;big_kinds[id]="stone"
		big_nodes[id]={"weight":1,"capacity":10,"foundation":true,"supports":[]}
	var start:=Time.get_ticks_usec()
	var large:=Model.evaluate(big_order,big_nodes,big_hp,big_kinds,big_hp,{},.2,8)
	print("MODEL 2000 nodes ms=",float(Time.get_ticks_usec()-start)/1000.0," rows=",large.rows.size())
	var w:=World.new();root.add_child(w);w.repair_actor_mask=2;w.forced_quality=0;w.max_live_chunks=32
	w.stress_enabled=false
	if not check(w.configure_supported("res://manifest.json","res://support.json",true)==OK,"configure"):return
	await physics_frame
	var target:String=w.pieces.keys()[0]
	if w.pieces.has("slab_0_0_0"):target="slab_0_0_0"
	var p:Node3D=w.pieces[target]
	var amount:float=w.maximum[target]*.10
	w.queue_surface_hit(target,"small",p.global_position+Vector3(.03,.01,.02),Vector3.UP,Vector3.ZERO,amount)
	var first:Dictionary=await w.transaction_completed
	if not check(first.ok and w.health_map[target]>0 and w.health_map[target]<w.maximum[target],"small damage progressive"):return
	await frames(25)
	if not check(w.display.assigned.has(target),"crack overlay assigned"):return
	w.set_live_forces(target,1.0,2.0,3.0)
	var saved:Dictionary=JSON.parse_string(JSON.stringify(w.save_supported()))
	var old_hp:float=w.health_map[target]
	w.queue_free();await process_frame
	var fresh:=World.new();root.add_child(fresh);fresh.repair_actor_mask=2;fresh.forced_quality=0;fresh.stress_enabled=false;fresh.max_live_chunks=32
	if not check(fresh.configure_supported("res://manifest.json","res://support.json",true)==OK and fresh.restore_supported(saved)==OK and is_equal_approx(fresh.health_map[target],old_hp) and fresh.live_loads[target].shear==2.0,"crack save restore"):return
	fresh.queue_surface_hit(target,"small",Vector3.ZERO,Vector3.UP,Vector3.ZERO,amount)
	var replay:Dictionary=await fresh.transaction_completed
	if not check(replay.get("duplicate",false),"replayed impact"):return
	# Apply actual gameplay load instead of additional direct damage.
	if not check(fresh.set_live_forces(target,float(fresh.graph.nodes[target].capacity)*4.0,0.0,0.0),"set extra load"):return
	fresh.stress_enabled=true
	var counts:=0;var partial:=false;var last_hp:=old_hp;var timings:=[];var stamp:=Time.get_ticks_usec();var peak_worker:=0.0
	while fresh.health_map[target]>0 and counts<1200:
		await process_frame
		var now:=Time.get_ticks_usec();timings.append((now-stamp)/1000.0);stamp=now;counts+=1
		peak_worker=maxf(peak_worker,fresh.stress_metrics.get("worker_ms",0.0))
		var h:float=fresh.health_map[target]
		if h>0 and h<last_hp:partial=true
		last_hp=h
	if not check(partial and fresh.health_map[target]<=0 and fresh.recipes.has(target),"overload caused progressive damage and actual fracture "+str(fresh.last_failure)):return
	var logical:int=fresh.field.records.size()
	if not check(logical>=2 and fresh.field.physics_count<=32,"fracture preserves V12 budget"):return
	var dependent:=""
	for id in fresh.graph.order:
		var links:Array=fresh.graph.nodes[id].supports
		if links.size()==1 and links[0].id==target:dependent=id;break
	if dependent!="":
		var dependent_hp:float=fresh.health_map[dependent]
		var wait:=0
		while fresh.health_map[dependent]>=dependent_hp and wait<600:
			await process_frame;wait+=1
		if not check(fresh.health_map[dependent]<dependent_hp,"unsupported descendant progressively damaged"):return
	fresh.stress_enabled=false
	while not fresh.active_event.is_empty() or not fresh.pending.is_empty():await process_frame
	var stress_count:int=fresh.stress_events;var peak_bodies:int=fresh.field.peak_physics
	var partial_save:Dictionary=JSON.parse_string(JSON.stringify(fresh.save_supported()))
	var saved_fragments:int=fresh.field.records.size()
	var saved_health:Dictionary=fresh.health_map.duplicate()
	fresh.queue_free();await process_frame
	var restored:=World.new();root.add_child(restored);restored.repair_actor_mask=2;restored.stress_enabled=false
	if not check(restored.configure_supported("res://manifest.json","res://support.json",true)==OK and restored.restore_supported(partial_save)==OK and restored.field.records.size()==saved_fragments and restored.health_map==saved_health,"mid-collapse save restore"):return
	fresh=restored
	timings.sort()
	print("WORLD target=",target," material=",fresh.kinds[target]," stress_events=",stress_count," logical=",logical," dependent=",dependent," frames=",counts," p50_ms=",timings[int(timings.size()*.5)]," p95_ms=",timings[int(timings.size()*.95)]," max_ms=",timings.back()," peak_worker_ms=",peak_worker," peak_physics=",peak_bodies)
	print("PASS material-scaled hit, visible crack assignment, save/replay, load fatigue and actual fracture, progressive unsupported damage")
	fresh.queue_free();await process_frame;quit()
