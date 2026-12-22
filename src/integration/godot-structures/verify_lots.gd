extends "res://addons/mazat_structures/verify_town.gd"
## Visit every reviewed lot of an exported town: measure how it stands on the
## ground and how its tiles meet, walk in from the sidewalk, see people pass, damage one and find the others and their neighbours untouched.
## godot --headless --path <exported project> --script addons/mazat_structures/verify_lots.gd
var bound:Dictionary={}

func read(path:String)->Variant:return JSON.parse_string(FileAccess.get_file_as_string(path))

## Runtime pieces of a lot on a loaded tile, as [world, id].
func pieces_of(lot:Dictionary)->Array:
 var out:=[]
 for b in bound[lot.uid]:out.append([town.loaded[lot.tile].assembly.worlds[b.section],b.runtime])
 return out

func door_of(lot:Dictionary)->Array:
 for p in pieces_of(lot):
  if p[0].mechanisms.by_piece.has(p[1]) and p[0].mechanisms.by_piece[p[1]].kind=="hinge":return p
 return []

## Tiles one ring further out may stay loaded, so only the near ones count.
func visit(at:Vector3)->bool:
 focus.global_position=town.to_global(at)
 var end:=Time.get_ticks_msec()+60000
 while Time.get_ticks_msec()<end:
  await process_frame
  var c:Vector2i=town.cell_at(focus.global_position)
  var ready:=0
  for t in town.loaded.values():
   if t.failed:return false
   if t.ready and maxi(absi(t.cell.x-c.x),absi(t.cell.y-c.y))<=town.radius:ready+=1
  if town.loading=="" and ready==wanted():return true
 return false

## Follow points on foot; returns the index of the first one not reached.
func follow(walker:Node3D,points:Array)->int:
 for i in range(1,points.size()):
  var goal:Vector3=town.to_global(points[i])
  var arrived:=false
  for f in 1800:
   var gap:Vector3=goal-walker.global_position
   gap.y=0
   if gap.length()<.15:arrived=true;break
   walker.wish=gap.normalized()*minf(2.0,maxf(.5,gap.length()*6))
   await physics_frame
  if not arrived:return i
 walker.wish=Vector3.ZERO
 return points.size()

## Height of the town's own ground, through anything standing on it.
func soil(at:Vector3)->float:
 var q:=PhysicsRayQueryParameters3D.create(town.to_global(at)+Vector3.UP*40,town.to_global(at)+Vector3.DOWN*40,1)
 var skip:Array[RID]=[]
 for i in 24:
  q.exclude=skip
  var hit:=root.get_world_3d().direct_space_state.intersect_ray(q)
  if hit.is_empty():return INF
  var piece:Dictionary=town.target_for(hit.collider)
  if not piece.is_empty() and piece.world.pieces[piece.id].record.get("surface","")=="ground":return town.to_local(hit.position).y
  skip.append(hit.rid)
 return INF

## The largest gap between a lot's foundation and the ground beside it.
func footing(lot:Dictionary)->Vector2:
 var span:=Vector2(-INF,INF)
 for p in lot.footing:
  var y:=soil(Town.vec(p))
  if y==INF:return Vector2(INF,-INF)
  span=Vector2(maxf(span.x,p[1]-y),minf(span.y,p[1]-y))
 return span

## Largest step where two loaded tiles meet, over their ground colliders, near a point.
func seam(at:Vector3)->Dictionary:
 var worst:=0.0
 var count:=0
 for axis in [0,2]:
  var line:float=roundf(at[axis]/town.size)*town.size
  if absf(line-at[axis])>45:continue
  for k in range(-15,16):
   var p:=at
   p[axis]=line
   p[2-axis]+=k*2.0
   var side:=Vector3.ZERO
   side[axis]=.02
   var a:=soil(p-side)
   var b:=soil(p+side)
   if a==INF or b==INF:continue
   worst=maxf(worst,absf(a-b));count+=1
 return {"step":worst,"count":count}

func quiet(w:Node3D)->void:
 for i in 1200:
  await process_frame
  if i>10 and w.active_event.is_empty() and w.pending.is_empty() and w.task<0:return

func kept()->Dictionary:
 for i in 120:
  var data:Dictionary=town.save_town()
  if data.ok:return data
  for j in 15:await physics_frame
 return {"ok":false}

func run()->void:
 seed(int(OS.get_environment("MAZAT_TEST_SEED")) if OS.has_environment("MAZAT_TEST_SEED") else 1)
 root.add_child(camera);camera.make_current();root.add_child(focus)
 town=Town.new();root.add_child(town)
 if not check(town.open("res://town")==OK,"Open town.json"):return
 town.focus=focus;town.camera=camera
 var spec:Variant=read("res://town/lots.json")
 if not check(spec is Dictionary and spec.get("kind")=="mazat-town-lots" and spec.lots.size()>1,"Reviewed lots in lots.json"):return
 for lot in spec.lots:
  bound[lot.uid]=[]
  for b in read("res://town/tiles/"+lot.tile+"/tile.json").bindings:
   if String(b.logical).begins_with(lot.uid+"/base/"):bound[lot.uid].append(b)
  if not check(bound[lot.uid].size()>10,"Bindings of "+lot.uid):return

 var walker:=Walker.new();walker.player_input=false;walker.town=town
 root.add_child(walker);walker.global_position=Vector3.UP*500
 var crossed:=0
 var seams:=0
 var last:=""
 for lot in spec.lots:
  var path:=[]
  for p in lot.approach:path.append(Town.vec(p))
  if not check(await visit(path[0]),"Stream the tiles around "+lot.uid):return
  if last!="" and last!=lot.tile:crossed+=1
  last=lot.tile
  await physics_frame
  var stands:=footing(lot)
  if not check(stands.x<.15 and stands.y>-.25,"%s stands on its ground, %.2f m over, %.2f m under"%[lot.uid,stands.x,-stands.y]):return
  var meets:=seam(path[-1])
  if not check(meets.step<.06,"Tiles meet at %s, step %.2f m"%[lot.uid,meets.step]):return
  seams+=meets.count
  var door:=door_of(lot)
  if not check(not door.is_empty() and town.toggle(body_of(door[0].pieces[door[1]])),"Open the door of "+lot.uid):return
  if not check(await hinge_at(door[0].mechanisms.by_piece[door[1]],1),"Door of "+lot.uid+" opens fully"):return
  walker.global_position=town.to_global(path[0])+Vector3.UP*.3;walker.velocity=Vector3.ZERO
  await seconds(.5)
  if not check(walker.is_on_floor(),"Ground at the sidewalk of "+lot.uid):return
  var reached:int=await follow(walker,path)
  var inside:float=town.to_local(walker.global_position).y-path[-1].y
  if not check(reached==path.size() and absf(inside)<.2,"Walk into %s, reached %d of %d, %.2f m off its floor"%[lot.uid,reached,path.size(),inside]):return
  walker.global_position=Vector3.UP*500
  var folk:=Folk.new();folk.town=town;root.add_child(folk)
  if not check(folk.place_near(town.to_global(path[0]),120.0),"Place a townsperson near "+lot.uid):return
  var walked:=0.0
  var from:=folk.global_position
  var away:=from.distance_to(town.to_global(path[0]))
  for i in 16:
   await seconds(.5)
   walked+=folk.global_position.distance_to(from);from=folk.global_position
  folk.queue_free()
  if not check(walked>4.0,"Townsperson walks near %s, %.1f m"%[lot.uid,walked]):return
  print("PASS ",lot.uid," ",lot.region," on ",lot.tile,": stands within %.2f m of its ground, walked in from the sidewalk, townsperson %.0f m away walked %.1f m"%[maxf(stands.x,-stands.y),away,walked])
 if not check(crossed>0,"Lots on more than one tile"):return
 if not check(seams>20,"Measured %d points where tiles meet"%seams):return
 print("PASS tiles meet at ",seams," measured points")

 # Damage the first lot that shares its tile with another reviewed lot.
 var target:={}
 for lot in spec.lots:
  for other in spec.lots:
   if target.is_empty() and other.uid!=lot.uid and other.tile==lot.tile:target=lot
 if not check(not target.is_empty(),"Two reviewed lots on one tile"):return
 if not check(await visit(Town.vec(target.approach[0])),"Return to "+target.uid):return
 var hurt:=[]
 for p in pieces_of(target):
  if String(p[1]).contains("_pier"):hurt=p;break
 if not check(not hurt.is_empty(),"A wall pier on "+target.uid):return
 var body:=body_of(hurt[0].pieces[hurt[1]])
 var full:float=hurt[0].health_map[hurt[1]]
 if not check(town.hit(body,body.global_position,Vector3.UP,Vector3.DOWN*6,full*2),"Hit "+target.uid):return
 await quiet(hurt[0])
 var health:float=hurt[0].health_map[hurt[1]]
 if not check(health<full,"The hit damages "+target.uid):return
 var own:={}
 for b in bound[target.uid]:own[b.section+"/"+b.runtime]=true
 var untouched:=0
 var elsewhere:=""
 for t in town.loaded.values():
  for rid in t.assembly.worlds:
   var w:Node3D=t.assembly.worlds[rid]
   for id in w.pieces:
    if t==town.loaded[target.tile] and own.has(rid+"/"+id):continue
    if w.health_map[id]<w.maximum[id]:elsewhere=rid+"/"+id
    else:untouched+=1
 if not check(elsewhere=="","Only %s is damaged, found %s"%[target.uid,elsewhere]):return
 print("PASS damage stays on ",target.uid,", ",untouched," other pieces sound")

 # Leave the area, come back, then load an explicit save.
 var saved:Dictionary=await kept()
 if not check(saved.ok and saved.tiles.has(target.tile),"Save the block"):return
 focus.global_position=town.to_global(Town.vec(target.approach[0]))+Vector3(town.size*8,0,0)
 for i in 1200:
  await physics_frame
  if town.loaded.is_empty():break
 if not check(town.loaded.is_empty() and town.saved.has(target.tile),"The block unloads and keeps its state"):return
 for step in 2:
  if step==1 and not check(town.restore_town(saved)==OK,"Restore the saved block"):return
  if not check(await visit(Town.vec(target.approach[0])),"Stream the block again"):return
  var again:=pieces_of(target)
  var now:=-1.0
  for p in again:
   if p[1]==hurt[1]:now=p[0].health_map[p[1]]
  var open:=door_of(target)
  if not check(is_equal_approx(now,health),"Damage of %s kept, %.1f vs %.1f"%[target.uid,now,health]):return
  if not check(is_equal_approx(open[0].mechanisms.by_piece[open[1]].value,1.0),"Open door of "+target.uid+" kept"):return
 print("PASS damage and open doors survive streaming and a restored save")
 print("MAZAT LOTS VERIFIED ",spec.lots.size()," lots, ",checks," checks")
 town.clear()
 quit(0)
