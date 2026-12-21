// Static structures only. Keep standalone authoring independent of avatar imports.
export function readGlb(bytes){
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
  const word=i=>v.getUint32(i,true);
  const end=20+word(12);
  if(word(0)!==0x46546c67||word(4)!==2||word(8)!==bytes.length||word(16)!==0x4e4f534a||
     end+8>bytes.length||word(end+4)!==0x004e4942||end+8+word(end)!==bytes.length||word(end)%4)
    throw Error('Invalid GLB container');
  const doc=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(20,end)));
  if(doc.buffers?.length!==1||'uri' in doc.buffers[0])throw Error('Expected one embedded GLB buffer');
  return {doc,binary:bytes.subarray(end+8)};
}
export function packGlb(doc,chunks,length){
  doc.buffers[0].byteLength=length;
  const json=new TextEncoder().encode(JSON.stringify(doc)), n=Math.ceil(json.length/4)*4;
  const out=new Uint8Array(28+n+Math.ceil(length/4)*4),v=new DataView(out.buffer);
  [0x46546c67,2,out.length,n,0x4e4f534a].forEach((x,i)=>v.setUint32(i*4,x,true));
  out.fill(32,20,20+n);out.set(json,20);
  v.setUint32(20+n,out.length-n-28,true);v.setUint32(24+n,0x004e4942,true);
  let offset=n+28;
  for(const chunk of chunks){out.set(chunk,offset);offset+=chunk.byteLength}
  if(offset!==n+28+length)throw Error('Binary length mismatch');
  return out;
}
