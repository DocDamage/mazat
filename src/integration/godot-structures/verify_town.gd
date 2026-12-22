extends SceneTree
## Verify an exported town in its own project: streaming, ground, walking,
## townsfolk, water, doors, destruction and damage kept across unloading.
## godot --headless --path <exported project> --script addons/mazat_structures/verify_town.gd
const Town=preload("res://addons/mazat_structures/town_world.gd")
const Walker=preload("res://addons/mazat_structures/town_walker.gd")
const Folk=preload("res://addons/mazat_structures/town_folk.gd")
var checks:=0
var town:Node3D
var focus:=Node3D.new()
var camera:=Camera3D.new()

func _initialize()->void:call_deferred("run")

func check(ok:bool,message:String)->bool:
 checks+=1
 if not ok:
  push_error("FAIL "+message);quit(1)
 return ok

func wanted()->int:
 var c:Vector2i=town.cell_at(focus.global_position)
 var n:=0
 for dz in range(-town.radius,town.radius+1):
  for dx in range(-town.radius,town.radius+1):
   if town.grid.has(c+Vector2i(dx,dz)):n+=1
 return n

func settle(limit:=20000)->bool:
 for i in limit:
  await process_frame
  var ready:=0
  for t in town.loaded.values():
   if t.ready:ready+=1
   elif t.failed:return false
  if town.loading=="" and ready==wanted() and town.loaded.size()==wanted():return true
 return false

func ground(p:Vector3)->Dictionary:
 await physics_frame
 var q:=PhysicsRayQueryParameters3D.create(p+Vector3.UP*40,p+Vector3.DOWN*80,1)
 return root.get_world_3d().direct_space_state.intersect_ray(q)

func body_of(piece:Node3D)->StaticBody3D:
 for b in piece.find_children("*","StaticBody3D",true,false):return b
 return null

func seconds(s:float)->void:
 for i in int(s*60):await physics_frame

# Mechanisms advance on render ticks. Physics frames can outpace them under load.
func hinge_at(group:Dictionary,expected:int)->bool:
 for frame in 1200:
  await process_frame
  if group.target==expected and is_equal_approx(group.value,float(expected)):return true
 print("Hinge timeout: target ",group.target," value ",group.value," blocked ",group.blocked," broken ",group.broken)
 return false

func run()->void:
 var test_seed:=int(OS.get_environment("MAZAT_TEST_SEED")) if OS.has_environment("MAZAT_TEST_SEED") else 1
 seed(test_seed)
 print("MAZAT_TEST_SEED ",test_seed)
 root.add_child(camera);camera.make_current();root.add_child(focus)
 town=Town.new();root.add_child(town)
 if not check(town.open("res://town")==OK,"Open town.json"):return
 town.focus=focus;town.camera=camera
 var spawn:Vector3=town.spawn_point()
 focus.global_position=spawn
 var t0:=Time.get_ticks_msec()
 if not check(await settle(),"Stream the tiles around the spawn"):return
 print("PASS streamed ",town.loaded.size()," tiles in ",Time.get_ticks_msec()-t0," ms")
 var hit:=await ground(spawn)
 if not check(not hit.is_empty() and absf(hit.position.y-spawn.y)<2.5,"Ground under the spawn"):return

 # A walker stands on the ground and walks along the street.
 var walker:=Walker.new();walker.player_input=false;walker.town=town;root.add_child(walker)
 walker.global_position=hit.position+Vector3.UP*.2
 await seconds(1.0)
 if not check(walker.is_on_floor(),"Walker stands on the ground"):return
 var line:PackedVector3Array=town.walk_lines(spawn,10.0)[0] if not town.walk_lines(spawn,10.0).is_empty() else PackedVector3Array()
 if not check(line.size()>=2,"Walk lines near the spawn"):return
 var start:=walker.global_position
 walker.wish=(line[line.size()-1]-line[0]).normalized()*2.0;walker.wish.y=0
 await seconds(2.0)
 walker.wish=Vector3.ZERO
 if not check(walker.global_position.distance_to(start)>2.0 and walker.is_on_floor(),"Walker walks %.2f m"%walker.global_position.distance_to(start)):return
 print("PASS walker on the ground, walked %.1f m"%walker.global_position.distance_to(start))

 # Townsfolk follow the walk lines.
 var folk:=Folk.new();folk.town=town;root.add_child(folk)
 if not check(folk.place_near(spawn,60.0),"Place a townsperson"):return
 var from:=folk.global_position
 var goal:Vector3=folk.line[folk.index]
 await seconds(4.0)
 if folk.global_position.distance_to(from)<=2.0:
  print("NPC seed ",test_seed," start ",from," target ",goal," end ",folk.global_position," pace ",folk.pace," contacts ",folk.get_slide_collision_count())
  for j in folk.get_slide_collision_count():print(folk.get_slide_collision(j).get_normal())
 if not check(folk.global_position.distance_to(from)>2.0,"Townsperson walks"):return
 print("PASS townsperson walked %.1f m"%folk.global_position.distance_to(from))

 # Doors open through the same collider path the player uses.
 var door_ok:=false
 var hinge:={}
 for t in town.loaded.values():
  for w in t.assembly.worlds.values():
   for id in w.mechanisms.by_piece:
    if w.mechanisms.by_piece[id].kind!="hinge":continue
    var body:=body_of(w.pieces[id])
    if body==null:continue
    var before:Transform3D=w.pieces[id].transform
    if not town.toggle(body):continue
    if not await hinge_at(w.mechanisms.by_piece[id],1):
     check(false,"Door did not finish opening");return
    door_ok=not w.pieces[id].transform.is_equal_approx(before)
    if door_ok:
     hinge={"tile":town.grid[t.cell],"region":t.assembly.worlds.find_key(w),"piece":id,"rest":before}
     break
   if door_ok:break
  if door_ok:break
 if not check(door_ok,"Open a door"):return
 print("PASS door opened")
 var opened:Dictionary=town.save_town()
 if not check(opened.ok and opened.tiles.has(hinge.tile),"Persist an open door without wall damage"):return
 town.unload(hinge.tile)
 if not check(not town.loaded.has(hinge.tile) and await settle(),"Stream the door back in"):return
 var door_world:Node3D=town.loaded[hinge.tile].assembly.worlds[hinge.region]
 var reopened:Node3D=door_world.pieces[hinge.piece]
 if not check(not reopened.transform.is_equal_approx(hinge.rest) and town.toggle(body_of(reopened)),"Restored open door can close"):return
 if not await hinge_at(door_world.mechanisms.by_piece[hinge.piece],0):
  check(false,"Door did not finish closing");return
 var closed:Dictionary=town.save_town()
 if not closed.ok or not reopened.transform.is_equal_approx(hinge.rest):
  print("Close result ",closed.get("reason","ok")," pose ",reopened.transform," initial ",hinge.rest)
 if not check(closed.ok and reopened.transform.is_equal_approx(hinge.rest),"Save a door returned to rest"):return
 if not check(town.restore_town(closed)==OK and await settle(),"Reopen a door-only save"):return
 var door_after:Node3D=town.loaded[hinge.tile].assembly.worlds[hinge.region].pieces[hinge.piece]
 if not check(door_after.transform.is_equal_approx(hinge.rest),"Do not replay the stale open pose"):return
 print("PASS door-only save, return and close")

 # Destruction: hit a building wall, then leave and come back.
 var target:={}
 var spawn_tile:String=town.tile_at(spawn)
 var a:Node3D=town.loaded[spawn_tile].assembly
 for rid in a.worlds:
  var w:Node3D=a.worlds[rid]
  for rec in w.manifest.pieces:
   if rec.has("surface") or w.mechanisms.by_piece.has(rec.pieceId):continue
   var body:=body_of(w.pieces[rec.pieceId])
   if body!=null and String(rec.pieceId).contains("_pier"):target={"world":w,"id":rec.pieceId,"body":body};break
  if not target.is_empty():break
 if not check(not target.is_empty(),"Find a wall pier on the spawn tile"):return
 var w0:Node3D=target.world
 var full:float=w0.health_map[target.id]
 if not check(town.hit(target.body,target.body.global_position,Vector3.UP,Vector3.DOWN*6,full*2),"Queue a hit"):return
 for i in 1200:
  await process_frame
  if w0.health_map[target.id]<full and w0.active_event.is_empty() and w0.pending.is_empty() and w0.task<0:break
 var health:float=w0.health_map[target.id]
 if not check(health<full,"Hit damages the wall"):return
 print("PASS wall ",target.id," health ",full," -> ",health)
 var save:Dictionary=town.save_town()
 if not check(save.ok and save.tiles.has(spawn_tile),"Save town damage"):return

 # Water: go to a tile with water; the spawn tiles unload meanwhile.
 var water_row:={}
 for row in town.town.tiles:
  if row.water and row.buildings==0:water_row=row;break
 if not check(not water_row.is_empty(),"A tile with water"):return
 focus.global_position=town.global_transform*Town.vec(water_row.origin)
 if not check(await settle(),"Stream the water tiles"):return
 for i in 30:await process_frame
 if not check(not town.loaded.has(spawn_tile) and town.saved.has(spawn_tile),"Spawn tile unloaded with its damage kept"):return
 var pool:Dictionary=town.loaded[water_row.id].water[0]
 var centre:=Vector2.ZERO
 for p in pool.poly:centre+=p
 centre/=pool.poly.size()
 var at:=town.global_transform*Vector3(centre.x,pool.top,centre.y)
 if not check(is_equal_approx(town.water_surface(at),pool.top),"Water surface lookup"):return
 var bed:=await ground(at)
 if not check(not bed.is_empty() and bed.position.y<pool.top-1.0,"Water is deep enough to swim in, bed %.2f under %.2f"%[bed.get("position",Vector3.INF).y,pool.top]):return
 var swimmer:=Walker.new();swimmer.player_input=false;swimmer.town=town;root.add_child(swimmer)
 swimmer.global_position=at+Vector3.UP*.5
 await seconds(3.0)
 if not check(swimmer.swimming and absf(swimmer.global_position.y-(pool.top-1.35))<.4,"Swimmer floats at the surface, y %.2f top %.2f"%[swimmer.global_position.y,pool.top]):return
 print("PASS swimming at %.2f under a surface at %.2f"%[swimmer.global_position.y,pool.top])

 # Back to the spawn: the wall is still damaged.
 swimmer.queue_free();walker.global_position=spawn+Vector3.UP*50;folk.queue_free()
 focus.global_position=spawn
 if not check(await settle(),"Stream the spawn tiles again"):return
 var b:Node3D=town.loaded[spawn_tile].assembly
 var restored:=-1.0
 for w in b.worlds.values():
  if w.health_map.has(target.id):restored=w.health_map[target.id]
 if not check(is_equal_approx(restored,health),"Damage kept after reloading, %.1f vs %.1f"%[restored,health]):return
 print("PASS damage kept after the tile unloaded and loaded again")
 var bad:=save.duplicate(true)
 bad.tiles[spawn_tile].topology="wrong_revision"
 if not check(town.restore_town(bad)==ERR_INVALID_DATA and town.loaded.has(spawn_tile),"Refuse incompatible save before unloading"):return
 if not check(town.restore_town(save)==OK,"Reload a compatible town save"):return
 if not check(await settle(),"Settle after explicit restore"):return
 var loaded_wall:Node3D=town.loaded[spawn_tile].assembly
 var after_load:=-1.0
 for w in loaded_wall.worlds.values():
  if w.health_map.has(target.id):after_load=w.health_map[target.id]
 if not check(is_equal_approx(after_load,health),"Explicit restore preserved damage"):return
 print("MAZAT TOWN VERIFIED ",checks," checks")
 town.clear()
 quit(0)
