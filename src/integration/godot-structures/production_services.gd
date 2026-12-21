extends RefCounted
# Abstract fictional game services.
var nodes:={}
var disabled:={}
var online:={}
func setup(rows:Array)->bool:
 if rows.size()>512:return false
 var candidate:={}
 for row in rows:
  if not row is Dictionary or not row.get("id") is String or candidate.has(row.id) or not row.get("service") in ["power","water","emergency"] or not row.get("links") is Array or row.links.size()>16:return false
  candidate[row.id]=row.duplicate(true)
 for row in candidate.values():
  for id in row.links:
   if not candidate.has(id) or candidate[id].service!=row.service:return false
 nodes=candidate;disabled.clear();online.clear();refresh({});return true
func available(row:Dictionary,health:Dictionary)->bool:
 return not disabled.has(row.id) and (not row.has("piece") or health.is_empty() or health.get(row.piece,0)>0)
func refresh(health:Dictionary)->Array:
 var next:={}
 var queue:=[]
 for row in nodes.values():
  if row.get("source",false) and available(row,health):next[row.id]=true;queue.append(row.id)
 var index:=0
 while index<queue.size():
  var id:Variant=queue[index];index+=1
  for link in nodes[id].links:
   if not next.has(link) and available(nodes[link],health):next[link]=true;queue.append(link)
 var changes:=[]
 for id in nodes:
  if online.has(id)!=next.has(id):changes.append({"id":id,"service":nodes[id].service,"online":next.has(id)})
 online=next;return changes
func set_disabled(id:String,value:bool)->bool:
 if not nodes.has(id):return false
 if value:disabled[id]=true
 else:disabled.erase(id)
 return true
func save()->Array:return disabled.keys()
func restore(ids:Array)->bool:
 for id in ids:
  if not nodes.has(id):return false
 disabled.clear()
 for id in ids:disabled[id]=true
 return true
