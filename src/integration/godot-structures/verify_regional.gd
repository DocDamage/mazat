extends SceneTree
## Test the actual exported regional folders, their snapshots, and support failure.
const Assembly=preload("res://addons/mazat_structures/regional_building.gd")
var assemblies:=0
var regions:=0
var checked_count:=0
var camera:=Camera3D.new()

func _initialize()->void:call_deferred("run")
func check(condition:bool,message:String)->bool:
 checked_count+=1
 if not condition:
  push_error(message)
  quit(1)
 return condition

func instantiate_assembly(folder:String)->Node3D:
 var a:=Assembly.new();root.add_child(a)
 var err:=a.configure(folder,"v58test",camera)
 if not check(err==OK,"Configure "+folder+" "+error_string(err)):return null
 # Freeze autonomous stress only for this focused graph test. Asynchronous
 # geometry preparation, actual collider swaps and debris are still enabled.
 for w in a.worlds.values():
  w.stress_enabled=false
  w.fire_enabled=false
  w.secondary_enabled=false
  w.enable_gpu=false
  if is_instance_valid(w.destruction_effects):w.destruction_effects.audio_enabled=false
 return a

func check_fixture(folder:String)->bool:
 var a:=instantiate_assembly(folder)
 if a==null:return false
 if not check(a.worlds.size()>1 and a.worlds.size()<=24,"Regional assembly size"):return false
 var primary:Node3D=a.worlds.main
 var requires:=[]
 var target_region:=""
 var target_id:=""
 var count:=0
 for rid in a.worlds:
  var w:Node3D=a.worlds[rid]
  regions+=1;count+=w.pieces.size()
  if not check(w.pieces.size()<=96 and w.secondary_director==a.director and w.shockwaves==primary.shockwaves,"Shared director and bounded regional graphs"):return false
  var id:String=w.pieces.keys()[0]
  var collider:StaticBody3D=w.pieces[id].active.find_children("*","StaticBody3D",true,false)[0]
  var hit:Dictionary=a.target_for(collider)
  if not check(hit.get("region")==rid and hit.get("id")==id,"Matching regional pick "+rid):return false
  a.controllers[rid].update_lod(3)
  if rid!="main" and not a.links[rid].is_empty() and target_id.is_empty():
   target_id=a.links[rid].keys()[0];target_region=rid
   requires=a.links[rid][target_id].duplicate(true)
 if not check(not requires.is_empty(),"Missing cross-region support "+folder):return false
 var snapshot:Dictionary=a.save_supported()
 if not check(snapshot.ok,"Initial regional snapshot"):return false
 a.free()
 var restored:=instantiate_assembly(folder)
 if restored==null:return false
 var copy:Dictionary=JSON.parse_string(JSON.stringify(snapshot))
 copy.topology="invalid"
 if not check(restored.restore_supported(copy)==ERR_INVALID_DATA,"Refuse mismatched topology"):return false
 copy.topology=snapshot.topology
 if not check(restored.restore_supported(copy)==OK,"Restore all regions"):return false
 # Drop every upstream support of one external root. Each transaction uses
 # live worker cutting. Redundant supports must prevent early collapse.
 var secondary:Node3D=restored.worlds[target_region]
 for pair in requires:
  var source:Node3D=restored.worlds[pair[0]]
  var p:Node3D=source.pieces[pair[1]]
  if not check(restored.supported(target_region,target_id),"Redundant support disappeared"):return false
  if not check(source.queue_surface_hit(pair[1],"verify_upstream_"+str(checked_count),p.global_position,Vector3.UP,Vector3.DOWN*12,999),"Lost support admission"):return false
  var result:Dictionary=await source.transaction_completed
  if not check(result.ok and source.health_map[pair[1]]==0,"Upstream fracture "+str(result)):return false
 if not check(not restored.supported(target_region,target_id),"Support relation survived destruction"):return false
 for frame in 360:
  if secondary.health_map[target_id]==0:break
  await process_frame
 if not check(secondary.health_map[target_id]==0 and secondary.recipes.has(target_id),"Cross-region collapse "+target_region+"/"+target_id):return false
 if not check(restored.director.peak_physical<=48,"Shared debris cap"):return false
 print("PASS regional building ",folder," regions=",snapshot.states.size()," modules=",count," detached=",target_region,"/",target_id)
 var damaged:Dictionary=restored.save_supported()
 for frame in 360:
  if damaged.ok:break
  await process_frame
  damaged=restored.save_supported()
 if not check(damaged.ok,"Damaged state settles across regions"):return false
 restored.free()
 var reopened:=instantiate_assembly(folder)
 if reopened==null:return false
 var damaged_copy:Dictionary=JSON.parse_string(JSON.stringify(damaged))
 if not check(reopened.restore_supported(damaged_copy)==OK and reopened.worlds[target_region].health_map[target_id]==0,"Reload structural collapse "+folder):return false
 reopened.free()
 return true

func run()->void:
 root.add_child(camera);camera.position=Vector3(0,12,30)
 var catalog:Dictionary=JSON.parse_string(FileAccess.get_file_as_string("res://construction/index.json"))
 for row in catalog.assets:
  var folder:String="res://construction/"+row.id
  if not FileAccess.file_exists(folder+"/regions.json"):continue
  var meta:Dictionary=JSON.parse_string(FileAccess.get_file_as_string(folder+"/regions.json"))
  if meta.regions.size()<2:continue
  if not await check_fixture(folder):return
  assemblies+=1
  await process_frame
 if not check(assemblies>0,"No multi-region construction fixtures supplied"):return
 camera.free()
 for i in 4:await process_frame
 print("PASS native regional tests: ",assemblies," buildings, ",regions," regions, ",checked_count," checks")
 quit()
