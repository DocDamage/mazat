extends RefCounted
# One private RenderingDevice per eligible background job. Compatibility/headless
# callers keep the CPU path. Only unambiguous whole-triangle sides leave the GPU.
const SOURCE := """
#version 450
layout(local_size_x=64) in;
layout(set=0,binding=0,std430) readonly buffer Input { vec4 positions[]; };
layout(set=0,binding=1,std430) readonly buffer Params { vec4 origin; vec4 normal; uint count; } params;
layout(set=0,binding=2,std430) writeonly buffer Output { int sides[]; };
void main(){
	uint i=gl_GlobalInvocationID.x;
	if(i>=params.count)return;
	vec3 a=positions[i*3].xyz,b=positions[i*3+1].xyz,c=positions[i*3+2].xyz;
	vec3 o=params.origin.xyz,n=params.normal.xyz;
	vec3 d=vec3(dot(a-o,n),dot(b-o,n),dot(c-o,n));
	float guard=0.0001+0.000008*(length(a)+length(b)+length(c)+length(o));
	sides[i]=(min(d.x,min(d.y,d.z))>guard)?1:((max(d.x,max(d.y,d.z)) < -guard)?-1:0);
}
"""
var rd:RenderingDevice
var shader:=RID()
var pipeline:=RID()
var input_buffer:=RID()
var config_buffer:=RID()
var output_buffer:=RID()
var uniform_set:=RID()
var capacity:=0
var buffer_allocations:=0
var minimum:=2048
var dispatches:=0
var classified:=0
var failed:=false
var reason:=""
func initialize()->bool:
	rd=RenderingServer.create_local_rendering_device()
	if rd==null:reason="local RenderingDevice unavailable";return false
	var source:=RDShaderSource.new();source.source_compute=SOURCE
	var spirv:=rd.shader_compile_spirv_from_source(source)
	if spirv==null or spirv.compile_error_compute!="":
		reason="SPIR-V compilation failed" if spirv==null else spirv.compile_error_compute
		close();return false
	shader=rd.shader_create_from_spirv(spirv)
	if not shader.is_valid():close();return false
	pipeline=rd.compute_pipeline_create(shader)
	if not pipeline.is_valid():close();return false
	return true
func free_buffers()->void:
	if rd!=null:
		if uniform_set.is_valid():rd.free_rid(uniform_set)
		for rid in [input_buffer,config_buffer,output_buffer]:
			if rid.is_valid():rd.free_rid(rid)
	input_buffer=RID();config_buffer=RID();output_buffer=RID();uniform_set=RID();capacity=0

func ensure_buffers(count:int)->bool:
	if count<=capacity and uniform_set.is_valid():return true
	if count<1 or count>262144:return false
	var desired:=clampi(maxi(count,capacity*2),count,262144)
	free_buffers()
	input_buffer=rd.storage_buffer_create(desired*48)
	config_buffer=rd.storage_buffer_create(48)
	output_buffer=rd.storage_buffer_create(desired*4)
	if not input_buffer.is_valid() or not config_buffer.is_valid() or not output_buffer.is_valid():
		free_buffers();return false
	var uniforms:Array[RDUniform]=[]
	var buffers:=[input_buffer,config_buffer,output_buffer]
	for i in 3:
		var binding:=RDUniform.new()
		binding.uniform_type=RenderingDevice.UNIFORM_TYPE_STORAGE_BUFFER;binding.binding=i;binding.add_id(buffers[i]);uniforms.append(binding)
	uniform_set=rd.uniform_set_create(uniforms,shader,0)
	if not uniform_set.is_valid():free_buffers();return false
	capacity=desired;buffer_allocations+=3
	return true

func classify(faces:Array,o:Vector3,n:Vector3)->PackedInt32Array:
	if failed or faces.size()<minimum:return PackedInt32Array()
	if rd==null and not initialize():failed=true;return PackedInt32Array()
	if not ensure_buffers(faces.size()):failed=true;return PackedInt32Array()
	var floats:=PackedFloat32Array();floats.resize(faces.size()*12)
	var cursor:=0
	for f in faces:
		for i in 3:
			var p:Vector3=f[i][0]
			floats[cursor]=p.x;floats[cursor+1]=p.y;floats[cursor+2]=p.z;cursor+=4
	var bytes:=floats.to_byte_array()
	var params:=PackedFloat32Array([o.x,o.y,o.z,0,n.x,n.y,n.z,0,0,0,0,0]).to_byte_array()
	params.encode_u32(32,faces.size())
	if rd.buffer_update(input_buffer,0,bytes.size(),bytes)!=OK or rd.buffer_update(config_buffer,0,params.size(),params)!=OK:
		failed=true;return PackedInt32Array()
	var list:=rd.compute_list_begin()
	rd.compute_list_bind_compute_pipeline(list,pipeline)
	rd.compute_list_bind_uniform_set(list,uniform_set,0)
	rd.compute_list_dispatch(list,ceili(faces.size()/64.0),1,1)
	rd.compute_list_end()
	rd.submit();rd.sync()
	var result:=rd.buffer_get_data(output_buffer,0,faces.size()*4).to_int32_array()
	if result.size()!=faces.size():failed=true;return PackedInt32Array()
	for value in result:
		if value not in [-1,0,1]:failed=true;return PackedInt32Array()
		if value!=0:classified+=1
	dispatches+=1
	return result
func close()->void:
	free_buffers()
	if rd!=null:
		if pipeline.is_valid():rd.free_rid(pipeline)
		if shader.is_valid():rd.free_rid(shader)
		rd.free()
	rd=null;pipeline=RID();shader=RID()
