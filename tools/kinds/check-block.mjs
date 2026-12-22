// Restyle three real blocks, export them and walk them in Godot.
// node tools/kinds/check-block.mjs NEW_OUTPUT_DIR   (set GODOT if it is not on PATH)
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const PLACE='niagara_on_the_lake',tool=n=>fileURLToPath(new URL(n,import.meta.url)),godot=process.env.GODOT||'godot';
// Lots are named by address, so a rebaked map fails here instead of moving the test.
export const BLOCKS={
 street:{near:'1040,1190,60',area:'15,17,16,19',lots:{'1059.150,1181.400':'colonial','1032.500,1164.550':'english_cottage','1020.100,1156.200':'alpine',
  '1049.600,1220.950':'craftsman','1037.250,1213.900':'victorian','1026.600,1203.550':'scandinavian','1012.250,1196.150':'farmhouse'}},
 upper:{near:'127,950,40',area:'0,13,2,15',lots:{'120.200,964.200':'craftsman','127.550,950.300':'colonial','135.400,938.300':'bavarian','119.100,931.850':'cotswolds'}},
 // Sloping ground: up to 0.67 m is cut or filled under these porches and ramps.
 slope:{near:'1457,645,45',area:'22,9,23,10',lots:{'1457.600,676.700':'craftsman','1444.850,660.900':'alpine','1469.900,607.850':'craftsman'}}
};
function run(name,bin,args,needle){
 return new Promise((done,fail)=>{
  const p=spawn(bin,args,{timeout:600000}),out=[];
  for(const s of [p.stdout,p.stderr])s.on('data',d=>out.push(d));
  p.on('error',e=>fail(e.code==='ENOENT'?Error('Cannot start '+bin+'. Set GODOT to the full path of the engine executable.'):e));
  p.on('close',(code,signal)=>{
   const log=Buffer.concat(out).toString('utf8');
   if(code!==0||/(SCRIPT ERROR:|\bERROR:|FAIL )/.test(log)||needle&&!log.includes(needle))return fail(Error(name+' failed ('+(signal??code)+'): '+args.join(' ')+'\n'+log.slice(-3000)));
   done(log);
  });
 });
}
async function block(root,name,{near,area,lots}){
 const list=join(root,name+'-lots.json'),approved=join(root,name+'-approved.json'),out=join(root,name),node=process.execPath;
 await run(name,node,[tool('skin-lots.mjs'),PLACE,list,'1','--near',near]);
 const rows=JSON.parse(await readFile(list,'utf8')).filter(r=>lots[r.key]);
 if(rows.length!==Object.keys(lots).length)throw Error(name+': the map no longer has these lots');
 await writeFile(approved,JSON.stringify(rows.map(r=>({...r,region:lots[r.key],approved:true})),null,2));
 console.log(await run(name,node,[tool('skin-lots.mjs'),'check',PLACE,approved],'MAZAT LOTS FIT'));
 await run(name,node,[tool('export-town.mjs'),PLACE,out,'--area',area,'--lots',approved],'MAZAT TOWN EXPORTED');
 await run(name,node,[tool('check-town-assets.mjs'),out],'MAZAT TOWN ASSETS VERIFIED');
 await run(name,godot,['--headless','--path',out,'--import']);
 console.log(await run(name,godot,['--headless','--fixed-fps','60','--path',out,'--script','addons/mazat_structures/verify_lots.gd'],'MAZAT LOTS VERIFIED'));
}
const root=resolve(process.argv[2]??'block-check');await mkdir(root);
await Promise.all(Object.entries(BLOCKS).map(([name,b])=>block(root,name,b)));
console.log('MAZAT BLOCKS VERIFIED',Object.keys(BLOCKS).length);
