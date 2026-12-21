extends RefCounted
# Each channel: type, count, lifetime, speed, gravity, size, tint.
# Smoke means suspended fine particulate/hot haze, not a fire simulation.
const PROFILES={
 "stone":[["dust",36,1.7,2.4,0.3,.55,Color("#b7ad9c")],["chips",24,.9,5.0,-9.8,.075,Color("#8b8273")],["smoke",12,3.2,.65,.40,.8,Color("#9b978d")]],
 "concrete":[["dust",48,2.1,3.0,.2,.65,Color("#b9b6ab")],["chips",24,1.1,5.2,-9.8,.065,Color("#97988f")],["smoke",16,3.5,.7,.35,.9,Color("#a4a29b")]],
 "wood":[["dust",24,1.3,2.1,.1,.42,Color("#c9a170")],["chips",32,1.0,5.1,-9.8,.10,Color("#a3723e")]],
 "glass":[["chips",40,.85,6.5,-9.8,.065,Color("#c5e6ed")],["dust",12,.7,1.5,.1,.2,Color("#d4e4e5")]],
 "steel":[["sparks",40,.55,8.0,-5.0,.035,Color("#ffbd61")],["chips",12,.85,5.8,-9.8,.055,Color("#8a9ca5")],["smoke",8,1.7,.7,.45,.45,Color("#777d80")]]
}
const LIMITS=[
 {"emitters":24,"particles":768,"voices":12,"events":6,"range":60.0,"density":1.0},
 {"emitters":16,"particles":448,"voices":8,"events":4,"range":45.0,"density":.72},
 {"emitters":10,"particles":256,"voices":5,"events":3,"range":32.0,"density":.48},
 {"emitters":6,"particles":112,"voices":3,"events":1,"range":22.0,"density":.30}
]
static func channels(kind:String,damage:float,broken:bool,internal:bool)->Array:
 var list:Array=[]
 for row in PROFILES.get(kind,PROFILES.stone):
  if row[0]=="smoke" and not broken and damage<.55:continue
  if row[0]=="sparks" and (internal or damage<.08):continue
  list.append(row)
 return list
