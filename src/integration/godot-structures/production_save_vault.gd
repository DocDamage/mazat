extends RefCounted
const MAX_BYTES=12000000
var prefix:String
func _init(path:String="user://mazat_structure_v33")->void:
 prefix=path
func read_slot(i:int)->Dictionary:
 var path:=prefix+"."+str(i)
 if not FileAccess.file_exists(path):return {}
 var file:=FileAccess.open(path,FileAccess.READ)
 if file==null or file.get_length()>MAX_BYTES*2+512:return {}
 var parser:=JSON.new()
 if parser.parse(file.get_as_text())!=OK:return {}
 var raw:Variant=parser.data
 if not raw is Dictionary or raw.get("version")!=2 or not raw.get("payload") is String or not raw.get("sha256") is String:return {}
 var gen:Variant=raw.get("generation")
 if not (gen is int or gen is float) or not is_finite(gen) or gen<1 or gen>9007199254740991 or gen!=floor(gen):return {}
 var payload:String=raw.payload
 if payload.to_utf8_buffer().size()>MAX_BYTES or (str(int(gen))+"\n"+payload).sha256_text()!=raw.sha256:return {}
 var state:Variant=JSON.parse_string(payload)
 if not state is Dictionary:return {}
 return {"generation":int(gen),"slot":i,"state":state}
func latest()->Dictionary:
 var a:=read_slot(0);var b:=read_slot(1)
 return a if int(a.get("generation",0))>=int(b.get("generation",0)) else b
func store(state:Dictionary)->Error:
 var payload:=JSON.stringify(state)
 if payload.to_utf8_buffer().size()>MAX_BYTES:return ERR_INVALID_DATA
 var old:=latest();var gen:=int(old.get("generation",0))+1
 if gen>9007199254740991:return ERR_OUT_OF_MEMORY
 var i:=1-int(old.get("slot",1));var path:=prefix+"."+str(i)
 var file:=FileAccess.open(path+".tmp",FileAccess.WRITE)
 if file==null:return FileAccess.get_open_error()
 file.store_string(JSON.stringify({"version":2,"generation":gen,"payload":payload,"sha256":(str(gen)+"\n"+payload).sha256_text()}));file.flush()
 var err:=file.get_error();file.close()
 if err!=OK:return err
 err=DirAccess.rename_absolute(path+".tmp",path)
 if err!=OK:return err
 return OK if read_slot(i).get("generation")==gen else ERR_FILE_CORRUPT
