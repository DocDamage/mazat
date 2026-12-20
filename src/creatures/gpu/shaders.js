// All storage layouts are 4-byte aligned; only the inverse skin proposal
// uses f32. The broad-phase kernel uses signed integer outward bounds.
export const BOX_PAIRS_WGSL = `
@group(0) @binding(0) var<storage, read> boxes: array<i32>;
@group(0) @binding(1) var<storage, read_write> pairs: array<atomic<u32>>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let n = arrayLength(&boxes) / 8u;
  let k = gid.x;
  if (k >= n*n) { return; }
  let i = k/n; let j = k%n;
  if (i >= j) { return; }
  let a=i*8u; let b=j*8u;
  let hit = boxes[a]<=boxes[b+3u] && boxes[a+3u]>=boxes[b] &&
    boxes[a+1u]<=boxes[b+4u] && boxes[a+4u]>=boxes[b+1u] &&
    boxes[a+2u]<=boxes[b+5u] && boxes[a+5u]>=boxes[b+2u];
  if(hit){ let slot=atomicAdd(&pairs[0],1u)+1u; if(slot<arrayLength(&pairs)){atomicStore(&pairs[slot],k);} }
}
`;
export const INVERSE_SKIN_WGSL = `
struct VertexInput { raw: vec4<f32>, delta: vec4<f32>, weights: vec4<f32>, ids: vec4<u32> }
struct Bone { x: vec4<f32>, y: vec4<f32>, z: vec4<f32> }
@group(0) @binding(0) var<storage, read> vertices: array<VertexInput>;
@group(0) @binding(1) var<storage, read> bones: array<Bone>;
@group(0) @binding(2) var<storage, read_write> output: array<vec4<f32>>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i=gid.x;
  if(i>=arrayLength(&vertices)){return;}
  let v=vertices[i];
  if(v.delta.w==0.0){output[i]=vec4<f32>(v.raw.xyz,1.0);return;}
  var x=vec3<f32>(0.0); var y=vec3<f32>(0.0); var z=vec3<f32>(0.0);
  for(var k=0u;k<4u;k=k+1u){
    let w=v.weights[k]; let j=v.ids[k];
    if(w!=0.0){
      if(j>=arrayLength(&bones)){output[i]=vec4<f32>(v.raw.xyz,0.0);return;}
      x+=w*bones[j].x.xyz; y+=w*bones[j].y.xyz; z+=w*bones[j].z.xyz;
    }
  }
  let yz=cross(y,z); let zx=cross(z,x); let xy=cross(x,y);
  let det=dot(x,yz);
  let norm=max(length(x),max(length(y),length(z)));
  // Refuse near-singular or excessively ill-conditioned blends. The exact
  // skin audit on the CPU also rejects an inaccurate proposal.
  if(!(abs(det)>max(1e-6,1e-4*norm*norm*norm)) || !(norm<10000.0)){
    output[i]=vec4<f32>(v.raw.xyz,0.0);return;
  }
  let d=v.delta.xyz;
  let correction=(yz*d.x+zx*d.y+xy*d.z)/det;
  output[i]=vec4<f32>(v.raw.xyz+correction,1.0);
}
`;
export const CONTACT_FLAGS_WGSL = `
@group(0) @binding(0) var<storage, read> queries: array<i32>;
@group(0) @binding(1) var<storage, read> fields: array<i32>;
@group(0) @binding(2) var<storage, read_write> output: array<u32>;
@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) gid: vec3<u32>){
 let n=arrayLength(&queries)/8u; let m=arrayLength(&fields)/8u;
 let k=gid.x;if(k>=n*m){return;}
 let a=(k/m)*8u;let b=(k%m)*8u;
 let hit=queries[a]<=fields[b+3u]&&queries[a+3u]>=fields[b]&&
  queries[a+1u]<=fields[b+4u]&&queries[a+4u]>=fields[b+1u]&&
  queries[a+2u]<=fields[b+5u]&&queries[a+5u]>=fields[b+2u];
 output[k]=select(0u,1u,hit);
}
`;
