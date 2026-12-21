export const streets={
  sidewalk:'concrete',sidewalk_corner:'concrete',curb:'stone',curb_cut:'concrete',
  crosswalk:'asphalt',streetlight:'steel',streetlight_double:'steel',
  fire_hydrant:'steel',traffic_signal:'steel',pedestrian_signal:'steel',
  jersey_barrier:'concrete',road_barricade:'plastic',retractable_bollard:'steel',
  park_bench:'wood',bus_shelter:'aluminum',waste_bin:'steel',mailbox:'steel',
  bicycle_rack:'steel',parking_meter:'aluminum',newsstand:'steel',tree_guard:'steel',
};
const ends=[-1,1],white='#f5e8c8',gold='#ffc245',red='#c74031',black='#293444',blue='#2e688c';
export function streetscape(type,{box:B,bar:A,tube:T,post:P,hinge:H,slide:S,mat:m}){
  const seat=(z,y=0,sup=[])=>{
    const legs=ends.map(k=>B('leg'+(k+1),k*.71,y+.20,z,.12,.40,.55,sup,'steel','plain',black));
    for(let i=0;i<4;i++)B('seat'+i,0,y+.445,z+(i-1.5)*.143,1.94,.09,.13,legs,'wood');
    const posts=ends.map(k=>A('post'+(k+1),[k*.71,y+.32,z-.21],[k*.71,y+.94,z-.39],.088,.088,'leg'+(k+1),'steel'));
    for(let i=0;i<3;i++)B('back'+i,0,y+.59+i*.145,z-.23-i*.041,1.94,.12,.07,posts,'wood');
  };
  switch(type){
    case 'sidewalk':case 'sidewalk_corner':{
      const corner=type==='sidewalk_corner';
      for(let i=0;i<4;i++)B('paver'+i,(i%2-.5)*1.49,.08,(Math.floor(i/2)-.5)*.90-.09,
        1.48,.16,.89,[],m,'panel');
      for(let k=0;k<3;k++)B('edge'+k,k-1,.08,.9,.99,.16,.18,[],'stone');
      if(corner) {
        for(const k of ends)B('wrap'+(k+1),1.59,.08,.45*k-.09,.18,.16,.89,[],'stone');
        B('return',1.59,.08,.9,.18,.16,.18,[],'stone');
        for(let j=0;j<5;j++)B('tactile'+j,1.14,.18,.59-j*.11,.42,.04,.065,'paver3','plastic','plain',gold);
      }
      break;
    }
    case 'curb':{
      for(let i=0;i<3;i++){
        B('unit'+i,i-1,.087,0,.99,.174,.24,[],m);
        B('facing'+i,i-1,.194,0,.99,.04,.24,'unit'+i,'concrete','plain',i%2?black:gold);
      }
      break;
    }
    case 'curb_cut':{
      for(const k of ends)B('kerb'+(k+1),k*1.18,.08,0,.76,.16,1.4,[],m,'panel');
      A('slope',[0,.123,-.7],[0,.038,.7],1.6,.074,[],m);
      for(let i=0;i<7;i++)B('stud'+i,.2*(i-3),.125,.25,.12,.045,.25,'slope','plastic','plain',gold);
      break;
    }
    case 'crosswalk':{
      B('base',0,.075,0,7,.15,3.2,[],m,'plain',black);
      for(let i=0;i<9;i++)B('mark'+i,(i-4)*.76,.169,0,.41,.038,2.8,'base','plastic','plain',white);
      break;
    }
    case 'streetlight':case 'streetlight_double':{
      P('base',0,0,0,.7,.42,[],'steel',black);
      P('mast',0,0,.70,5.16,.16,'base',m);
      for(const k of type==='streetlight'? [1]:ends){
        const tag=k+1;
        T('arm'+tag,[0,5.74,0],[1.42*k,6.28,0],.11,'mast',m);
        B('hood'+tag,1.71*k,6.28,0,.67,.15,.31,'arm'+tag,m);
        B('lamp'+tag,1.71*k,6.16,0,.57,.09,.26,'hood'+tag,'glass','glass',white);
      }
      break;
    }
    case 'fire_hydrant':{
      P('base',0,0,0,.14,.42,[],m,red);
      P('barrel',0,0,.14,.67,.29,'base',m,red);
      P('bonnet',0,0,.81,.14,.34,'barrel',m,gold);
      P('nut',0,0,.95,.091,.13,'bonnet',m);
      for(const k of ends){
        T('nozzle'+(k+1),[k*.12,.58,0],[k*.27,.58,0],.15,'barrel',m,red);
        T('cap'+(k+1),[k*.27,.58,0],[k*.35,.58,0],.19,'nozzle'+(k+1),m,gold);
      }
      T('front',[0,.39,.11],[0,.39,.33],.2,'barrel',m,gold);
      break;
    }
    case 'pedestrian_signal':case 'traffic_signal':{
      const pedestrian=type==='pedestrian_signal',x=pedestrian?0:2.8,y=pedestrian?2.19:4.74;
      P('base',0,0,0,.38,.43,[],m,black);
      P('mast',0,0,.38,pedestrian?2.35:5.56,.17,'base',m);
      if(!pedestrian){
        T('arm',[0,5.78,0],[2.8,5.78,0],.14,'mast',m);
        T('hanger',[x,5.43,0],[x,5.79,0],.085,'arm',m);
      }
      const z=pedestrian?.21:0;
      B('housing',x,y,z,.51,pedestrian?.93:1.39,.25,pedestrian?'mast':'hanger',m,'plain',black);
      const colors=pedestrian?['#27bf85','#ee4538']:['#27bf85','#f8b928','#ee4538'];
      colors.forEach((color,i)=>{
        const h=y+(i-(colors.length-1)/2)*.44;
        T('lens'+i,[x,h,z+.125],[x,h,z+.204],.31,'housing','plastic',color);
        B('visor'+i,x,h+.188,z+.268,.44,.05,.286,'housing','steel','plain',black);
      });
      if(pedestrian)B('button',0,1.12,.139,.19,.27,.11,'mast','plastic','plain',gold);
      break;
    }
    case 'jersey_barrier':{
      B('toe',0,.1,0,2.7,.2,.66,[],m);
      B('stem',0,.51,0,2.7,.62,.26,'toe',m,'panel');
      for(const k of ends)A('splay'+(k+1),[0,.207,k*.27],[0,.53,k*.132],2.7,.092,'toe',m);
      B('top',0,.86,0,2.7,.08,.26,'stem','plastic','plain',gold);
      break;
    }
    case 'road_barricade':{
      const legs=[];
      for(const x of ends)for(const z of ends)legs.push(A('leg'+(x+1)+(z+1),[x*.74,.025,z*.40],[x*.74,1.05,0],.08,.075,[],'steel'));
      B('board',0,.87,.132,1.98,.28,.09,legs,m,'plain',white);
      for(let i=0;i<6;i++)A('stripe'+i,[i*.32-.85,.75,.201],[i*.32-.71,.99,.201],.098,.048,'board',m,red);
      for(const k of ends)P('light'+(k+1),.74*k,.132,1.01,.18,.14,'board','glass',gold);
      break;
    }
    case 'retractable_bollard':{
      // Set the lip of the service pit at pavement level, 1.04 m above origin.
      P('base',0,0,0,.10,.56,[],'concrete');
      for(const i of ends){
        B('guide'+(i+1),.185*i,.57,0,.11,.94,.48,'base',m);
        B('face'+(i+1),0,.57,.185*i,.26,.94,.11,'base',m);
      }
      P('post',0,0,.92,.77,.24,['guide0','guide2'],m,black);
      P('band',0,0,1.69,.1,.24,'post','plastic',gold);
      P('cap',0,0,1.79,.08,.24,'band',m,black);
      S('retract',['post','band','cap'],[0,-1,0],.82);
      break;
    }
    case 'park_bench':seat(0);break;
    case 'bus_shelter':{
      B('base',0,.075,0,3.8,.15,2,[],'concrete','panel');
      const posts=[];
      for(const k of ends){
        for(const j of ends)posts.push(B('pillar'+(k+1)+(j+1),1.70*k,1.39,j*.74,.11,2.48,.11,'base',m));
        B('windbreak'+(k+1),1.70*k,1.38,0,.062,2.46,1.37,'base','glass','glass');
      }
      B('backglass',0,1.38,-.74,3.29,2.46,.06,'base','glass','glass');
      B('shelter_roof',0,2.72,0,3.81,.18,2,posts,m,'rib');
      seat(-.16,.15,'base');
      B('timetable',1.31,1.47,-.653,.51,.84,.11,'backglass','plastic','horizontal',blue);
      break;
    }
    case 'waste_bin':{
      B('base',0,.055,0,.62,.11,.62,[],m);
      const sides=[];
      for(const k of ends){
        sides.push(B('wall'+(k+1),.27*k,.48,0,.08,.74,.62,'base',m,'rib'));
        sides.push(B('face'+(k+1),0,.48,.27*k,.46,.74,.08,'base',m,'vertical'));
      }
      B('lid',0,.89,0,.67,.08,.67,sides,m);
      H('open',['lid'],[0,.93,-.335],[-1,0,0],1.68);
      break;
    }
    case 'mailbox':{
      B('base',0,.09,0,.65,.18,.64,[],m,'plain',black);
      B('housing',0,.58,0,.6,.8,.6,'base',m,'plain',blue);
      B('hood',0,1.14,-.058,.6,.32,.484,'housing',m,'plain',blue);
      B('flap',0,1.12,.22,.55,.23,.06,'housing','steel');
      B('handle',0,1.17,.287,.28,.06,.074,'flap','steel');
      H('deposit',['flap','handle'],[0,1.005,.22],[1,0,0],.92);
      break;
    }
    case 'bicycle_rack':{
      for(let j=0;j<4;j++){
        const z=(j-1.5)*.58;
        const pair=ends.map(k=>P('upright'+j+(k+1),.41*k,z,0,.80,.087,[],m));
        T('rail'+j,[-.41,.8,z],[.41,.8,z],.087,pair,m);
      }
      break;
    }
    case 'parking_meter':{
      P('base',0,0,0,1.03,.13,[],'steel');
      B('housing',0,1.25,0,.31,.44,.24,'base',m);
      B('screen',0,1.34,.145,.22,.15,.05,'housing','glass','glass',blue);
      B('slot',0,1.17,.15,.17,.05,.06,'housing','plastic','plain',black);
      break;
    }
    case 'newsstand':{
      B('base',0,.085,0,2.72,.17,1.92,[],'concrete');
      for(const k of ends)B('wall'+(k+1),k*1.27,1.27,0,.16,2.2,1.90,'base',m,'vertical');
      B('back',0,1.27,-.87,2.38,2.2,.16,'base',m);
      B('lower',-.40,.61,.85,1.58,.88,.17,'base',m,'panel');
      B('counter',-.4,1.1,.85,1.58,.10,.58,'lower','wood');
      B('roof',0,2.47,.19,2.96,.2,2.54,['wall0','wall2','back'],m,'rib',blue);
      for(let j=0;j<4;j++)B('print'+j,-1+j*.38,1.205,.90,.30,.11,.38,'counter','plastic','horizontal',j%2?gold:white);
      break;
    }
    case 'tree_guard':{
      const corners=[];
      for(const x of ends)for(const z of ends)corners.push(P('post'+(x+1)+(z+1),.66*x,.66*z,0,.77,.092,[],m));
      for(const k of ends){
        T('side'+(k+1),[.66*k,.77,-.66],[.66*k,.77,.66],.09,['post'+(k+1)+'0','post'+(k+1)+'2'],m);
        T('end'+(k+1),[-.66,.77,.66*k],[.66,.77,.66*k],.09,['post0'+(k+1),'post2'+(k+1)],m);
      }
      break;
    }
  }
}
