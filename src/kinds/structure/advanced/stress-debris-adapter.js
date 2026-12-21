import * as T from 'three';
import {STRESS_MATERIALS} from './stress-model.js';
// Concrete bridge for static single closed mesh/module. The host supplies
// source resolution and atomic render/collider swaps; V12 owns debris meshes.
// A refusal leaves authoritative health and source state intact.
export function createStressDebrisAdapter({debris,resolveSource,applyStates,budget=6000}){
 if(!debris?.client||typeof resolveSource!=='function'||typeof applyStates!=='function'||!Number.isInteger(budget)||budget<12||budget>20000)throw Error('Invalid stress/debris adapter');
 return {
  async prepareStates(changes,context){
   const rows=[];
   const dispose=()=>{for(const r of rows)if(!r.transferred)r.result.dispose()};
   try{
    for(const c of changes){
     if(c.state!=='fractured')continue;
     const mesh=resolveSource(c.id);
     if(!mesh?.isMesh||mesh.isSkinnedMesh||mesh.isInstancedMesh){dispose();return null}
     mesh.updateWorldMatrix(true,false);mesh.geometry.computeBoundingBox();
     const point=context.internal?mesh.geometry.boundingBox.getCenter(new T.Vector3()).applyMatrix4(mesh.matrixWorld):new T.Vector3(...context.point);
     const normal=new T.Vector3(...(context.internal?[0,1,0]:context.normal)).applyMatrix3(new T.Matrix3().getNormalMatrix(mesh.matrixWorld).invert()).normalize();
     const kind=context.kinds.get(c.id);
     const matrix=mesh.matrixWorld.clone(),geometry=mesh.geometry;
     const result=await debris.cut(mesh,{point,face:{normal}},{kind,budget,count:STRESS_MATERIALS[kind].shards});
     if(!result){dispose();return null}
     rows.push({id:c.id,mesh,matrix,geometry,kind,result,transferred:false});
    }
    return {rows,dispose};
   }catch(error){dispose();throw error}
  },
  commitStates(changes,context){
   const staged=context.staged;
   const rows=staged?.rows??[],admitted=[];
   if(changes.some(c=>c.state==='fractured')&&rows.length!==changes.filter(c=>c.state==='fractured').length)return false;
   let accepted=false;
   try{
    for(const row of rows){
     row.mesh.updateWorldMatrix(true,false);
     if(row.geometry!==row.mesh.geometry||!row.matrix.equals(row.mesh.matrixWorld)||resolveSource(row.id)!==row.mesh)return false;
     const impulse=new T.Vector3(...(context.internal?[0,0,0]:context.impulse));
     if(!debris.admit(row.id,row.result,{kind:row.kind,impulse,lineage:context.lineages?.get(row.id)??null}))return false;
     row.transferred=true;admitted.push(row.id);
    }
    if(applyStates(changes,context)!==true)return false;
    // Source collision and visuals were committed atomically by host.
    for(const c of changes)if(c.from==='fractured'&&c.state!=='fractured')debris.remove(c.id);
    accepted=true;return true;
   }finally{
    if(!accepted)for(const id of admitted)debris.remove(id);
   }
  }
 };
}
