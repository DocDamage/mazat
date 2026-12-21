extends SceneTree
const World=preload("res://addons/mazat_structures/production_world.gd")
const Nav=preload("res://addons/mazat_structures/production_nav.gd")
const Terrain=preload("res://addons/mazat_structures/production_terrain.gd")
func _initialize()->void:call_deferred("run")
func check(ok:bool,msg:String)->bool:
 if not ok:push_error(msg);quit(1)
 return ok
func run()->void:
 var nav:=Nav.new()
 if not check(nav.setup(Vector2i(5,5)) and nav.set_blocked(Vector2i(1,0),true) and nav.route(Vector2i.ZERO,Vector2i(2,0)).size()==5,"navigation detour"):return
 var t:=Terrain.new();root.add_child(t)
 if not check(t.sculpt(Vector2(10,10),3,-1,2) and t.flush(),"terrain edit"):return
 await physics_frame
 if not check(t.heights[340]==-1 and t.visual.mesh.surface_get_array_index_len(0)==6144 and t.shape.shape!=null,"terrain geometry/collider"):return
 var saved:=t.save_patch()
 var copy:=Terrain.new();root.add_child(copy)
 if not check(copy.restore_patch(saved) and copy.flush() and copy.heights[340]==-1,"terrain restore"):return
 var w:=World.new();w.structure_key="production_test";w.stress_enabled=false;w.fire_enabled=false;w.max_live_chunks=16;root.add_child(w)
 if not check(w.configure_supported("res://manifest.json","res://support.json",true)==OK,"world configure"):return
 var id:String=w.graph.order[0];w.rain=1
 if not check(w.configure_services([{"id":"source","service":"power","source":true,"links":["lamp"],"piece":id},{"id":"lamp","service":"power","links":[]}]),"services setup"):return
 if not check(w.services.online.has("lamp") and w.services.set_disabled("source",true) and w.services.refresh(w.health_map).size()==2,"services outage"):return
 for i in 5:w._process(.3)
 if not check(w.wetness.get(id,0)>0,"rain wetness"):return
 var state:=w.save_supported()
 if not check(state.get("production",{}).get("wetness",{}).has(id),"save wetness"):return
 var room:=World.new();room.structure_key="interior_test";room.stress_enabled=false;root.add_child(room)
 if not check(room.configure_supported("res://interior/manifest.json","res://interior/support.json",true)==OK and room.pieces.size()==19,"interior runtime import"):return
 room.queue_free();w.queue_free();t.queue_free();copy.queue_free()
 for i in 5:await process_frame
 print("PASS V30 native indexed terrain, collision, persistence and V18 world weather, service outage, navigation detour and 19-piece interior import")
 quit()
