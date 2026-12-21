extends SceneTree
const Policy=preload("res://addons/mazat_structures/debris_policy.gd")
func _initialize()->void:
 var p=Policy.new()
 p.minimum_level=1;p.level=1
 for i in 500:p.observe(8.0,0,0)
 if p.level!=1:quit(1);return
 var rows=[]
 for i in 4:
  p.level=i;rows.append(p.limits())
 print("V35_POLICY ",JSON.stringify(rows))
 print("PASS floor, four actual native policy profiles")
 quit()
