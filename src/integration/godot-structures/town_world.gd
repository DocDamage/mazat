extends Node3D
## Streams an exported Mazat town (town.json and tiles/) around a focus node.
## Every tile is a regional building with its own destruction director. Tiles
## near the focus load one region per frame; far tiles unload and keep their
## damage, so a street stays broken when the player comes back to it.
const Assembly=preload("res://addons/mazat_structures/regional_building.gd")
@export var folder:="res://town"
## Tiles around the focus that stay loaded: 1 keeps 3×3 tiles, 2 keeps 5×5.
@export_range(0,4) var radius:=1
@export var focus:Node3D
@export var camera:Camera3D
## Regions loaded per frame. Each region parses up to 96 pieces.
@export_range(1,8) var load_steps:=1
## Fracture GPU lanes each own a thread; the town keeps at most this many.
@export_range(0,8) var gpu_lanes:=2
var town:Dictionary={}
var size:=64.0
var rows:Dictionary={}
var grid:Dictionary={}
var loaded:Dictionary={}
var saved:Dictionary={}
var loading:=""
var lanes:=0
var hits:=0
signal tile_ready(id:String)
signal tile_unloaded(id:String)

static func vec(a:Variant)->Vector3:
 if not a is Array or a.size()!=3:return Vector3.INF
 for v in a:
  if not (v is float or v is int) or not is_finite(v):return Vector3.INF
 return Vector3(a[0],a[1],a[2])

func open(path:="")->Error:
 if path!="":folder=path
 var file:=folder.path_join("town.json")
 if not FileAccess.file_exists(file):return ERR_FILE_NOT_FOUND
 var data:Variant=JSON.parse_string(FileAccess.get_file_as_string(file))
 if not data is Dictionary or data.get("kind")!="mazat-town" or data.get("version")!=1 or not data.get("tiles") is Array:return ERR_INVALID_DATA
 var t:Variant=data.get("tile")
 if not (t is float or t is int) or t<16 or t>256 or data.tiles.size()>4096:return ERR_INVALID_DATA
 var id_pattern:=RegEx.create_from_string("^t_[0-9]{1,3}_[0-9]{1,3}$")
 var next_rows:={}
 var next_grid:={}
 for row in data.tiles:
  # Only tiles of this town folder: never resolve arbitrary paths.
  if not row is Dictionary or not row.get("id") is String or id_pattern.search(row.id)==null:return ERR_INVALID_DATA
  if row.get("path")!="tiles/"+row.id or vec(row.get("origin"))==Vector3.INF:return ERR_INVALID_DATA
  var cell:=Vector2i(int(row.get("i",-1)),int(row.get("j",-1)))
  if row.id!="t_%d_%d"%[cell.x,cell.y] or next_grid.has(cell):return ERR_INVALID_DATA
  next_rows[row.id]=row;next_grid[cell]=row.id
 if vec(data.get("spawn"))==Vector3.INF:return ERR_INVALID_DATA
 clear()
 saved.clear()
 town=data;size=float(t);rows=next_rows;grid=next_grid
 return OK

func spawn_point()->Vector3:
 return global_transform*vec(town.get("spawn",[0,0,0]))

func cell_at(p:Vector3)->Vector2i:
 var q:=to_local(p)
 return Vector2i(floori(q.x/size),floori(q.z/size))

func tile_at(p:Vector3)->String:
 return grid.get(cell_at(p),"")

# True once the ground under p exists (or p is outside the exported area).
func ground_ready(p:Vector3)->bool:
 var id:=tile_at(p)
 return id=="" or (loaded.has(id) and loaded[id].ready and not loaded[id].failed)

func clear()->void:
 for id in loaded.keys():drop(id)
 loading=""

func _exit_tree()->void:
 clear()

func _process(_dt:float)->void:
 if town.is_empty() or not is_instance_valid(focus):return
 var c:=cell_at(focus.global_position)
 for id in loaded.keys():
  var t:Dictionary=loaded[id]
  if maxi(absi(t.cell.x-c.x),absi(t.cell.y-c.y))>radius+1:unload(id)
 if loading=="":
  var best:=""
  var best_d:=INF
  for dz in range(-radius,radius+1):
   for dx in range(-radius,radius+1):
    var id:String=grid.get(c+Vector2i(dx,dz),"")
    if id=="" or loaded.has(id):continue
    var d:=Vector2(dx,dz).length()
    if d<best_d:best_d=d;best=id
  if best!="":start(best)
 for i in load_steps:
  if loading=="":break
  step()

func start(id:String)->void:
 var row:Dictionary=rows[id]
 var node:=Node3D.new();node.name=id;node.position=vec(row.origin);add_child(node)
 var a:=Assembly.new();a.name="Building";node.add_child(a)
 var base:=folder.path_join(row.path)
 var info:Variant=JSON.parse_string(FileAccess.get_file_as_string(base.path_join("tile.json"))) if FileAccess.file_exists(base.path_join("tile.json")) else null
 loaded[id]={"node":node,"assembly":a,"cell":Vector2i(row.i,row.j),"ready":false,"failed":false,"water":[],"walk":[]}
 if not info is Dictionary or info.get("kind")!="mazat-town-tile" or info.get("id")!=id:
  push_error("MAZAT town tile data missing: "+id);loaded[id].failed=true;return
 var err:Error=a.begin_load(base,"town_"+id,camera)
 if err!=OK:
  push_error("MAZAT town tile "+id+": "+error_string(err));loaded[id].failed=true;return
 loaded[id].water=parse_water(info.get("water",[]),node.position)
 loaded[id].walk=parse_walk(info.get("walk",[]),node.position)
 loading=id

func step()->void:
 var t:Dictionary=loaded[loading]
 var a:Node3D=t.assembly
 var err:Error=a.load_next()
 if err!=OK:
  push_error("MAZAT town tile "+loading+": "+error_string(err))
  t.failed=true;loading="";return
 if not a.ready_for_events:return
 # Keep a bounded number of fracture GPU lanes across all loaded tiles.
 for w in a.worlds.values():
  if w.gpu_lane==null:continue
  if lanes<gpu_lanes:lanes+=1;t.lanes=t.get("lanes",0)+1
  else:w.gpu_lane.close();w.gpu_lane=null;w.render_gpu=false
 if saved.has(loading):
  var r:Error=a.restore_supported(saved[loading])
  if r!=OK:
   # Keep the rejected snapshot available for recovery. Never resave over it.
   push_warning("MAZAT town tile "+loading+" damage was not restored: "+error_string(r))
   t.failed=true;loading="";return
 t.ready=true
 var id:=loading
 loading=""
 tile_ready.emit(id)

func damaged(a:Node3D)->bool:
 for w in a.worlds.values():
  if w.sequence>0 or not w.services.save().is_empty():return true
  for g in w.mechanisms.groups.values():
   if g.value!=0 or g.target!=0 or g.locked or g.emergency or not g.queue.is_empty():return true
 if a.network.serial>0:return true
 return false

func unload(id:String)->void:
 var t:Dictionary=loaded[id]
 # Refresh a previous snapshot even if a reloaded door returned to its initial pose.
 if t.ready and (saved.has(id) or damaged(t.assembly)):
  var s:Dictionary=t.assembly.save_supported()
  # A tile in the middle of a collapse stays until its state can be kept.
  if not s.get("ok",false):return
  saved[id]=s
 drop(id)
 tile_unloaded.emit(id)

func drop(id:String)->void:
 var t:Dictionary=loaded[id]
 lanes-=t.get("lanes",0)
 if loading==id:loading=""
 if is_instance_valid(t.assembly):t.assembly.clear()
 if is_instance_valid(t.node):t.node.queue_free()
 loaded.erase(id)

func parse_water(list:Variant,origin:Vector3)->Array:
 var out:=[]
 if not list is Array:return out
 for w in list:
  if not w is Dictionary or not w.get("points") is Array or not (w.get("top") is float or w.get("top") is int):continue
  var poly:=PackedVector2Array()
  for p in w.points:
   if p is Array and p.size()==2:poly.append(Vector2(p[0]+origin.x,p[1]+origin.z))
  if poly.size()>=3:out.append({"poly":poly,"top":float(w.top)+origin.y})
 return out

func parse_walk(list:Variant,origin:Vector3)->Array:
 var out:=[]
 if not list is Array:return out
 for line in list:
  if not line is Array or line.size()<2:continue
  var pts:=PackedVector3Array()
  for p in line:
   var v:=vec(p)
   if v!=Vector3.INF:pts.append(v+origin)
  if pts.size()>=2:out.append(pts)
 return out

## Water surface height over p, or -INF where there is no water.
func water_surface(p:Vector3)->float:
 var q:=to_local(p)
 var id:=tile_at(p)
 if id=="" or not loaded.has(id):return -INF
 for w in loaded[id].water:
  if Geometry2D.is_point_in_polygon(Vector2(q.x,q.z),w.poly):return w.top+global_position.y
 return -INF

## Walk lines (sidewalks, paths, crosswalks) of ready tiles, in town space.
func walk_lines(near:Vector3,reach:=INF)->Array:
 var out:=[]
 var q:=to_local(near)
 for t in loaded.values():
  if not t.ready:continue
  for line in t.walk:
   for i in range(1,line.size()):
    var p:=Vector2(q.x,q.z)
    var a:=Vector2(line[i-1].x,line[i-1].z)
    var b:=Vector2(line[i].x,line[i].z)
    if reach==INF or p.distance_to(Geometry2D.get_closest_point_to_segment(p,a,b))<reach:
     out.append(line)
     break
 return out

## The walk line continuing from an end point, as [line, start index, step].
func continue_walk(at:Vector3,from:PackedVector3Array)->Array:
 var q:=to_local(at)
 var options:=[]
 for line in walk_lines(at,size*1.5):
  if line==from:continue
  for e in [0,line.size()-1]:
   if Vector2(line[e].x-q.x,line[e].z-q.z).length()<2.5:options.append([line,e,1 if e==0 else -1])
 return options.pick_random() if not options.is_empty() else []

func target_for(collider:Node)->Dictionary:
 for t in loaded.values():
  if not t.ready:continue
  var hit:Dictionary=t.assembly.target_for(collider)
  if not hit.is_empty():return hit
 return {}

## Damage the piece behind a collider, as a gameplay hit at a world point.
func hit(collider:Node,point:Vector3,normal:Vector3,impulse:Vector3,amount:=40.0)->bool:
 var target:=target_for(collider)
 if target.is_empty():return false
 hits+=1
 return target.world.queue_surface_hit(target.id,"town_hit_%d"%hits,point,normal,impulse,amount)

## Open or close the door (or other mechanism) behind a collider.
func toggle(collider:Node)->bool:
 var target:=target_for(collider)
 return not target.is_empty() and target.world.toggle_mechanism(target.id)

## Damage of every tile, loaded or not, for a save game.
func save_town()->Dictionary:
 var tiles:=saved.duplicate(true)
 for id in loaded:
  var t:Dictionary=loaded[id]
  if not t.ready or (not saved.has(id) and not damaged(t.assembly)):continue
  var s:Dictionary=t.assembly.save_supported()
  if not s.get("ok",false):return {"ok":false,"reason":"wait for "+id}
  tiles[id]=s
 return {"ok":true,"version":1,"kind":"mazat-town-save","town":town.get("id"),"seed":town.get("seed"),"tiles":tiles}

## Reload every tile with saved damage. Loaded tiles are rebuilt.
func restore_town(data:Dictionary)->Error:
 if data.get("kind")!="mazat-town-save" or data.get("version")!=1 or data.get("town")!=town.get("id") or data.get("seed")!=town.get("seed") or not data.get("tiles") is Dictionary:return ERR_INVALID_DATA
 for id in data.tiles:
  if not rows.has(id) or not data.tiles[id] is Dictionary:return ERR_INVALID_DATA
  var snap:Dictionary=data.tiles[id]
  var path:=folder.path_join(rows[id].path).path_join("regions.json")
  if not FileAccess.file_exists(path):return ERR_FILE_NOT_FOUND
  var spec:Variant=JSON.parse_string(FileAccess.get_file_as_string(path))
  if not spec is Dictionary or snap.get("key")!="town_"+id:return ERR_INVALID_DATA
  if snap.get("topology")!=JSON.stringify(spec).sha256_text():return ERR_INVALID_DATA
 clear()
 saved=data.tiles.duplicate(true)
 return OK
