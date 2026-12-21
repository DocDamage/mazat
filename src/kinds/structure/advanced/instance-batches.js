import * as T from 'three';
// Opt-in optimization for static opaque repeated geometry only. Originals
// retain identity for editor selection/ownership. No collider changes.
export class StructureInstanceBatches{
 constructor(root,{min=3}={}){this.root=root;this.min=min;this.group=null;this.hidden=[];this.stats={batches:0,meshes:0}}
 clear(){
  for(const m of this.hidden)m.visible=true;this.hidden=[];
  if(this.group){this.group.removeFromParent();for(const m of this.group.children)m.dispose();this.group=null}
  this.stats={batches:0,meshes:0};
 }
 build(){
  this.clear();const root=this.root;root.updateWorldMatrix(true,true);
  const inverse=root.matrixWorld.clone().invert(),groups=new Map();
  root.traverse(m=>{
   if(!m.isMesh||m.isSkinnedMesh||m.isInstancedMesh||m.morphTargetInfluences?.length||Array.isArray(m.material)||!m.material||m.material.transparent||m.material.alphaTest>0||m.material.isShaderMaterial||m.geometry?.morphAttributes?.position?.length||m.renderOrder!==0||m.onBeforeRender!==T.Object3D.prototype.onBeforeRender)return;
   for(let x=m;x;x=x.parent){if(!x.visible)return;if(x===root)break}
   const matrix=inverse.clone().multiply(m.matrixWorld);if(!matrix.elements.every(Number.isFinite)||matrix.determinant()<=0)return;
   const key=[m.geometry.uuid,m.material.uuid,m.castShadow,m.receiveShadow,m.layers.mask,m.frustumCulled].join('/');
   const list=groups.get(key)??[];list.push({m,matrix});groups.set(key,list);
  });
  this.group=new T.Group();this.group.name='MAZAT_StaticInstanceBatches';
  for(const list of groups.values()){
   if(list.length<this.min)continue;const first=list[0].m,batch=new T.InstancedMesh(first.geometry,first.material,list.length);
   batch.castShadow=first.castShadow;batch.receiveShadow=first.receiveShadow;batch.layers.mask=first.layers.mask;batch.frustumCulled=first.frustumCulled;
   batch.userData.sources=list.map(x=>x.m);
   list.forEach(({m,matrix},i)=>{batch.setMatrixAt(i,matrix);m.visible=false;this.hidden.push(m)});
   batch.instanceMatrix.needsUpdate=true;batch.computeBoundingBox();batch.computeBoundingSphere();this.group.add(batch);
   this.stats.batches++;this.stats.meshes+=list.length;
  }
  root.add(this.group);return {...this.stats};
 }
 source(intersection){return intersection.object.userData.sources?.[intersection.instanceId]??intersection.object}
}
