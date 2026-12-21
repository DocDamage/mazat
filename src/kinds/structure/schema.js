const ID=/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,79}$/;
const HASH=/^[a-f0-9]{64}$/;
export const STATES=["intact","damaged","fractured"];
export const SLOTS=["mat_ext","mat_int","mat_trim","mat_glass"];
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const obj=x=>x&&typeof x==="object"&&!Array.isArray(x);
export function validateIndex(index) {
  check(index?.version===1&&obj(index.kits),"Invalid structure catalog version");
  for(const [id,k] of Object.entries(index.kits)){
    check(ID.test(id)&&HASH.test(k.revision)&&Array.isArray(k.cell)&&k.cell.length===2&&k.cell.every(n=>Number.isFinite(n)&&n>0&&n<=20),"Invalid kit grid "+id);
    check(Number.isFinite(k.thickness)&&k.thickness>.03&&k.thickness<=1,"Invalid kit thickness");
    check(obj(k.pieces)&&Object.keys(k.pieces).length<=100,"Invalid piece list");
    for(const [name,p] of Object.entries(k.pieces)){
      check(ID.test(name)&&["edge","vertex","plane"].includes(p.slot)&&Number.isFinite(p.health)&&p.health>0&&p.health<=100000,"Invalid piece "+name);
      check(p.license&&["author","license","source"].every(k=>typeof p.license[k]==="string"&&p.license[k].trim()),"Missing piece provenance");
      for(const state of STATES){
        const s=p.states?.[state];
        check(s&&HASH.test(s.sha256)&&s.file===s.sha256+".glb"&&Number.isSafeInteger(s.bytes)&&s.bytes>28&&s.bytes<=50_000_000,"Invalid state "+name+"/"+state);
        check(Array.isArray(s.colliders)&&s.colliders.length<=64&&Array.isArray(s.chunks)&&s.chunks.length<=64,"Invalid body shapes");
        for(const b of [...s.colliders,...s.chunks]){
          check(ID.test(b.id)&&Array.isArray(b.center)&&b.center.length===3&&b.center.every(n=>Number.isFinite(n)&&Math.abs(n)<=100)&&Array.isArray(b.size)&&b.size.length===3&&b.size.every(n=>Number.isFinite(n)&&n>0&&n<=30),"Invalid authored collider");
        }
        check(new Set(s.chunks.map(b=>b.id)).size===s.chunks.length,"Duplicate chunk ID");
        check(state==="fractured"?s.chunks.length>=4:s.chunks.length===0,"Incorrect fracture metadata");
      }
    }
  }return index;
}
export function yaw(facing){return facing*Math.PI/180}
export function turn([x,z],facing){
  switch(facing){case 0:return [x,z];case 90:return [z,-x];case 180:return [-x,-z];case 270:return [-z,x];default:throw Error("Invalid facing")}
}
export function slotFor(piece,p) {
  const [x,y,z]=piece.cell;
  if(p.slot==="vertex")return "v:"+[x,y,z].join(",");
  if(p.slot==="plane")return "p:"+[x,y,z].join(",");
  const [dx,dz]=turn([1,0],piece.facing),ends=[[x,z],[x+dx,z+dz]].map(v=>v.join(",")).sort();
  return "e:"+y+":"+ends.join("|");
}
export function transformFor(piece,kit,p){
  let [x,y,z]=piece.cell;
  if(p.slot==="edge"){const [dx,dz]=turn([.5,0],piece.facing);x+=dx;z+=dz}
  if(p.slot==="plane"){x+=.5;z+=.5}
  const a=yaw(piece.facing)/2;
  return {translation:[x*kit.cell[0],y*kit.cell[1],z*kit.cell[0]],rotation:[0,Math.sin(a),0,Math.cos(a)]};
}
export function validateProject(raw,index) {
  validateIndex(index);
  check(raw?.kind==="structure"&&raw.schemaVersion===1,"Unsupported structure project");
  check(typeof raw.name==="string"&&raw.name.trim()&&raw.name.length<=100,"Invalid name");
  check(ID.test(raw.kit)&&Object.hasOwn(index.kits,raw.kit),"Unknown kit");
  const kit=index.kits[raw.kit];
  check(raw.kitRevision===kit.revision,"Kit revision mismatch; explicit migration required");
  check(raw.grid&&JSON.stringify(raw.grid.cell)===JSON.stringify(kit.cell)&&raw.grid.thickness===kit.thickness,"Grid differs from pinned kit");
  check(obj(raw.palette)&&SLOTS.every(s=>/^#[0-9a-fA-F]{6}$/.test(raw.palette[s]))&&Object.keys(raw.palette).length===SLOTS.length,"Invalid palette");
  check(Array.isArray(raw.pieces)&&raw.pieces.length>0&&raw.pieces.length<=2000,"Invalid piece count");
  check(Number.isFinite(raw.destruction?.damagedAt)&&raw.destruction.damagedAt>0&&raw.destruction.damagedAt<1,"Invalid damaged threshold");
  const ids=new Set(),slots=new Set();
  for(const r of raw.pieces){
    check(ID.test(r.id)&&!ids.has(r.id),"Invalid/duplicate instance ID");
    check(ID.test(r.piece)&&Object.hasOwn(kit.pieces,r.piece),"Unknown piece");
    check(Array.isArray(r.cell)&&r.cell.length===3&&r.cell.every(n=>Number.isSafeInteger(n)&&Math.abs(n)<=512)&&r.cell[1]>=0,"Invalid cell");
    check([0,90,180,270].includes(r.facing)&&STATES.includes(r.state),"Invalid facing/state");
    const p=kit.pieces[r.piece],slot=slotFor(r,p);
    check(!slots.has(slot),"Overlapping slot: "+slot);
    if(r.health!==undefined)check(Number.isFinite(r.health)&&r.health>0&&r.health<=100000,"Invalid max health");
    ids.add(r.id);slots.add(slot);
  }
  return structuredClone(raw);
}
export function blank(index,kitId="starter_kit"){
  const kit=index.kits[kitId];
  if(!kit||!Object.hasOwn(index.kits,kitId))throw Error("Selected kit not installed");
  const piece=kitId==="starter_kit"?"wall_solid":Object.keys(kit.pieces)[0];
  if(!piece)throw Error("Kit has no pieces");
  return {kind:"structure",schemaVersion:1,name:kitId==="starter_kit"?"Corner Shop":"New Structure",kit:kitId,kitRevision:kit.revision,grid:{cell:kit.cell.slice(),thickness:kit.thickness},
    palette:{mat_ext:"#c9b8a3",mat_int:"#e9e4dc",mat_trim:"#3b3f4a",mat_glass:"#9fc6d8"},
    pieces:[{id:"wall1",piece,cell:[0,0,0],facing:0,state:"intact"}],destruction:{damagedAt:.5}};
}
