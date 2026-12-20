import {CLIPS} from '../../src/creatures/manifest.js';
export const manifest=()=>({
 version:1,id:'testDragon',name:'Test fixture',capabilities:{ground:true,flight:true,swim:true,mount:true},
 config:{walkSpeed:2,runSpeed:8,flightSpeed:30,swimSpeed:5,acceleration:10,turnSpeed:1.8,radius:.4,maxRiderMass:150,stallSpeed:5,takeoffSpeed:8,hover:false},
 sockets:Object.fromEntries(['seat','gripL','gripR','footL','footR','entryL','entryR','exitL','exitR','catchL','catchR','mouth','clawR','tailTip'].map(k=>[k,{node:k,offset:[0,0,0],rotation:[0,0,0,1]}])),
 clips:Object.fromEntries([...new Set(Object.values(CLIPS).flat())].map(k=>[k,{name:k,loop:true}])),license:{author:'Test fixture',license:'CC0-1.0',source:'Generated test data'}
});
