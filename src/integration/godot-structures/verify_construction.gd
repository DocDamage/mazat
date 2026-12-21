extends SceneTree
const World=preload("res://addons/mazat_structures/production_world.gd")
const Lod=preload("res://addons/mazat_structures/wall_lod_controller.gd")
func _initialize()->void:call_deferred("run")
func check(ok:bool,msg:String)->bool:
 if not ok:push_error(msg);quit(1)
 return ok
func run()->void:
 var catalog:Dictionary=JSON.parse_string(FileAccess.get_file_as_string("res://construction/index.json"))
 var passed:=0
 for row in catalog.assets:
  var folder:String="res://construction/"+str(row.id)
  var w:=World.new();w.structure_key="construction_"+str(passed);w.stress_enabled=false;w.fire_enabled=false;w.crack_visuals=false;w.enable_gpu=false;w.max_live_chunks=32;root.add_child(w)
  if not check(w.configure_supported(folder+"/manifest.json",folder+"/support.json",true)==OK,"Configure "+row.id):return
  var camera:=Camera3D.new();root.add_child(camera);camera.position=Vector3(0,1,100)
  var lod:=Lod.new();root.add_child(lod)
  if not check(lod.setup(w,camera,folder)==OK,"LOD "+row.id):return
  lod.update_lod(3)
  for key in w.pieces:
   if not check(lod.levels.get(key)==(0 if w.pieces[key].has_meta("mechanism_moving") else 2),"Far LOD "+row.id+"/"+key):return
  # Select a leaf to test arbitrary mesh fracture without intentionally collapsing entire building.
  var profile:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(folder+"/support.json"))
  var parents:Dictionary={}
  for n in profile.nodes:
   for a in n.supports:parents[a.id]=true
  var id:String=""
  for n in profile.nodes:
   if not parents.has(n.id):id=n.id;break
  if row.type=="column":id="shaft"
  if row.type=="water_tower":id="tank"
  if not check(not id.is_empty(),"Leaf "+row.id):return
  var piece:Node3D=w.pieces[id];var spec:Dictionary=piece.states.intact
  var dimensions:=Vector3(1,1,1)
  if not spec.colliders.is_empty():dimensions=Vector3(spec.colliders[0].size[0],spec.colliders[0].size[1],spec.colliders[0].size[2])
  var axis:=dimensions.min_axis_index()
  var local:=Vector3.ZERO;local[axis]=dimensions[axis]*.47
  var normal:=Vector3.ZERO;normal[axis]=1
  if not check(w.queue_surface_hit(id,"construction_hit",piece.to_global(local),piece.global_basis*normal,-(piece.global_basis*normal)*30,999),"Queue "+row.id):return
  var result:Dictionary=await w.transaction_completed
  if not check(result.ok and w.health_map[id]<=0 and w.recipes.has(id) and w.field.records.size()>=2,"Fracture "+row.id+" "+str(result)):return
  lod.update_lod(3)
  if not check(lod.levels.get(id)==0,"Destroyed proxy "+row.id):return
  print("PASS ",row.id," module=",id," fragments=",w.field.records.size())
  lod.queue_free();camera.queue_free();w.queue_free();await process_frame;await process_frame
  passed+=1
 print("PASS native construction fixtures: ",passed)
 quit()
