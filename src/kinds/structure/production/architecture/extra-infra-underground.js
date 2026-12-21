// Basement and maintenance sections have a common 2.8 m stack pitch.
// A shaft or trench is an actual void between modules, never a painted opening.
export const underground={
  parking_deck:'reinforced_concrete',parking_ramp:'asphalt',parking_gate:'steel',ticket_dispenser:'steel',
  basement_room:'concrete',basement_stairs:'concrete',sewer_channel:'stone',sewer_junction:'brick',
  sewer_tunnel:'concrete',maintenance_tunnel:'concrete',utility_room:'concrete',pump_room:'concrete',
  manhole_cover:'steel',access_hatch:'steel',service_ladder:'steel',storm_grate:'steel',
};
const ends=[-1,1],gold='#ffbb38',white='#e6dfce';
export function belowGrade(type,{box:B,bar:A,tube:T,post:P,slide:S,hinge:H,mat:m}){
  const enclosure=(w,d)=>{
    B('base',0,.10,0,w,.20,d,[],m,'panel');
    const walls=ends.map(k=>B('wall'+(k+1),k*(w-.20)/2,1.4,0,.20,2.4,d,'base',m,'panel'));
    B('roof',0,2.7,0,w,.2,d,walls,m);
  };
  function ladder(sup,z=0,x=0,dy=0){
    const rails=ends.map(k=>P('rail'+(k+1),x+.29*k,z,dy,2.8,.07,sup,'steel',gold));
    for(let j=0;j<9;j++)T('rung'+j,[x-.26,.22+j*.3+dy,z],[x+.26,.22+j*.3+dy,z],.058,rails,'steel');
  }
  switch(type){
    case 'parking_deck':{
      B('base',0,.10,0,7,.2,6,[],m,'panel');
      const supports=[];
      for(const i of ends)for(const k of ends) {
        const a=B('column'+(i+1)+(k+1),i*3.22,1.4,k*2.64,.4,2.4,.4,'base',m);
        supports.push(a);
        B('marker'+(i+1)+(k+1),i*3.22,1.32,k*2.414,.4,.34,.052,a,'plastic','plain',gold);
      }
      B('ceiling',0,2.7,0,7,.2,6,supports,m);
      for(let i=0;i<3;i++)B('stripe'+i,(i-1)*2.77,.22,0,.09,.04,5,'base','plastic','plain',white);
      for(const i of ends)B('stop'+(i+1),i*1.385,.30,-2.2,1.7,.20,.20,'base','concrete','plain',gold);
      break;
    }
    case 'parking_ramp':{
      // Segmented 20% grade for independently collapsing spans.
      for(let j=0;j<4;j++){
        const z=(j-2)*3.5,y=.2+j*.7;
        const a=A('span'+j,[0,y,z],[0,y+.7,z+3.5],3.9,.31,j?'span'+(j-1):[],m);
        for(const k of ends)A('wall'+j+(k+1),[k*1.84,y+.47,z],[k*1.84,y+1.17,z+3.5],.22,.61,a,'concrete');
      }
      break;
    }
    case 'parking_gate':{
      B('base',-1.55,.56,0,.47,1.12,.5,[],m,'rib',gold);
      T('housing',[-1.55,.96,.25],[-1.55,.96,.42],.34,'base');
      B('boom',0,.96,.47,3.3,.16,.10,'housing','aluminum','plain',white);
      const pieces=['boom'];
      for(let j=0;j<5;j++)pieces.push(B('mark'+j,-1.14+j*.6,.96,.54,.21,.16,.04,'boom','plastic','plain','#d84c39'));
      H('raise',pieces,[-1.55,.96,.47],[0,0,1],Math.PI*.48);
      break;
    }
    case 'ticket_dispenser':{
      P('base',0,0,0,.85,.23,[],m);
      B('terminal',0,1.21,0,.55,.72,.39,'base',m,'panel',gold);
      B('screen',0,1.38,.22,.39,.22,.05,'terminal','glass','glass','#4da5ce');
      B('slot',0,1.11,.23,.31,.07,.07,'terminal','plastic');
      B('ticket',0,1.11,.30,.16,.04,.07,'slot','plastic','plain',white);
      S('print',['ticket'],[0,0,1],.06);
      break;
    }
    case 'basement_room':case 'utility_room':case 'pump_room':{
      enclosure(6,5);
      B('rear',0,1.4,-2.4,5.6,2.4,.2,'base',m,'panel');
      for(const k of ends)B('jamb'+(k<0?'L':'R'),1.75*k,1.4,2.4,2.10,2.4,.2,'base',m,'panel');
      B('jambT',0,2.47,2.4,1.4,.26,.2,['jambL','jambR'],m);
      B('door',0,1.28,2.4,1.36,2.10,.11,'jambL','steel','rib');
      B('handle',.53,1.24,2.50,.1,.18,.09,'door','copper');
      H('entrance',['door','handle'],[-.68,1.28,2.46],[0,1,0],-Math.PI/2);
      B('light',0,2.53,0,1.55,.14,.32,'roof','glass','glass',white);
      if(type==='basement_room'){
        for(const k of ends){
          const tag='crate'+(k+1);
          B(tag,1.82*k,.61,-1.36,1.27,.82,1.3,'base','wood','vertical');
          B(tag+'lid',1.82*k,1.48,-1.36,.99,.92,.97,tag,'wood','panel');
        }
      }else if(type==='utility_room'){
        for(let i=0;i<3;i++){
          const x=(i-1)*1.34;
          B('cabinet'+i,x,1.13,-1.94,1.19,1.86,.72,'base','steel','rib');
          B('meter'+i,x,1.68,-1.54,.55,.29,.08,'cabinet'+i,'glass','glass');
          T('conduit'+i,[x,2.06,-1.9],[x,2.6,-1.9],.14,'cabinet'+i,'copper');
        }
      }else{
        T('main',[-2.8,1.97,-1.52],[2.8,1.97,-1.52],.31,['wall0','wall2']);
        for(const k of ends){
          const i=k+1,x=k*1.55;
          B('pad'+i,x,.34,-.9,1.3,.28,2.12,'base',m);
          T('motor'+i,[x,.84,-1.2],[x,.84,.08],.72,'pad'+i,'steel','#48799b');
          P('pump'+i,x,-1.52,.48,.74,.63,'pad'+i);
          P('riser'+i,x,-1.52,1.22,.61,.24,'pump'+i,'copper');
          T('valve'+i,[x,1.55,-1.41],[x,1.55,-1.09],.11,'riser'+i);
          B('lever'+i,x,1.55,-1.05,.53,.09,.08,'valve'+i,'steel','plain',gold);
          H('valve_turn'+i,['lever'+i],[x,1.55,-1.05],[0,0,1],Math.PI/2);
        }
      }
      break;
    }
    case 'basement_stairs':{
      for(let i=0;i<14;i++){
        B('step'+i,0,.1+i*.2,(i-6.5)*.28,1.64,.20,.28,['stringer0','stringer2'],m);
      }
      for(const k of ends){
        A('stringer'+(k+1),[k*.88,.10,-1.82],[k*.88,2.7,1.82],.12,.22,[],'steel');
        const posts=[0,6,13].map(j=>P('post'+(k+1)+'_'+j,k*.88,(j-6.5)*.28,.1+.2*j,1.03,.074,'stringer'+(k+1)));
        T('rail'+(k+1),[k*.88,1.13,-1.82],[k*.88,3.73,1.82],.09,posts);
      }
      break;
    }
    case 'sewer_channel':case 'sewer_tunnel':case 'sewer_junction':{
      B('invert',0,.1,0,4,.2,4,[],m,'panel');
      for(const k of ends){
        const bank=B('bank'+(k+1),k*1.43,.45,0,1.14,.5,4,'invert',m,'stone');
        if(type==='sewer_junction'){
          for(const j of ends)B('wall'+(k+1)+(j+1),k*1.9,1.77,j*1.54,.2,2.14,.92,bank,m,'panel');
          B('bridge'+(k+1),k*1.9,2.69,0,.2,.30,2.16,['wall'+(k+1)+'0','wall'+(k+1)+'2'],m);
        }else B('wall'+(k+1),k*1.9,1.35,0,.2,1.3,4,bank,m,'panel');
      }
      if(type==='sewer_tunnel'){
        const arc=i=>[1.9*Math.cos(i*Math.PI/10),2+1.9*Math.sin(i*Math.PI/10),0];
        for(let i=0;i<10;i++)A('ring'+i,arc(i),arc(i+1),.22,4,
          i===0?'wall2':i===9?'wall0':i<5?'ring'+(i-1):'ring'+(i+1),m);
      }
      if(type==='sewer_junction')B('roof',0,2.94,0,4,.2,4,['bridge0','bridge2'],m,'panel');
      break;
    }
    case 'maintenance_tunnel':{
      enclosure(4.4,5);
      for(const k of ends){
        const clips=ends.map(j=>B('bracket'+(k+1)+(j+1),1.72*k,1.56,j*1.84,.56,.1,.16,'wall'+(k+1),'steel'));
        T('supply'+(k+1),[1.72*k,1.81,-2.5],[1.72*k,1.81,2.5],.4,clips,'copper');
        T('return'+(k+1),[1.72*k,2.11,-2.5],[1.72*k,2.11,2.5],.18,'supply'+(k+1));
      }
      break;
    }
    case 'service_ladder':ladder([]);break;
    case 'storm_grate':case 'access_hatch':case 'manhole_cover':{
      const round=type==='manhole_cover';
      if(round){
        // A polygonal rim with free space through the middle.
        const at=i=>[.55*Math.cos(i*Math.PI/6),.075,.55*Math.sin(i*Math.PI/6)];
        for(let i=0;i<12;i++)A('rim'+i,at(i),at(i+1),.14,.15,[],m);
        P('lid',0,0,.15,.09,1.02,['rim2','rim3','rim8','rim9'],m);
      }else{
        for(const k of ends){
          B('frame'+(k+1),.63*k,.075,0,.14,.15,1.40,[],m);
          B('end'+(k+1),0,.075,.63*k,1.12,.15,.14,[],m);
        }
        if(type==='storm_grate'){
          for(let j=0;j<8;j++)B('bar'+j,(j-3.5)*.14,.185,0,.071,.07,1.28,['end0','end2'],m);
          break;
        }
        B('lid',0,.195,0,1.22,.09,1.22,['frame0','frame2','end0','end2'],m,'rib');
      }
      B('pull',0,.28,.32,.26,.08,.09,'lid','steel', 'plain',gold);
      H('access',['lid','pull'],[0,.24,round?-.51:-.61],[-1,0,0],Math.PI*.56);
      break;
    }
  }
}
