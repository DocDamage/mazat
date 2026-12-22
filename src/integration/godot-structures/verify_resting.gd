extends SceneTree
## Leaves whole buildings alone and requires every piece to stay sound, then
## overloads one steel member and requires it to bend. Pass kit folders after `--`.
const Assembly=preload("res://addons/mazat_structures/regional_building.gd")
const Deform=preload("res://addons/mazat_structures/deformation_model.gd")
# Stress updates per section. The old fixed yield point lost pieces within 150.
const UPDATES:=500
const FRAME_LIMIT:=90000
var camera:=Camera3D.new()
var updates:={}
func _initialize()->void:call_deferred("run")
func count(_rows:Dictionary,rid:String)->void:updates[rid]+=1
func fewest()->int:return updates.values().min()
func harmed(a:Node3D)->Array:
	var names:=[]
	for rid in a.worlds:
		var w:Node3D=a.worlds[rid]
		for id in w.pieces:
			var s:Dictionary=w.deformations[id]
			if w.health_map[id]<w.maximum[id] or s.plastic+s.buckle+s.crush+s.tear>0:names.append(rid+"/"+id)
	return names
func run()->void:
	root.add_child(camera)
	var folders:=OS.get_cmdline_user_args()
	if folders.is_empty():
		push_error("Pass at least one kit folder");quit(1);return
	for folder in folders:
		var a:=Assembly.new();root.add_child(a)
		if a.configure(folder,"resting",camera)!=OK:
			push_error("FAIL configure "+folder);quit(1);return
		# Tall buildings keep untouched sections asleep. Wake them all here, as a
		# section that has been hit once stays awake in play.
		a.sliced=false
		for w in a.worlds.values():w.set_process(true)
		updates.clear()
		for rid in a.worlds:
			updates[rid]=0;a.worlds[rid].stress_updated.connect(count.bind(rid))
		var frames:=0
		while fewest()<UPDATES and frames<FRAME_LIMIT and harmed(a).is_empty():
			for i in 60:await process_frame
			frames+=60
		var bad:=harmed(a)
		if not bad.is_empty() or fewest()<UPDATES:
			push_error("FAIL %s after %d updates and %d frames: %d harmed %s"%[folder,fewest(),frames,bad.size(),str(bad.slice(0,6))]);quit(1);return
		var bent:=""
		for id in a.worlds.main.pieces:
			var w:Node3D=a.worlds.main
			if w.kinds[id]!="steel" or not w.stress_rows.has(id) or w.stress_rows[id].ratio<.5:continue
			w.set_live_load(id,float(w.graph.nodes[id].capacity)*.35)
			var goal:int=updates.main+60
			while updates.main<goal:await process_frame
			if Deform.magnitude(w.deformations[id])<=.02:
				push_error("FAIL overloaded steel did not bend "+folder+" "+id);quit(1);return
			bent=id;break
		print("RESTING ",folder," sections=",a.worlds.size()," updates=",fewest()," frames=",frames," overloaded=",bent)
		a.free();await process_frame
	print("MAZAT RESTING BUILDINGS VERIFIED ",folders.size())
	quit(0)
