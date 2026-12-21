extends SceneTree
const World=preload("res://addons/mazat_structures/production_world.gd")
const Lod=preload("res://addons/mazat_structures/wall_lod_controller.gd")
func _initialize()->void:call_deferred("run")
func check(ok:bool,msg:String)->bool:
 if not ok:push_error(msg);quit(1)
 return ok
func run()->void:
 var list:Dictionary=JSON.parse_string(FileAccess.get_file_as_string("res://walls/index.json"))
 var passed:=0
 for row in list.assets:
  var folder:String="res://walls/"+str(row.id)
  var w:=World.new();w.structure_key="wall_"+str(passed);w.stress_enabled=false;w.fire_enabled=false;w.crack_visuals=false;w.enable_gpu=false;w.max_live_chunks=32;root.add_child(w)
  if not check(w.configure_supported(folder+"/manifest.json",folder+"/support.json",true)==OK,"Configure "+row.id):return
  var camera:=Camera3D.new();root.add_child(camera);camera.position=Vector3(0,1,100)
  var lod:=Lod.new();root.add_child(lod)
  if not check(lod.setup(w,camera,folder)==OK,"LOD setup "+row.id):return
  lod.update_lod(3)
  if not check(lod.levels.values().all(func(level):return level==2),"Far render LOD "+row.id):return
  var id:String=""
  for key in w.pieces:
   if w.kinds[key]==("glass" if row.family=="glass" else "steel" if row.family=="steel" else "wood" if row.family=="timber" else "concrete" if row.family in ["concrete","reinforced_concrete"] else "stone"):
    id=key;break
  if not check(not id.is_empty(),"Material "+row.id):return
  var piece:Node3D=w.pieces[id];var sha_key:String=piece.states.intact.sha256;var inputs:Array=w.snapshots[sha_key].inputs
  if not check(not inputs.is_empty() and inputs[0].kind==w.kinds[id],"Solver material "+row.id):return
  var hit:Vector3=piece.to_global(Vector3(.037,.043,0))
  if not check(w.queue_surface_hit(id,"wall_hit",hit,Vector3.BACK,Vector3(0,0,-40),999),"Impact enqueue "+row.id):return
  var event:Dictionary=await w.transaction_completed
  if not check(event.ok and w.health_map[id]<=0 and w.recipes.has(id) and w.field.records.size()>=2,"Runtime fracture "+row.id+" "+str(event)):return
  lod.update_lod(3)
  if not check(lod.levels.get(id)==0 and not lod.roots[0][id].visible and not lod.roots[1][id].visible,"Destroyed LOD not visible "+row.id):return
  print("PASS ",row.id," solver=",w.kinds[id]," fragments=",w.field.records.size()," triangles=",w.last_metrics.get("triangles",0))
  lod.queue_free();camera.queue_free();w.queue_free();await process_frame;await process_frame
  passed+=1
 print("PASS native wall fixtures: ",passed)
 quit()
