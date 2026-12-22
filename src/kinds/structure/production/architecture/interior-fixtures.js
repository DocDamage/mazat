// Furniture and fixtures for reviewed rooms. Each is authored against a wall:
// t runs along the wall from the middle, n points into the room from the wall
// face and y rises from the floor. Pipes and wires use the first 0.12 m.
// Part: [id, t, n, bottom, width, depth, height, material, bears on, extra].
// `stands` are places to use the fixture from; one must stay reachable.
const chair=(id,t,n,back)=>[[id,t,n,0,.42,.42,.45,'wood','floor'],[id+'_back',t,n+back*.18,.45,.42,.05,.42,'wood',id]];
const screen=(id,t,n,y,w,h,on)=>[[id+'_stand',t,n,y,.16,.12,.08,'steel',on],[id,t,n,y+.08,w,.06,h,'plastic',id+'_stand',{role:'load',tint:'#20262c'}]];
export const FIXTURES={
 bed:{size:[1.4,2.17],stands:[[-1.02,1.3],[1.02,1.3]],apart:true,parts:[
  ['frame',0,1.15,0,1.4,2,.3,'wood','floor'],['mattress',0,1.17,.3,1.34,1.9,.2,'plaster','frame'],
  ['pillow',0,.45,.5,.84,.36,.12,'plaster','mattress'],['quilt',0,1.45,.5,1.36,1.3,.08,'plastic','mattress'],
  ['headboard',0,.18,.3,1.4,.06,.5,'wood','frame']]},
 wardrobe:{size:[1.1,.72],stands:[[0,1.12]],parts:[
  ['body',0,.4,0,1.1,.54,1.9,'wood','floor'],['door0',-.27,.69,.06,.52,.03,1.78,'wood','body',{pattern:'vertical'}],['door1',.27,.69,.06,.52,.03,1.78,'wood','body',{pattern:'vertical'}]]},
 desk:{size:[1.2,1.32],stands:[[.68,1.12],[-.68,1.12]],seats:[['chair',0]],apart:true,power:[.45,.7],parts:[
  ['pedestal',0,.42,0,1,.5,.68,'wood','floor'],['top',0,.44,.68,1.2,.62,.05,'wood','pedestal'],
  ...screen('screen',.2,.3,.73,.55,.32,'top'),...chair('chair',0,1.1,1)]},
 shelf:{size:[1,.45],stands:[[0,.85]],parts:[
  ['back',0,.16,0,1,.05,1.8,'wood','floor'],['board0',0,.32,.4,1,.26,.04,'wood','back'],['books0',-.2,.32,.44,.5,.2,.28,'plastic','board0'],
  ['board1',0,.32,.95,1,.26,.04,'wood','back'],['books1',.2,.32,.99,.5,.2,.28,'plaster','board1'],['board2',0,.32,1.5,1,.26,.04,'wood','back']]},
 sofa:{size:[1.7,1],stands:[[0,1.4],[-.5,1.4],[.5,1.4]],seats:[['seat',0],['seat',1],['seat',2]],apart:true,parts:[
  ['frame',0,.56,0,1.7,.86,.3,'wood','floor'],['seat',0,.66,.3,1.42,.64,.14,'plastic','frame'],
  ['back',0,.22,.3,1.7,.16,.5,'plastic','frame'],['arm0',-.79,.64,.3,.12,.66,.3,'wood','frame'],['arm1',.79,.64,.3,.12,.66,.3,'wood','frame']]},
 media:{size:[1.3,.55],stands:[[0,1]],power:[.5,.4],parts:[
  ['console',0,.34,0,1.3,.4,.42,'wood','floor'],...screen('screen',0,.34,.42,1,.55,'console')]},
 sink:{size:[1.2,.76],stands:[[0,1.12]],water:[0,1],parts:[
  ['cabinet',0,.42,0,1.2,.56,.82,'wood','floor',{pattern:'vertical'}],['top',0,.44,.82,1.2,.62,.05,'ceramic','cabinet'],
  ['basin',0,.48,.87,.56,.38,.05,'steel','top',{role:'drain'}],['tap',0,.17,.87,.06,.06,.26,'steel','top',{role:'tap'}]]},
 stove:{size:[.6,.76],stands:[[0,1.12]],power:[0,.6],parts:[
  ['oven',0,.43,0,.6,.58,.85,'steel','floor',{role:'load'}],['hob',0,.43,.85,.58,.52,.03,'plastic','oven',{tint:'#20262c'}],
  ['ring0',0,.29,.88,.18,.18,.02,'steel','hob',{shape:'round'}],['ring1',0,.56,.88,.18,.18,.02,'steel','hob',{shape:'round'}]]},
 fridge:{size:[.65,.78],stands:[[0,1.15]],power:[0,1],parts:[
  ['body',0,.42,0,.65,.56,1.75,'steel','floor',{role:'load',tint:'#dfe3e4'}],['door',0,.72,.05,.62,.04,1.68,'steel','body',{tint:'#eef1f1'}]]},
 table:{size:[1.2,2.2],free:true,stands:[[.7,.25],[-.7,.25],[.7,1.95],[-.7,1.95]],seats:[['chair0',0],['chair0',1],['chair1',2],['chair1',3]],parts:[
  ['leg',0,1.1,0,.5,.4,.68,'wood','floor'],['top',0,1.1,.68,1.2,.8,.05,'wood','leg'],...chair('chair0',0,.25,-1),...chair('chair1',0,1.95,1)]},
 dining_table:{size:[1.6,2.2],free:true,stands:[[1,.25],[-1,.25],[1,1.95],[-1,1.95]],seats:[['chair0',1],['chair1',0],['chair2',3],['chair3',2]],every:true,parts:[
  ['leg',0,1.1,0,.8,.4,.68,'wood','floor'],['top',0,1.1,.68,1.6,.8,.05,'wood','leg'],
  ...chair('chair0',-.4,.25,-1),...chair('chair1',.4,.25,-1),...chair('chair2',-.4,1.95,1),...chair('chair3',.4,1.95,1)]},
 toilet:{size:[.42,.78],stands:[[0,1.12]],seats:[['seat',0]],water:[0,.6],parts:[
  ['base',0,.46,0,.34,.5,.36,'ceramic','floor',{role:'drain'}],['seat',0,.5,.36,.38,.44,.05,'plastic','base'],['cistern',0,.23,.36,.42,.18,.4,'ceramic','base',{role:'pipe'}]]},
 basin:{size:[.55,.58],stands:[[0,.95]],water:[0,.95],parts:[
  ['pedestal',0,.34,0,.2,.2,.72,'ceramic','floor'],['bowl',0,.35,.72,.55,.42,.12,'ceramic','pedestal',{role:'drain'}],['tap',0,.18,.84,.05,.05,.18,'steel','bowl',{role:'tap'}]]},
 shower:{size:[.9,1.03],stands:[[0,.6]],water:[0,1.05],parts:[
  ['tray',0,.58,0,.9,.9,.04,'ceramic','floor',{role:'drain'}],['mixer',0,.18,1,.16,.08,.1,'steel','wall',{role:'tap'}],['head',0,.26,1.95,.2,.24,.05,'steel','wall']]},
 washer:{size:[.62,.76],stands:[[0,1.15]],power:[.2,.7],water:[-.2,.7],parts:[
  ['body',0,.42,0,.62,.56,.84,'steel','floor',{role:'load',tint:'#e8ebec'}],['door',0,.72,.25,.4,.03,.4,'glass','body']]},
 lamp:{size:[.24,.2],wall:true,stands:[],power:[0,2.4],parts:[['lamp',0,.12,2.2,.24,.16,.2,'glass','wall',{role:'lamp',tint:'#ffe2a6'}]]},
 bay:{size:[1,.4],stands:[[0,.82]],parts:[]}
};
// The first list must fit. The second is added where there is space.
export const USES={
 living:[['sofa','media'],['shelf','table']],
 kitchen:[['sink','stove','fridge'],['table']],
 open_plan:[['sink','stove','fridge','sofa'],['media','table','shelf']],
 dining:[['dining_table'],['shelf']],
 bedroom:[['bed','wardrobe'],['desk']],
 bathroom:[['toilet','basin','shower'],[]],
 study:[['desk','shelf'],['sofa']],
 laundry:[['washer','sink'],['shelf']],
 storage:[['shelf'],['wardrobe']],
 hall:[[],[]]
};
