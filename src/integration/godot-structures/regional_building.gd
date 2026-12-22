extends Node3D
## V58 regional assembly. Regions share a director, stay in the same coordinate
## system, and keep independent fracture workers and bounded support graphs.
## Configure and restore on a fresh instance during a host's loading screen.
const District=preload("res://addons/mazat_structures/district.gd")
var pigments:Dictionary={}
const Paint=preload("res://addons/mazat_structures/painted_finish.gd")
const World=preload("res://addons/mazat_structures/production_world.gd")
const Director=preload("res://addons/mazat_structures/secondary_director.gd")
const LOD=preload("res://addons/mazat_structures/wall_lod_controller.gd")
const Support=preload("res://addons/mazat_structures/support_graph.gd")
const Network=preload("res://addons/mazat_structures/utility_network.gd")
var network:=Network.new()
const MAX_REGIONS:=24
const MAX_TOWER_REGIONS:=21
const WORK_SLOTS:=4
var sliced:=false
var camera:Camera3D
var load_root:=""
var descriptors:Array=[]
var load_cursor:=0
var order:Array=[]
var step_cursor:=0
var lod_cursor:=0
var lod_budget:=0.0
var active_worlds:=0
var peak_transactions:=0
const MAX_PIECES:=96
var worlds:Dictionary={}
var controllers:Dictionary={}
var links:Dictionary={}
var director:Node
var owns_director:=false
var assembly_key:=""
var topology:=""
var reconcile:=false
var fire_clock:=0.0
var heat_edges:Array=[]
var heat_cursor:=0
var broken_supports:=0
var ready_for_events:=false
signal region_committed(region_id:String,result:Dictionary)

func clear()->void:
 ready_for_events=false
 network=Network.new()
 for lod in controllers.values():
  if is_instance_valid(lod):lod.free()
 for w in worlds.values():
  if is_instance_valid(w):w.free()
 if owns_director and is_instance_valid(director):director.free()
 pigments.clear()
 worlds.clear();controllers.clear();links.clear();heat_edges.clear()
 descriptors.clear();order.clear();load_cursor=0;step_cursor=0;lod_cursor=0;lod_budget=0;camera=null
 director=null;owns_director=false;reconcile=false;heat_cursor=0;fire_clock=0;broken_supports=0

func abort(code:Error)->Error:
 clear()
 return code

func configure(folder:String,key:String,view:Camera3D=null,shared:Node=null)->Error:
 var err:=begin_load(folder,key,view,shared)
 if err!=OK:return err
 while not ready_for_events:
  err=load_next()
  if err!=OK:return err
 return OK

# Streaming host API. Call load_next once per loading frame after begin_load.
# No gameplay input is accepted while only part of the structure exists.
func begin_load(folder:String,key:String,view:Camera3D=null,shared:Node=null)->Error:
 if not is_inside_tree() or not worlds.is_empty() or not descriptors.is_empty():return ERR_ALREADY_IN_USE
 if not Support.valid_id(key) or key.length()>44:return ERR_INVALID_PARAMETER
 var metadata:=folder.path_join("regions.json")
 var spec:Variant={"version":1,"regions":[{"id":"main","path":".","links":[]}]}
 if FileAccess.file_exists(metadata):
  spec=JSON.parse_string(FileAccess.get_file_as_string(metadata))
 if not spec is Dictionary or spec.get("version")!=1 or not spec.get("regions") is Array:return ERR_INVALID_DATA
 if spec.regions.size()<1 or spec.regions.size()>MAX_REGIONS:return ERR_INVALID_DATA
 topology=JSON.stringify(spec).sha256_text()
 assembly_key=key
 director=shared
 if director==null:
  director=Director.new();director.max_global_physics=48
  owns_director=true;add_child(director)
 elif not director is Director or not director.is_inside_tree():return abort(ERR_INVALID_PARAMETER)
 if spec.get("storeys",0)>4 and spec.regions.size()>MAX_TOWER_REGIONS:return abort(ERR_INVALID_DATA)
 camera=view;descriptors=spec.regions;load_root=folder
 sliced=descriptors.size()>4
 return OK

func load_next()->Error:
 if descriptors.is_empty() or load_cursor>=descriptors.size():return ERR_UNCONFIGURED
 var row:Variant=descriptors[load_cursor]
 if not row is Dictionary or not Support.valid_id(row.get("id")) or not row.get("links",[]) is Array:return abort(ERR_INVALID_DATA)
 var rid:String=row.id
 if worlds.has(rid) or rid.length()>32 or row.get("links",[]).size()>MAX_PIECES*8:return abort(ERR_INVALID_DATA)
 if worlds.is_empty() and (rid!="main" or not row.get("links",[]).is_empty()):return abort(ERR_INVALID_DATA)
 # Only direct region descendants are accepted. Never resolve arbitrary paths.
 if row.get("path")!=("." if rid=="main" else "regions/"+rid):return abort(ERR_INVALID_DATA)
 var base:=load_root if rid=="main" else load_root.path_join(row.path)
 var manifest_file:=base.path_join("manifest.json")
 var support_file:=base.path_join("support.json")
 if not FileAccess.file_exists(manifest_file) or not FileAccess.file_exists(support_file):return abort(ERR_FILE_NOT_FOUND)
 if row.has("hashes"):
  if not row.hashes is Dictionary:return abort(ERR_INVALID_DATA)
  for name in ["manifest.json","support.json","asset.json"]:
   if row.hashes.get(name)!=FileAccess.get_sha256(base.path_join(name)):return abort(ERR_FILE_CORRUPT)
 var manifest:Variant=JSON.parse_string(FileAccess.get_file_as_string(manifest_file))
 if not manifest is Dictionary or not manifest.get("pieces") is Array or manifest.pieces.size()>MAX_PIECES:return abort(ERR_INVALID_DATA)
 var w:=World.new()
 w.shares_network=true;w.network=network
 w.name="Region_"+rid;w.structure_key=assembly_key+"_"+rid;w.secondary_director=director
 w.max_live_chunks=32;w.virtual_floor_y=-.1;w.repair_actor_mask=2;w.debris_mask=7
 w.prewarm_pool=mini(32,ceili(48.0/descriptors.size()))
 w.worker_limit=maxi(1,floori(4.0/descriptors.size()))
 w.upload_budget_ms=2.0/descriptors.size()
 w.uploads_per_frame=1;w.max_logical_debris=768
 w.process_mode=Node.PROCESS_MODE_DISABLED
 worlds[rid]=w;order.append(rid);add_child(w)
 var err:=w.configure_supported(manifest_file,support_file,true)
 if err!=OK:return abort(err)
 if sliced and load_cursor>=2 and w.gpu_lane!=null:
  # A RenderingDevice lane owns a dedicated thread. Keep two warm and
  # run the other regions through the shared bounded CPU worker pool.
  w.gpu_lane.close();w.gpu_lane=null;w.render_gpu=false
 if camera!=null:
  var controller:=LOD.new()
  controllers[rid]=controller;add_child(controller)
  err=controller.setup(w,camera,base)
  if err!=OK:return abort(err)
  if sliced:
   controller.set_process(false)
   controller.update_lod(2)
 if FileAccess.file_exists(base.path_join("district.json")):
  err=District.apply(w,base,load_root,pigments)
  if err!=OK:return abort(err)
 if FileAccess.file_exists(base.path_join("finish.json")) or FileAccess.file_exists(base.path_join("finish.glb")):
  var paint:=Paint.new()
  paint.name="PaintedFinish"
  w.add_child(paint)
  err=paint.mount(w,base,camera,controllers.get(rid))
  if err!=OK:return abort(err)
 links[rid]={}
 for edge in row.get("links",[]):
  if not edge is Dictionary or not w.pieces.has(edge.get("id")):return abort(ERR_INVALID_DATA)
  var origin:Variant=edge.get("region","main")
  if origin==rid or not worlds.has(origin) or not worlds[origin].pieces.has(edge.get("source")):return abort(ERR_INVALID_DATA)
  if not links[rid].has(edge.id):links[rid][edge.id]=[]
  var refs:Array=links[rid][edge.id]
  if refs.has([origin,edge.source]) or refs.size()>=8:return abort(ERR_INVALID_DATA)
  refs.append([origin,edge.source])
  heat_edges.append([rid,edge.id,origin,edge.source])
 w.transaction_completed.connect(on_transaction.bind(rid))
 load_cursor+=1
 if load_cursor<descriptors.size():return OK
 for world in worlds.values():
  world.process_mode=Node.PROCESS_MODE_INHERIT
  if sliced:world.set_process(false)
 if not network.setup(worlds):return abort(ERR_INVALID_DATA)
 ready_for_events=true
 return OK

func on_transaction(result:Dictionary,rid:String)->void:
 # Recheck support on state transitions, including repairs. At most one
 # linked root can queue per frame. Existing stress handles descendants.
 if result.get("ok",false) and not result.get("changes",[]).is_empty():
  reconcile=true
  if sliced and controllers.has(rid):controllers[rid].update_lod(worlds[rid].policy.level)
 region_committed.emit(rid,result)

func supported(rid:String,id:String)->bool:
 if not links.has(rid):return false
 if not links[rid].has(id):return true
 for source in links[rid][id]:
  if worlds[source[0]].health_map[source[1]]>0:return true
 return false

func resolve_supports()->void:
 reconcile=false
 for rid in links:
  var w:Node3D=worlds[rid]
  for id in links[rid]:
   if w.health_map[id]<=0 or supported(rid,id):continue
   reconcile=true
   if not w.pending.is_empty() or not w.active_event.is_empty():break
   var p:Node3D=w.pieces[id]
   var event_id:="region_"+str(w.sequence+1)+"_"+str(id)
   if w.queue_surface_hit(id,event_id,p.global_position,Vector3.UP,Vector3.DOWN*12,999):
    broken_supports+=1
    return

# A fixed work budget prevents a large number of connections from causing
# unbounded thermal scans. The original heat solver handles each side locally.
func pass_heat(a:Node3D,source:String,b:Node3D,target:String)->void:
 if not a.fire_enabled or not b.fire_enabled or b.task>=0 or not b.active_event.is_empty():return
 var state:Dictionary=a.thermal.states.get(source,{})
 if not state.get("burning",false) or b.health_map[target]<=0:return
 var delta:=float(state.heat)-float(b.thermal.states.get(target,{}).get("heat",0))
 if delta>.12:b.expose_heat(target,delta*.18)

func slice_worlds(dt:float)->void:
 # Static floors retain their real collision bodies. Only the originally
 # registered world may process a queued contact. Busy workers always drain.
 var active:=0
 for w in worlds.values():
  if not w.active_event.is_empty():active+=1
 var slots:=maxi(0,WORK_SLOTS-active)
 active_worlds=0
 for j in order.size():
  var rid:String=order[(step_cursor+j)%order.size()]
  var w:Node3D=worlds[rid]
  var wake:bool=not w.active_event.is_empty()
  if not wake and not w.pending.is_empty():
   if slots>0:slots-=1;active+=1;wake=true
  elif not wake:
   var interactive:bool=w.task>=0 or w.field.physics_count>0 or w.has_thermal_work() or w.has_motion_work()
   if interactive: wake=true
   elif j<2 or (w.sequence>0 and j<6) or not w.live_loads.is_empty():wake=true
  if wake:active_worlds+=1
  if wake!=w.is_processing():
   if wake:w.last_frame_usec=0
   w.set_process(wake)
 peak_transactions=maxi(peak_transactions,active)
 step_cursor=(step_cursor+2)%order.size()
 if not is_instance_valid(camera):return
 lod_budget=minf(2.0,lod_budget+dt*order.size()/.22)
 while lod_budget>=1:
  var rid:String=order[lod_cursor]
  var w:Node3D=worlds[rid]
  controllers[rid].update_lod(w.policy.level)
  lod_cursor=(lod_cursor+1)%order.size()
  lod_budget-=1.0

func _process(dt:float)->void:
 if not ready_for_events:return
 if not network.zones.is_empty():network.tick(dt,worlds.main.policy.level)
 if reconcile:resolve_supports()
 if sliced:slice_worlds(dt)
 if heat_edges.is_empty():return
 fire_clock+=dt
 if fire_clock<.25:return
 fire_clock=0.0
 for i in mini(8,heat_edges.size()):
  var edge:Array=heat_edges[heat_cursor]
  heat_cursor=(heat_cursor+1)%heat_edges.size()
  var secondary:Node3D=worlds[edge[0]]
  pass_heat(worlds[edge[2]],edge[3],secondary,edge[1])
  pass_heat(secondary,edge[1],worlds[edge[2]],edge[3])

func target_for(collider:Node)->Dictionary:
 if not ready_for_events or not is_instance_valid(collider):return {}
 var hit:Dictionary=director.target_for(collider.get_instance_id())
 if hit.is_empty():return {}
 var rid:Variant=worlds.find_key(hit.world)
 if rid==null:return {}
 return {"region":rid,"world":hit.world,"id":hit.id}

func save_supported()->Dictionary:
 if not ready_for_events:return {"ok":false,"reason":"not configured"}
 var states:={}
 for rid in worlds:
  var w:Node3D=worlds[rid]
  for id in links[rid]:
   if w.health_map[id]>0 and not supported(rid,id):return {"ok":false,"reason":"wait for regional support"}
  var state:Dictionary=w.save_supported()
  if not state.get("ok",true):return state
  # Resolve immutable graph data from the verified kit on reload. This avoids
  # JSON float rounding silently changing the support profile's identity.
  state.supportDigest=JSON.stringify(state.supportProfile,"",true,true).sha256_text()
  state.erase("supportProfile")
  states[rid]=state
 return {"ok":true,"version":1,"kind":"mazat-regional-building","key":assembly_key,"topology":topology,"states":states,"network":network.save()}

func restore_supported(data:Dictionary)->Error:
 if not ready_for_events:return ERR_UNCONFIGURED
 if data.get("kind")!="mazat-regional-building" or data.get("version")!=1 or data.get("key")!=assembly_key or data.get("topology")!=topology:return ERR_INVALID_DATA
 if data.has("network") and not network.valid(data.network):return ERR_INVALID_DATA
 var states:Variant=data.get("states")
 if not states is Dictionary or states.size()!=worlds.size():return ERR_INVALID_DATA
 for rid in worlds:
  var w:Node3D=worlds[rid]
  if w.sequence!=0 or not w.pending.is_empty() or not w.active_event.is_empty():return ERR_BUSY
  if not states.get(rid) is Dictionary or states[rid].get("structureKey")!=w.structure_key:return ERR_INVALID_DATA
 for rid in worlds:
  var incoming:Dictionary=states[rid].duplicate()
  var profile:Dictionary=worlds[rid].graph.profile
  if incoming.get("supportDigest")!=JSON.stringify(profile,"",true,true).sha256_text():return abort(ERR_INVALID_DATA)
  incoming.supportProfile=profile
  var err:Error=worlds[rid].restore_supported(incoming)
  # Never expose a partially restored assembly to gameplay.
  if err!=OK:return abort(err)
 for rid in links:
  for id in links[rid]:
   if worlds[rid].health_map[id]>0 and not supported(rid,id):return abort(ERR_INVALID_DATA)
 network.restore(data.get("network",{}))
 return OK
