extends "res://addons/mazat_structures/explosion_world.gd"
# Normalized environmental interaction; V18 transactions remain authoritative.
@export_range(0,1) var rain:=0.0
@export var wind:=Vector2.ZERO
var wetness:={}
var weather_cursor:=0
var weather_clock:=0.0
var exterior:={}
const Services=preload("res://addons/mazat_structures/production_services.gd")
var services:=Services.new()
const Network=preload("res://addons/mazat_structures/utility_network.gd")
var network:=Network.new()
# A regional assembly owns a single network for all its worlds.
var shares_network:=false
const Mechanisms=preload("res://addons/mazat_structures/architecture_mechanisms.gd")
var mechanisms:=Mechanisms.new()
func configure_supported(path:String,profile:String,allow_raw:=false)->Error:
 var err:=super.configure_supported(path,profile,allow_raw)
 if err!=OK:return err
 if not mechanisms.setup(manifest.get("mechanisms",[]),pieces):return ERR_INVALID_DATA
 if not shares_network and not network.setup({"main":self}):return ERR_INVALID_DATA
 return OK
func toggle_mechanism(id:String,lock_it:=false)->bool:return mechanisms.toggle(id,lock_it)
func call_elevator(id:String,stop:int)->bool:
 return mechanisms.call_stop(id,stop)
func emergency_stop(id:String,enabled:bool)->bool:
 return mechanisms.emergency_stop(id,enabled)
func has_motion_work()->bool:
 return task<0 and active_event.is_empty() and pending.is_empty() and mechanisms.has_work()
func advance_motion(dt:float)->void:
 if not has_motion_work():return
 var budget:int=secondary_director.motion_budget(structure_key)
 var actors:Array=[]
 if budget>0 and mechanisms.clock+dt>=1.0/30:
  actors=get_tree().get_nodes_in_group("mazat_preview_actor")
 mechanisms.tick(dt,pieces,health_map,budget,actors)
 last_stats.mechanism_updates=mechanisms.last_updates
var services_clock:=0.0
signal service_changed(changes:Array)
func configure_services(rows:Array)->bool:return services.setup(rows)
func splash(id:String,amount:float)->bool:
 if not health_map.has(id) or not is_finite(amount) or amount<0:return false
 wetness[id]=clampf(float(wetness.get(id,0))+amount,0,1);return true
func _process(dt:float)->void:
 super._process(dt)
 if not shares_network and not network.zones.is_empty():network.tick(dt,policy.level)
 advance_motion(dt)
 services_clock+=dt
 if services_clock>=.5 and task<0 and active_event.is_empty() and pending.is_empty():
  services_clock=0.0
  var changes:=services.refresh(health_map)
  if not changes.is_empty():service_changed.emit(changes)
 if graph==null or not graph.get("order") is Array or graph.order.is_empty():return
 weather_clock=minf(1.0,weather_clock+dt)
 if weather_clock<.25 or task>=0 or not active_event.is_empty() or not pending.is_empty():return
 var elapsed:=weather_clock;weather_clock=0.0
 for i in mini(32,graph.order.size()):
  var id:String=graph.order[weather_cursor%graph.order.size()];weather_cursor=(weather_cursor+1)%graph.order.size()
  if health_map[id]<=0:wetness.erase(id);continue
  var gain:=clampf(rain,0,1)*.5 if exterior.get(id,true) else 0.0
  var wet:=clampf(float(wetness.get(id,0))+(gain-.035-.04*minf(wind.length(),1))*elapsed,0,1)
  if wet>.001:
   wetness[id]=wet
   if thermal.states.has(id):cool_heat(id,wet*elapsed*.35)
  else:wetness.erase(id)
func save_supported()->Dictionary:
 var data:=super.save_supported()
 if data.get("ok",true):data.production={"version":1,"rain":rain,"wind":[wind.x,wind.y],"wetness":wetness.duplicate(),"disabled_services":services.save(),"mechanisms":mechanisms.save()}
 if not shares_network and data.has("production") and not network.zones.is_empty():data.production.network=network.save()
 return data
func restore_supported(data:Dictionary)->Error:
 var p:Variant=data.get("production",{})
 if not p is Dictionary:return ERR_INVALID_DATA
 if p.is_empty():return super.restore_supported(data)
 if p.get("version")!=1 or not p.get("wetness") is Dictionary or not p.get("wind") is Array or p.wind.size()!=2:return ERR_INVALID_DATA
 if not (p.get("rain") is float or p.get("rain") is int) or not is_finite(p.rain) or p.rain<0 or p.rain>1:return ERR_INVALID_DATA
 for v in p.wind:
  if not (v is float or v is int) or not is_finite(v) or absf(v)>1:return ERR_INVALID_DATA
 for id in p.wetness:
  var v:Variant=p.wetness[id]
  if not health_map.has(id) or not (v is float or v is int) or not is_finite(v) or v<0 or v>1:return ERR_INVALID_DATA
 var disabled:Variant=p.get("disabled_services",[])
 if not disabled is Array:return ERR_INVALID_DATA
 for id in disabled:
  if not services.nodes.has(id):return ERR_INVALID_DATA
 if p.has("mechanisms") and not mechanisms.valid(p.mechanisms):return ERR_INVALID_DATA
 if not shares_network and p.has("network") and not network.valid(p.network):return ERR_INVALID_DATA
 var err:=super.restore_supported(data)
 if err==OK:rain=p.rain;wind=Vector2(p.wind[0],p.wind[1]);wetness=p.wetness.duplicate();services.restore(disabled);services.refresh(health_map)
 if err==OK and p.has("mechanisms"):mechanisms.restore(p.mechanisms,pieces,health_map)
 if err==OK and not shares_network:network.restore(p.get("network",{}))
 return err

# The journal is optional and preserves the existing runtime save schema.
func save_to_vault(vault:RefCounted)->Error:
 var data:=save_supported()
 if not data.get("ok",true):return ERR_BUSY
 return vault.store(data)
func restore_from_vault(vault:RefCounted)->Error:
 var data:Dictionary=vault.latest()
 if data.is_empty():return ERR_FILE_NOT_FOUND
 return restore_supported(data.state)
