extends RefCounted
var size:=Vector2i.ZERO
var cells:=PackedByteArray()
var revision:=0
func setup(dimensions:Vector2i)->bool:
 if dimensions.x<1 or dimensions.y<1 or dimensions.x*dimensions.y>65536:return false
 size=dimensions;cells.resize(size.x*size.y);cells.fill(0);revision+=1;return true
func index(p:Vector2i)->int:
 if p.x<0 or p.y<0 or p.x>=size.x or p.y>=size.y:return -1
 return p.y*size.x+p.x
func set_blocked(p:Vector2i,blocked:bool)->bool:
 var i:=index(p)
 if i<0:return false
 if cells[i]!=int(blocked):cells[i]=int(blocked);revision+=1
 return true
func route(start:Vector2i,finish:Vector2i,budget:=4096)->Array[Vector2i]:
 var a:=index(start);var b:=index(finish)
 var path:Array[Vector2i]=[]
 if a<0 or b<0 or cells[a]!=0 or cells[b]!=0:return path
 var previous:=PackedInt32Array();previous.resize(cells.size());previous.fill(-1);previous[a]=a
 var q:=PackedInt32Array([a]);var cursor:=0
 while cursor<q.size() and cursor<clampi(budget,1,8192):
  var k:=q[cursor];cursor+=1
  @warning_ignore("integer_division")
  var p:=Vector2i(k%size.x,k/size.x)
  if k==b:
   while k!=a:
    @warning_ignore("integer_division")
    path.push_front(Vector2i(k%size.x,k/size.x));k=previous[k]
   path.push_front(start);return path
  for delta in [Vector2i.LEFT,Vector2i.RIGHT,Vector2i.UP,Vector2i.DOWN]:
   var n:=index(p+delta)
   if n>=0 and cells[n]==0 and previous[n]<0:previous[n]=k;q.append(n)
 return path
