extends SceneTree
const Assembly=preload("res://addons/mazat_structures/regional_building.gd")
func _initialize()->void:
 call_deferred("run")
func run()->void:
 var camera:=Camera3D.new()
 root.add_child(camera)
 camera.global_position=Vector3(0,3,7)
 var rows=JSON.parse_string(FileAccess.get_file_as_string("res://identity.json"))
 if not rows is Array or rows.size()!=33:
  push_error("Expected 33 complete checks")
  quit(1)
  return
 if FileAccess.file_exists("res://tiles.json"):
  var tiles=JSON.parse_string(FileAccess.get_file_as_string("res://tiles.json"))
  if not tiles is Array or tiles.size()!=5:
   push_error("Expected five district tiles")
   quit(1)
   return
  rows.append_array(tiles)
 var seen:Dictionary={}
 for item in rows:
  var id:String=item.id
  var a:=Assembly.new()
  root.add_child(a)
  var code:=a.configure("res://models/"+id,"identity_"+id.replace("-","_"),camera)
  var n:=0
  for world in a.worlds.values():
   n+=world.pieces.size()
  if code!=OK or a.worlds.size()!=int(item.regions) or n!=int(item.pieces) or seen.has(id):
   push_error("Incomplete kit %s, status %d, %d regions, %d pieces" % [id,code,a.worlds.size(),n])
   a.free()
   quit(1)
   return
  seen[id]=n
  print("PASS ",id," regions ",a.worlds.size()," pieces ",n)
  a.free()
  await process_frame
 print("MAZAT IDENTITY VERIFIED ",seen.size()," kits")
 quit(0)
