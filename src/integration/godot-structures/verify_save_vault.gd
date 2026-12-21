extends SceneTree
const Vault=preload("res://addons/mazat_structures/production_save_vault.gd")
func _initialize()->void:
 var prefix:="user://mazat_v33_test_"+str(Time.get_ticks_usec());var vault=Vault.new(prefix)
 var ok:=vault.store({"health":100})==OK and vault.store({"health":34})==OK
 ok=ok and vault.latest().get("state",{}).get("health")==34
 var file:=FileAccess.open(prefix+".1",FileAccess.WRITE)
 if file!=null:file.store_string("broken");file.close()
 ok=ok and vault.latest().get("state",{}).get("health")==100
 for i in [0,1]:DirAccess.remove_absolute(prefix+"."+str(i))
 print("V33_NATIVE_JOURNAL ",ok);quit(0 if ok else 1)
