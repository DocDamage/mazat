extends Node3D
## Ready-to-run town scene: daylight, the streamed town, the player and
## townsfolk. Drop your own characters into `player_character` and
## `townsfolk_characters` (imported VRM or GLB scenes) in the inspector.
const Town=preload("res://addons/mazat_structures/town_world.gd")
const Walker=preload("res://addons/mazat_structures/town_walker.gd")
const Folk=preload("res://addons/mazat_structures/town_folk.gd")
@export var town_folder:="res://town"
@export var player_character:PackedScene
@export var townsfolk_characters:Array[PackedScene]=[]
@export_range(0,64) var townsfolk:=12
@export_range(0,4) var view_tiles:=1
var town:Node3D
var player:CharacterBody3D
var folk:Array=[]
var hud:Label
var placed:=false

func _ready()->void:
 var env:=WorldEnvironment.new();var e:=Environment.new()
 var sky:=Sky.new();sky.sky_material=ProceduralSkyMaterial.new();e.sky=sky;e.background_mode=Environment.BG_SKY
 e.ambient_light_source=Environment.AMBIENT_SOURCE_SKY;e.tonemap_mode=Environment.TONE_MAPPER_FILMIC
 e.fog_enabled=true;e.fog_density=.0012;env.environment=e;add_child(env)
 var sun:=DirectionalLight3D.new();sun.rotation_degrees=Vector3(-50,-35,0);sun.shadow_enabled=true
 sun.directional_shadow_max_distance=140;add_child(sun)
 town=Town.new();town.name="Town";town.radius=view_tiles;add_child(town)
 var err:Error=town.open(town_folder)
 if err!=OK:push_error("MAZAT town folder "+town_folder+": "+error_string(err));return
 player=Walker.new();player.name="Player";player.town=town;player.character=player_character
 add_child(player);player.global_position=town.spawn_point()+Vector3.UP
 town.focus=player;town.camera=player.camera
 for i in townsfolk:
  var f:=Folk.new();f.name="Townsperson%d"%i;f.town=town
  if not townsfolk_characters.is_empty():f.character=townsfolk_characters[i%townsfolk_characters.size()]
  add_child(f);f.visible=false;f.process_mode=Node.PROCESS_MODE_DISABLED;folk.append(f)
 hud=Label.new();hud.position=Vector2(12,10);add_child(hud)
 hud.text=str(town.town.get("name",""))+"\nWASD walk · Shift run · Space jump/swim · E door · F or click hit · Esc mouse\n"+str(town.town.get("attribution",""))
 town.tile_ready.connect(func(_id):refresh_folk())
 town.tile_unloaded.connect(func(_id):refresh_folk())

func _process(_dt:float)->void:
 if player==null or placed or not town.ground_ready(player.global_position):return
 # Stand the player on the ground of the spawn tile once it exists.
 placed=true
 var from:=player.global_position+Vector3.UP*30
 var q:=PhysicsRayQueryParameters3D.create(from,from+Vector3.DOWN*80,1)
 var r:=get_world_3d().direct_space_state.intersect_ray(q)
 if not r.is_empty():player.global_position=r.position+Vector3.UP*.1

# Townspeople live on ready tiles around the player; those left on unloaded
# ground move to a walk near the player, out of sight distance.
func refresh_folk()->void:
 for f in folk:
  var lost:bool=not f.visible or not town.ground_ready(f.global_position) or f.global_position.distance_to(player.global_position)>town.size*(town.radius+.5)
  if not lost:continue
  var ok:bool=f.place_near(player.global_position,town.size*(town.radius+.5),12.0)
  f.visible=ok;f.process_mode=Node.PROCESS_MODE_INHERIT if ok else Node.PROCESS_MODE_DISABLED
