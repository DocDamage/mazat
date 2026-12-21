import {createServer} from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {Authority} from '../../../src/kinds/structure/production/replication.js';
// Loopback development transport. No public deployment or external auth claims.
// Server-generated opaque peer tokens never included in replication snapshots.
export function createLocalTransport(authority,{maxBody=2048,maxPeers=16}={}){
 if(!(authority instanceof Authority)||!Number.isSafeInteger(maxBody)||maxBody<256||maxBody>65536||!Number.isInteger(maxPeers)||maxPeers<1||maxPeers>32)throw Error('Invalid transport');
 const peers=new Map(),send=(res,status,data)=>{const body=JSON.stringify(data);res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(body)};
 function grant(peer){if(peers.size>=maxPeers||!authority.connect(peer))throw Error('Peer unavailable');const token=randomBytes(32).toString('hex');peers.set(peer,token);return token}
 function revoke(peer){peers.delete(peer);authority.disconnect(peer)}
 const authenticate=req=>{const value=req.headers.authorization;if(typeof value!=='string'||!/^Bearer [a-f0-9]{64}$/.test(value))return null;const token=Buffer.from(value.slice(7),'hex');for(const [peer,t] of peers)if(timingSafeEqual(Buffer.from(t,'hex'),token))return peer;return null};
 const server=createServer(async(req,res)=>{
  if(req.headers.origin){send(res,403,{error:'Origin not permitted'});return}
  const peer=authenticate(req);if(!peer){send(res,401,{error:'Unauthorized'});return}
  if(req.method==='GET'&&/^\/since\?revision=\d+$/.test(req.url)){try{send(res,200,authority.since(Number(req.url.split('=')[1])))}catch{send(res,409,{error:'Invalid revision'})}return}
  if(req.method==='GET'&&req.url==='/snapshot'){try{send(res,200,authority.state())}catch{send(res,409,{error:'Busy',expectedSequence:(authority.peers.get(peer)?.seq??0)+1})}return}
  if(req.method!=='POST'||req.url!=='/intent'||!req.headers['content-type']?.startsWith('application/json')){send(res,404,{error:'Not found'});return}
  if(Number(req.headers['content-length']??0)>maxBody){send(res,413,{error:'Request too large'});req.resume();return}
  let size=0,chunks=[];try{
   for await(const chunk of req){size+=chunk.length;if(size>maxBody){send(res,413,{error:'Request too large'});return}chunks.push(chunk)}
   const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));const packet=await authority.receive(peer,input);send(res,200,packet);
  }catch{if(!res.headersSent)send(res,409,{error:'Intent rejected',expectedSequence:(authority.peers.get(peer)?.seq??0)+1})}
 });server.requestTimeout=5000;server.headersTimeout=5000;server.maxHeadersCount=24;server.maxConnections=32;
 return {grant,revoke,async listen(){await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>{server.off('error',reject);resolve()})});return 'http://127.0.0.1:'+server.address().port},async close(){for(const p of [...peers.keys()])revoke(p);server.closeAllConnections();await new Promise(r=>server.close(r))}}
}
export class LocalPeer {
 constructor(endpoint,token){const u=new URL(endpoint);if(u.hostname!=='127.0.0.1'||u.protocol!=='http:'||!/^([a-f0-9]{64})$/.test(token))throw Error('Loopback transport required');this.endpoint=u.origin;this.token=token;this.sequence=0}
 async request(path,body){const r=await fetch(this.endpoint+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+this.token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(5000)});const packet=await r.json();if(!r.ok){if(r.status===409&&Number.isSafeInteger(packet.expectedSequence)&&packet.expectedSequence>0)this.sequence=packet.expectedSequence-1;throw Error('Transport '+r.status)}return packet}
 async intent(action,target){if(this.pending)throw Error('Intent pending; retry or resync');this.pending={seq:++this.sequence,action,target};return this.retry()}
 async retry(){if(!this.pending||this.sending)throw Error('No retry available');this.sending=true;try{const p=await this.request('/intent',this.pending);this.pending=null;return p}catch(e){if(e.message.startsWith('Transport '))this.pending=null;throw e}finally{this.sending=false}}
 since(revision){return this.request('/since?revision='+revision)}
 snapshot(){return this.request('/snapshot')}
}
