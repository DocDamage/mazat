extends RefCounted
# Fictional game ability with arbitrary normalized strength and range.
# No real-world blast parameters or structural engineering model.
const LIMITS=[
 {"targets":48,"dispatch":6,"bodies":32,"visuals":8},{"targets":32,"dispatch":4,"bodies":24,"visuals":6},
 {"targets":20,"dispatch":2,"bodies":12,"visuals":4},{"targets":12,"dispatch":1,"bodies":6,"visuals":2}
]
var cells:={}
var worlds:={}
var size:=0
static func valid(e:Dictionary)->bool:
 var id:Variant=e.get("id")
 if not id is String or id.length()<1 or id.length()>64:return false
 for c in id:
  if not c in "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-":return false
 if not e.get("origin") is Vector3 or not e.origin.is_finite():return false
 if maxf(absf(e.origin.x),maxf(absf(e.origin.y),absf(e.origin.z)))>100000:return false
 for k in ["radius","strength","heat"]:
  var v:Variant=e.get(k)
  if not (v is int or v is float) or not is_finite(float(v)):return false
 return e.radius>=.25 and e.radius<=16 and e.strength>0 and e.strength<=1 and e.heat>=0 and e.heat<=1
static func sample(origin:Vector3,point:Vector3,radius:float,strength:float)->Dictionary:
 var v:=point-origin
 var d:=v.length()
 if d>=radius:return {}
 var a:=strength*pow(1.0-d/radius,2.0)
 return {"distance":d,"amount":a,"arrival":.35*d/radius,"normal":v/d if d>.0001 else Vector3.UP}
static func cell(p:Vector3)->Vector3i:
 return Vector3i(floori(p.x/4.0),floori(p.y/4.0),floori(p.z/4.0))
func remove_world(world:String)->void:
 for row in worlds.get(world,[]):
  var bucket:Array=cells[row.cell]
  bucket.erase(row);size-=1
  if bucket.is_empty():cells.erase(row.cell)
 worlds.erase(world)
func register_world(world:String,records:Dictionary)->int:
 remove_world(world)
 var own:=[]
 for id in records:
  if size>=8192:break
  var p:Vector3=records[id]
  if not p.is_finite() or maxf(absf(p.x),maxf(absf(p.y),absf(p.z)))>100000:continue
  var k:=cell(p)
  var bucket:Array=cells.get(k,[])
  if bucket.size()>=64:continue
  var row:={"world":world,"id":id,"point":p,"cell":k}
  bucket.append(row);cells[k]=bucket;own.append(row);size+=1
 worlds[world]=own
 return own.size()
func update_piece(world:String,id:String,p:Vector3)->bool:
 if not worlds.has(world) or not p.is_finite() or maxf(absf(p.x),maxf(absf(p.y),absf(p.z)))>100000:return false
 var k:=cell(p)
 var row:Dictionary={}
 for r in worlds[world]:
  if r.id==id:row=r;break
 if not row.is_empty() and row.cell==k:row.point=p;return true
 var bucket:Array=cells.get(k,[])
 if bucket.size()>=64 or (row.is_empty() and size>=8192):return false
 if row.is_empty():
  row={"world":world,"id":id,"point":p,"cell":k}
  worlds[world].append(row);size+=1
 else:
  var old:Array=cells[row.cell];old.erase(row)
  if old.is_empty():cells.erase(row.cell)
  row.cell=k;row.point=p
 bucket.append(row);cells[k]=bucket
 return true
func query(e:Dictionary,limit:int,eligible:Callable=Callable())->Array:
 var low:=cell(e.origin-Vector3.ONE*e.radius)
 var high:=cell(e.origin+Vector3.ONE*e.radius)
 var rows:=[]
 var examined:=0
 for x in range(low.x,high.x+1):
  if examined>=512:break
  for y in range(low.y,high.y+1):
   if examined>=512:break
   for z in range(low.z,high.z+1):
    if examined>=512:break
    for row in cells.get(Vector3i(x,y,z),[]):
     if examined>=512:break
     examined+=1
     if eligible.is_valid() and not eligible.call(row.world,row.id):continue
     var s:=sample(e.origin,row.point,e.radius,e.strength)
     if not s.is_empty() and s.amount>.01:
      var r:Dictionary=row.duplicate();r.merge(s);rows.append(r)
 rows.sort_custom(func(a,b):return a.distance<b.distance if a.distance!=b.distance else a.world+"/"+a.id<b.world+"/"+b.id)
 rows.resize(mini(limit,rows.size()));return rows
