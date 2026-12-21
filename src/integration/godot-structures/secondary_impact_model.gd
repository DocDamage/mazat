extends RefCounted
# Relative game-damage tuning, not a real structure or engineering calculation.
const TRANSFER={"steel":1.15,"stone":1.0,"concrete":.95,"wood":.56,"glass":.35}
static func amount(mass:float,speed:float,impulse:float,material:String,max_health:float)->float:
	if not is_finite(mass) or not is_finite(speed) or not is_finite(impulse) or not is_finite(max_health) or mass<=0 or speed<1.2 or impulse<0 or max_health<=0:return 0.0
	var m:=clampf(mass,.05,5000)
	var v:=clampf(speed,0,25)
	# Bound solver impulse by observed closing speed so resting solver forces,
	# spawn penetration and outlier contact impulses cannot dominate.
	var j:=minf(impulse,m*v*1.5)
	var damage:float=(.004*m*v*v+.025*j)*TRANSFER.get(material,.8)
	return clampf(damage,0,max_health*2.0) if damage>=.65 else 0.0
