extends RefCounted
# Conservative controller with asymmetric hysteresis. Level 0 = full, 3 = stressed.
var level:=0
var minimum_level:=0
var ewma:=16.67
var slow:=0
var fast:=0
var sample_count:=0
var target_ms:=1000.0/60.0
const PROFILES=[
	{"physics":64,"high":48,"mid":128,"far":512,"near_radius":24.0,"mid_radius":55.0,"far_radius":150.0,"workers":4,"uploads":2,"changes":4,"detail_modules":24,"shards":5,"shadows":16},
	{"physics":40,"high":28,"mid":96,"far":384,"near_radius":19.0,"mid_radius":45.0,"far_radius":125.0,"workers":3,"uploads":1,"changes":3,"detail_modules":16,"shards":4,"shadows":8},
	{"physics":24,"high":16,"mid":64,"far":256,"near_radius":14.0,"mid_radius":33.0,"far_radius":100.0,"workers":2,"uploads":1,"changes":2,"detail_modules":10,"shards":3,"shadows":4},
	{"physics":12,"high":8,"mid":32,"far":128,"near_radius":10.0,"mid_radius":24.0,"far_radius":80.0,"workers":1,"uploads":1,"changes":1,"detail_modules":6,"shards":2,"shadows":0}
]
func observe(ms:float,backlog:int,active:int)->bool:
	if not is_finite(ms) or ms<=0:return false
	sample_count+=1
	ewma=lerpf(ewma,clampf(ms,1.0,100.0),.08)
	# Ignore single-frame spikes; react to sustained frame pressure or overload.
	var congested:bool=backlog>96 or active>PROFILES[level].physics+8
	if ewma>target_ms*1.12 or congested:
		slow+=1;fast=0
	elif ewma<target_ms*1.035 and backlog<12 and active<=PROFILES[level].physics:
		fast+=1;slow=maxi(0,slow-1)
	else:
		slow=maxi(0,slow-1);fast=0
	var previous:=level
	if slow>=8 and level<3:level+=1;slow=0;fast=0
	elif fast>=120 and level>minimum_level:level-=1;fast=0;slow=0
	return level!=previous
func limits()->Dictionary:
	return PROFILES[level].duplicate()
