extends RefCounted
const Model=preload("res://addons/mazat_structures/stress_model.gd")
const Deformation=preload("res://addons/mazat_structures/deformation_model.gd")
const Thermal=preload("res://addons/mazat_structures/thermal_model.gd")
var thermal_states:Dictionary={}
var thermal_revision:=-1
var deformation_states:Dictionary={}
var resting:Dictionary={}
var order:Array
var nodes:Dictionary
var maximum:Dictionary
var kinds:Dictionary
var health:Dictionary
var loads:Dictionary
var dt:float
var cap:int
var revision:int
var result:={}
var elapsed_ms:=0.0
func run()->void:
	var start:=Time.get_ticks_usec()
	var factors:={}
	for id in deformation_states:
		factors[id]=Deformation.capacity_factor(deformation_states[id])
	var heat_damage:={}
	for id in thermal_states:
		factors[id]=float(factors.get(id,1.0))*Thermal.factor(thermal_states[id],kinds[id])
		heat_damage[id]=Thermal.damage(thermal_states[id],kinds[id])
	result=Model.evaluate(order,nodes,maximum,kinds,health,loads,dt,cap,factors,heat_damage)
	if not deformation_states.is_empty():
		var next:=deformation_states.duplicate()
		for id in result.rows:
			var row:Dictionary=result.rows[id]
			var state:Dictionary=deformation_states[id]
			if row.ratio<.15 and Deformation.magnitude(state)<.001 and not thermal_states.has(id):continue
			next[id]=Deformation.advance(state,kinds[id],row,1.0-health[id]/maximum[id],dt,float(resting.get(id,0.0)))
			if thermal_states.has(id):next[id]=Thermal.deform(next[id],thermal_states[id],kinds[id],dt)
		result.deformations=next
	elapsed_ms=(Time.get_ticks_usec()-start)/1000.0
