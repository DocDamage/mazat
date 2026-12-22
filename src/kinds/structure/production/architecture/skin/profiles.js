// id, base style, wall, roof, pitch, eave, bay, flags, siding, roof colour, trim, door
// P porch, C chimney, S shutters, W widow's walk, B exposed posts.
const profiles = [
 ['colonial','colonial','wood','gable',36,.29,2.4,'CS','f4e9cb','424658','fff7e6','873738'],
 ['craftsman','modern','wood','gable',24,.78,3.1,'PCB','af744b','44544b','593a29','375946'],
 ['victorian','gothic','wood','mansard',45,.32,2.2,'PSW','c1b0cd','514464','f9e8ca','663959'],
 ['farmhouse','colonial','wood','gable',40,.40,2.8,'PC','f8eedd','7c443c','f6d6a2','973626'],
 ['adirondack','medieval','wood','gable',43,.65,3.2,'PCB','865537','414938','532e23','785032'],
 ['adobe','classical','plaster','parapet',0,.22,3.5,'B','d8986d','995743','6a4132','447779'],
 ['creole','colonial','wood','hip',28,.50,2.2,'PS','ebbd73','53615a','f5ede4','356558'],
 ['canadian_mountain','medieval','wood','gable',48,.70,3.0,'PCB','a57857','384754','583d2a','47637a'],
 ['fachwerk','medieval','plaster','gable',48,.35,2.3,'BC','f6dfb6','913c2e','543529','6d3823'],
 ['normandy','medieval','stone','hip',47,.30,2.6,'CB','ceb287','424b5c','60392e','3e5361'],
 ['tudor','medieval','plaster','gable',50,.40,2.4,'CB','f8ebd8','794533','432821','56312b'],
 ['cotswolds','medieval','stone','gable',44,.19,3.3,'C','dcba83','907862','eee0c5','4d675b'],
 ['tuscan','classical','stone','hip',23,.41,2.7,'CS','dcb077','ba583d','f3e1bd','335749'],
 ['greek_mediterranean','classical','plaster','flat',0,.18,2.8,'S','fcf5df','d1c6a9','1e639c','184e93'],
 ['andalusian','classical','plaster','hip',22,.31,2.8,'P','fbedd4','bd5d3f','bb8043','563629'],
 ['dutch','classical','brick','gambrel',50,.19,2.1,'C','ad533e','4a4145','faf1d7','325955'],
 ['scandinavian','modern','wood','gable',42,.36,2.7,'C','a53631','474547','f6f0de','384356'],
 ['alpine','medieval','wood','gable',33,.86,3.0,'PCB','b77b45','62443a','63361e','486044'],
 ['swiss','medieval','wood','gable',35,.80,2.2,'PCS','a66941','723c2e','f7ddae','523e35'],
 ['eastern_european','medieval','wood','gable',46,.48,2.4,'SC','609499','4f546e','ffe7b9','9c433a'],
 ['minka','japanese','wood','hip',44,.72,3.3,'B','a16f4b','625341','503727','654431'],
 ['machiya','japanese','wood','gable',25,.66,1.9,'B','926040','42445a','492b1f','533629'],
 ['hanok','japanese','plaster','hip',28,.83,2.6,'B','f3dfbe','393b48','7e4835','684226'],
 ['chinese_courtyard','japanese','brick','hip',32,.68,2.7,'PB','928888','44485b','963727','af3928'],
 ['balinese','japanese','stone','hip',49,.71,3.3,'PB','b08564','584137','693528','723721'],
 ['himalayan','medieval','stone','flat',0,.34,2.5,'B','ead6bc','865037','77372d','674128'],
 ['moroccan','classical','plaster','parapet',0,.25,2.8,'S','e2a574','bc714d','2c676d','274880'],
 ['kasbah','medieval','plaster','parapet',0,.15,3.6,'','bc704c','9c533c','713b29','49302a'],
 ['mexican_colonial','colonial','plaster','hip',27,.37,2.7,'PS','efa748','ac4936','f8ead1','376c78'],
 ['caribbean_colonial','colonial','wood','hip',29,.62,2.4,'PS','71cdb9','3c7883','f7f2e4','e37d49'],
 ['new_england_coastal','colonial','wood','gambrel',37,.31,2.5,'CSW','97afbc','505967','f3ede1','994338'],
 ['pnw_coastal','modern','wood','gable',26,.82,3.2,'PB','ad7956','4e6a68','ebe3d1','32585e'],
 ['english_cottage','medieval','stone','saltbox',46,.25,3.2,'C','e8ceb0','956741','795740','44644b'],
 ['french_provincial','classical','stone','hip',43,.36,2.5,'CS','d7c1a4','706674','e7dac1','728387'],
 ['bavarian','medieval','plaster','gable',39,.68,2.4,'PCBS','f1dfbd','99422f','76442c','486843'],
 ['kura','japanese','plaster','gable',31,.33,3.7,'B','f6f1df','393f49','393731','64412f'],
 ['medieval_european','medieval','plaster','gable',51,.32,2.65,'BC','e7ce9d','833c35','483027','73503a']
];
export const profileIds=profiles.map(row=>row[0]);
export function profile(id){
 const row=profiles.find(r=>r[0]===id);
 if(!row)throw Error('Unknown regional profile '+id);
 const [,style,material,roof,pitch,eave,bay,flags,wall,cap,trim,door]=row;
 const h=s=>'#'+s;
 return {id,style,material,roof,pitch,eave,bay,posts:flags.includes('B'),
  shuttersEnabled:flags.includes('S'),porch:flags.includes('P')?'front':'none',
  chimney:flags.includes('C'),widowsWalk:flags.includes('W'),
  pattern:material==='wood'?'horizontal':'plain',sidings:[h(wall),h(wall.replace(/../g,x=>Math.round(parseInt(x,16)*.91).toString(16).padStart(2,"0")))],
  brick:h(wall),roofs:[h(cap)],trim:h(trim),foundation:'#847568',
  shutters:[h(door)],doors:[h(door)]};
}
