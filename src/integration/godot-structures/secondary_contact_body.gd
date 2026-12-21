extends RigidBody3D
# Physics callback only captures bounded numeric samples. No scene-tree change,
# fracture request or object lookup is done from the integrator.
var armed:=false
var identity:={}
var previous:={}
var previous_velocity:=Vector3.ZERO
var age:=0
var buffer:=[]
var guard:=Mutex.new()
const CONTACTS:=4
func arm(info:Dictionary)->void:
	guard.lock()
	identity=info.duplicate(true);previous.clear();buffer.clear()
	previous_velocity=linear_velocity;age=0;armed=true
	guard.unlock()
	max_contacts_reported=CONTACTS
func disarm()->void:
	guard.lock()
	armed=false;identity.clear();buffer.clear();previous.clear();age=0
	guard.unlock()
	max_contacts_reported=0
func drain()->Array:
	guard.lock()
	var out:=buffer;buffer=[]
	guard.unlock()
	return out
func _integrate_forces(state:PhysicsDirectBodyState3D)->void:
	guard.lock()
	if not armed:
		guard.unlock();return
	var current:={};var best:={}
	for i in mini(CONTACTS,state.get_contact_count()):
		var collider:int=state.get_contact_collider_id(i)
		if collider<=0:continue
		current[collider]=true
		# Ignore already-touching surfaces and two initial physics steps after
		# pooled/virtual promotion. This prevents resting-stack damage loops.
		if previous.has(collider) or age<2:continue
		var point:=state.get_contact_collider_position(i)
		var normal:=state.get_contact_local_normal(i).normalized()
		var relative:=previous_velocity-state.get_contact_collider_velocity_at_position(i)
		var observed:=state.get_contact_local_velocity_at_position(i)-state.get_contact_collider_velocity_at_position(i)
		if observed.length_squared()>relative.length_squared():relative=observed
		var speed:=absf(relative.dot(normal))
		if speed<1.2 or not point.is_finite() or not normal.is_finite():continue
		if normal.dot(relative)>0:normal=-normal
		var impulse:=state.get_contact_impulse(i).length()
		if not is_finite(impulse):continue
		var sample:={"collider":collider,"point":point,"normal":normal,"velocity":relative,"speed":speed,"impulse":impulse,"mass":mass,"source":identity.duplicate(true)}
		if not best.has(collider) or speed>best[collider].speed:best[collider]=sample
	for sample in best.values():
		if buffer.size()<CONTACTS:buffer.append(sample)
		else:
			var smallest:=0
			for i in range(1,buffer.size()):
				if buffer[i].speed<buffer[smallest].speed:smallest=i
			if sample.speed>buffer[smallest].speed:buffer[smallest]=sample
	previous=current;previous_velocity=state.linear_velocity;age+=1
	guard.unlock()
