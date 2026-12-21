extends SceneTree
# Run after the editor creates .glb.import sidecars. Never edits source GLBs.
# godot --headless --path PROJECT --script addons/mazat_structures/prepare_wall_imports.gd -- res://walls
var updated:=0
var missing:=0
func _initialize()->void:call_deferred("run")
func scan(path:String)->void:
 var dir:=DirAccess.open(path)
 if dir==null:return
 for sub in dir.get_directories():
  if not sub.begins_with("."):scan(path.path_join(sub))
 for file in dir.get_files():
  if not file.ends_with(".glb"):continue
  var sidecar:=path.path_join(file+".import")
  var cfg:=ConfigFile.new()
  if cfg.load(sidecar)!=OK:missing+=1;continue
  if cfg.get_value("params","meshes/force_disable_compression",false)==true and cfg.get_value("params","meshes/generate_lods",true)==false:continue
  cfg.set_value("params","meshes/force_disable_compression",true)
  cfg.set_value("params","meshes/generate_lods",false)
  if cfg.save(sidecar)==OK:updated+=1
  else:missing+=1
func run()->void:
 var args:=OS.get_cmdline_user_args()
 if args.size()!=1 or not args[0].begins_with("res://") or args[0]=="res://" or ".." in args[0] or not DirAccess.dir_exists_absolute(args[0]):
  push_error("Provide a dedicated existing res:// wall library directory");quit(1);return
 scan(args[0]);print("Updated ",updated," import sidecars; missing/unwritable ",missing,". Re-run the editor import.")
 quit(1 if missing else 0)
