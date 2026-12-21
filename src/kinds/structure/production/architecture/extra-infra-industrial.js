export const industrial={
  hydraulic_press:'steel',industrial_lathe:'steel',roller_conveyor:'steel',belt_conveyor:'plastic',
  gantry_crane:'steel',jib_crane:'steel',storage_tank:'steel',horizontal_tank:'steel',
  factory_bay:'reinforced_concrete',factory_stack:'brick',warehouse_rack:'steel',
  cargo_pallet:'wood',shipping_container:'steel',loading_dock:'concrete',forklift:'steel',
};
const safety='#f2ac28', charcoal='#303943';
const end=[-1,1];
export function factory(type,{box:B,bar:A,tube:T,post:P,hinge:H,slide:S,mat:m}){
  switch(type){
    case 'hydraulic_press':{
      B('base',0,.1,0,2,.2,1.32,[],m,'panel');
      for(const i of end)B('column'+(i+1),.84*i,1.55,0,.25,2.7,1,'base',m,'vertical');
      B('lintel',0,3.08,0,2,.36,1.24,['column0','column2'],m,'panel',safety);
      B('die',0,.52,0,1.42,.64,1.12,'base','steel','rib');
      P('cylinder',0,0,2.25,.65,.52,'lintel');
      P('ram',0,0,1.91,.34,.32,'cylinder','aluminum');
      // Sliding guide rails remain in contact throughout the press stroke.
      for(const k of end) B('track'+(k+1),k*.6925,1.855,0,.045,2.09,.63,'column'+(k+1),'steel');
      B('platen',0,1.81,0,1.34,.20,1,'ram','steel','horizontal',safety);
      S('cycle',['ram','platen'],[0,-1,0],.84);
      B('operator_panel',.84,1.3,.59,.31,.4,.18,'column2','plastic','panel');
      break;
    }
    case 'industrial_lathe':{
      for(const k of end)B('stand'+(k+1),k*.92,.38,0,.62,.76,.91,[],m,'rib');
      B('base',0,.85,0,2.62,.18,1,['stand0','stand2'],m);
      B('headstock',-.99,1.3,0,.62,.72,.84,'base',m,'panel');
      T('chuck',[-.68,1.37,0],[-.49,1.37,0],.48,'headstock','steel');
      T('stock',[-.49,1.37,0],[.97,1.37,0],.15,'chuck','aluminum');
      B('tailstock',1.09,1.21,0,.24,.54,.34,'base',m);
      B('carriage',-.25,1.02,0,.46,.16,.92,'base','steel');
      B('toolpost',-.25,1.235,.23,.2,.27,.21,'carriage','steel','plain',safety);
      S('feed',['carriage','toolpost'],[1,0,0],.94);
      break;
    }
    case 'roller_conveyor':case 'belt_conveyor':{
      const rollers=type==='roller_conveyor';
      for(const k of end){
        const legs=end.map(j=>B('foot'+(k+1)+(j+1),1.65*j,.41,.61*k,.11,.82,.11,[],'steel'));
        B('beam'+(k+1),0,.91,.61*k,4,.18,.12,legs,'steel','plain',safety);
      }
      const pair=['beam0','beam2'];
      for(let i=0;i<(rollers?10:2);i++){
        const x=rollers?-.18*9+.36*i:(2*i-1)*1.82;
        T('roller'+i,[x,.92,-.55],[x,.92,.55],rollers?.29:.32,pair,'aluminum');
      }
      if(!rollers){
        B('belt',0,1.13,0,3.75,.10,1.08,['roller0','roller1'],m,'horizontal',charcoal);
        B('return',0,.71,0,3.75,.10,1.08,['roller0','roller1'],m,'plain',charcoal);
      }
      T('motor',[-1.82,.92,.67],[-1.82,.92,.98],.39,'beam2');
      const h=rollers?1.065:1.18;
      B('parcel',-1.34,h+.24,0,.76,.48,.63,rollers?'roller1':'belt','wood','panel');
      B('strap',-1.34,h+.504,0,.09,.048,.63,'parcel','plastic','plain',charcoal);
      S('transfer',['parcel','strap'],[1,0,0],2.68);
      break;
    }
    case 'gantry_crane':case 'jib_crane':{
      const bridge=type==='gantry_crane',pivot=bridge?0:-2.4;
      for(const i of bridge?end:[-1]){
        const foot=B('foot'+(i+1),2.4*i,.13,0,1,.26,1.8,[],'reinforced_concrete');
        B('upright'+(i+1),2.4*i,2.26,0,.36,4,.48,foot,m,'vertical',safety);
        A('brace'+(i+1),[2.4*i,3.4,0],[1.59*i,4.26,0],.16,.2,'upright'+(i+1));
      }
      B('housing',pivot,4.36,0,bridge?5.16:.54,.2,.54,bridge?['upright0','upright2']:['upright0'],'steel');
      B('boom',0,4.76,0,5.28,.60,.54,'housing',m,'panel',safety);
      const x=bridge?-1.4:1.45;
      B('trolley',x,bridge?4.09:4.29,0,.69,.34,.77,bridge?'housing':'boom','steel','rib',charcoal);
      P('line',x,0,2.32,bridge?1.60:1.80,.07,'trolley','steel');
      B('block',x,2.17,0,.35,.3,.25,'line',m,'plain',safety);
      A('hook',[x,2.02,0],[x+.16,1.81,0],.075,.09,'block');
      A('tip',[x+.16,1.81,0],[x+.28,1.98,0],.075,.09,'hook');
      const moving=['trolley','line','block','hook','tip'];
      if(bridge)S('traverse',moving,[1,0,0],2.8);
      else H('swing',['boom',...moving],[-2.4,4.46,0],[0,1,0],-Math.PI*.62);
      break;
    }
    case 'storage_tank':{
      P('base',0,0,0,.26,3.3,[],'concrete');
      let previous='base';
      for(let i=0;i<3;i++)previous=P('course'+i,0,0,.26+1.28*i,1.28,3,previous,m);
      P('lid',0,0,4.1,.15,3.1,previous,'aluminum');
      P('inspection',0,0,4.25,.24,.7,'lid');
      T('outlet',[0,.57,1.43],[0,.57,2.1],.23,'course0','copper');
      P('gauge',0,1.52,.86,2.93,.13,'course0','glass');
      break;
    }
    case 'horizontal_tank':{
      for(const k of end)B('saddle'+(k+1),1.34*k,.38,0,.37,.76,1.4,[],'concrete','panel');
      T('barrel',[-2,1.6,0],[2,1.6,0],1.68,['saddle0','saddle2'],m);
      for(const i of end)T('head'+(i+1),[2*i,1.6,0],[2.13*i,1.6,0],1.74,'barrel','aluminum');
      P('filler',-.66,0,2.4,.32,.49,'barrel');
      T('pipe',[2.13,1.6,0],[2.74,1.6,0],.21,'head2','copper');
      break;
    }
    case 'factory_bay':{
      B('base',0,.11,0,6,.22,4,[],m,'panel');
      for(const k of end){
        const posts=end.map(j=>B('post'+(k+1)+(j+1),2.8*j,2.42,k*1.79,.38,4.4,.38,'base',m));
        B('girder'+(k+1),0,4.8,k*1.79,6,.36,.4,posts,'steel');
        for(const j of end)A('rafter'+(k+1)+(j+1),[j*2.85,4.98,k*1.79],[0,5.95,k*1.79],.2,.23,'girder'+(k+1));
        B('skirt'+(k+1),k*2.9,1.37,0,.2,2.3,3.2,'base',m,'panel');
        B('window'+(k+1),k*2.9,3.57,0,.11,2.1,3.2,'skirt'+(k+1),'glass','glass');
      }
      for(const k of end)A('roof'+(k+1),[k*3.08,5.055,0],[0,6.10,0],.16,4,['rafter0'+(k+1),'rafter2'+(k+1)],'aluminum');
      break;
    }
    case 'factory_stack':{
      const a=P('foot',0,0,0,.45,2.1,[],'concrete');
      let prev=a;
      for(let i=0;i<6;i++)prev=P('stack'+i,0,0,.45+i*1.55,1.55,1.6-i*.12,prev,m,i%2?'#e5cdb3':'#a14537');
      P('crown',0,0,9.75,.28,1.24,prev,'steel',charcoal);
      break;
    }
    case 'warehouse_rack':{
      const corners=[];
      for(const x of end)for(const z of end)corners.push(B('post'+(x+1)+(z+1),x*1.41,1.91,z*.55,.12,3.82,.12,[],m,'vertical'));
      for(let i=0;i<3;i++){
        const y=.27+i*1.5, shelf=B('shelf'+i,0,y,0,2.70,.14,1.22,corners,m,'plain',safety);
        for(const j of end)B('box'+i+(j+1),j*.64,y+.45,0,1.14,.76,.93,shelf,'wood','panel');
      }
      for(let i=0;i<2;i++)A('tie'+i,[-1.4,.24+i*1.5,-.6],[1.4,1.74+i*1.5,-.6],.09,.07,['post00','post20']);
      break;
    }
    case 'cargo_pallet':{
      const runners=[-1,0,1].map(k=>B('runner'+(k+1),.52*k,.06,0,.12,.12,1,[],m));
      const planks=Array.from({length:5},(_,i)=>B('slat'+i,0,.15,(i-2)*.205,1.2,.06,.18,runners,m));
      for(const k of end)B('crate'+(k+1),.28*k,.58,0,.52,.8,.94,planks,'wood','vertical');
      break;
    }
    case 'shipping_container':{
      B('base',0,.1,0,2.44,.2,6.06,[],m);
      B('rear',0,1.345,-2.97,2.44,2.29,.12,'base',m,'rib');
      for(const k of end){
        const n=k+1;
        B('jamb'+n,k*1.16,1.345,0,.12,2.29,5.82,'base',m,'panel');
        B('door'+n,k*.55,1.34,2.97,1.08,2.24,.11,'jamb'+n,m,'rib');
        P('bolt'+n,k*.24,3.075,.31,2.06,.09,'door'+n,'aluminum');
        H('open'+n,['door'+n,'bolt'+n],[k*1.1,1.34,3.03],[0,1,0],k*Math.PI/2);
      }
      B('roof',0,2.54,0,2.44,.10,6.06,['rear','jamb0','jamb2'],m);
      break;
    }
    case 'loading_dock':{
      B('base',0,.56,0,4,1.12,2.4,[],m,'panel');
      B('lip',0,1.17,1.59,2,.1,.78,'base','steel','rib');
      H('leveler',['lip'],[0,1.17,1.2],[1,0,0],.32);
      for(const k of end) {
        B('bumper'+(k+1),k*1.44,.76,1.28,.36,.54,.16,'base','plastic','plain',charcoal);
        P('post'+(k+1),k*1.7,.8,1.12,.91,.18,'base','steel',safety);
      }
      break;
    }
    case 'forklift':{
      const wheels=[];
      for(const x of end)for(const z of end)wheels.push(T('wheel'+(x+1)+(z+1),[x*.53,.32,z*.74],[x*.79,.32,z*.74],.64,[],'plastic',charcoal));
      B('base',0,.59,0,1.06,.63,2.1,wheels,m,'plain',safety);
      B('rear',0,1.08,-.75,1.14,.35,.62,'base',m,'rib');
      B('seat',0,1.03,-.2,.61,.25,.58,'base','plastic','plain',charcoal);
      for(const k of end) {
        B('mast'+(k+1),k*.46,1.395,1.14,.14,2.69,.18,'base',m,'plain',charcoal);
        B('guard'+(k+1),k*.47,1.64,-.53,.11,1.47,.11,'base',m);
      }
      B('shade',0,2.43,.18,1.1,.11,1.74,['guard0','guard2','mast0','mast2'],m,'plain',safety);
      B('carriage',0,.43,1.31,1.12,.54,.16,['mast0','mast2'],m);
      for(const k of end)B('fork'+(k+1),k*.36,.21,2,.16,.10,1.22,'carriage',m);
      S('lift_forks',['carriage','fork0','fork2'],[0,1,0],1.79);
      break;
    }
  }
}
