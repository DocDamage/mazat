import {RIDER_CLIPS} from '../rider/clips.js';
// All distances in meters, clocks in seconds, normalized local active windows.
// These are gameplay tuning defaults, not externally sourced weapon specifications.
export const WEAPONS=Object.freeze({
 sword:{hand:'rightHand',axis:[0,1,0],length:.86,base:.1,radius:.09},
 leftSword:{hand:'leftHand',axis:[0,1,0],length:.86,base:.1,radius:.09},
 lance:{hand:'rightHand',axis:[-1,0,0],length:1.9,base:.15,radius:.085},
 hammer:{hand:'rightHand',axis:[0,1,0],length:.75,base:.55,radius:.17},
 shield:{hand:'rightHand',axis:[-1,0,0],length:.25,base:0,radius:.26},
 bow:{hand:'leftHand',axis:[0,0,1],length:.35,base:.05,radius:.06},
 spear:{hand:'rightHand',axis:[-1,0,0],length:1.45,base:.2,radius:.09},
 harpoon:{hand:'leftHand',axis:[0,0,1],length:.48,base:.08,radius:.075}
});
const track=(name,actor,clip,at,duration,extra={})=>({name,actor,clip,at,duration,...extra});
function rider(clip,weapon,damage,active,extra={}){
 const c=RIDER_CLIPS[clip];return track('rider','rider',clip,0,c.duration,{weapon,damage,active,...extra});
}
const creature=(clip,socket,duration,damage,radius,active)=>track('creature','creature',clip,0,duration,{socket,damage,radius,active});
const move=(modes,cost,tracks,extra={})=>({modes,cost,tracks,duration:Math.max(...tracks.map(t=>t.at+t.duration)),...extra});
const G=['ground'],A=['flight'],W=['swim'],GA=['ground','flight'],ALL=['ground','flight','swim'];
const C={
 bite:creature('bite','mouth',.83,20,.30,[.30,.53]),
 claw:creature('claw','clawR',.97,25,.30,[.31,.56]),
 tailSwipe:creature('tailSwipe','tailTip',1.25,30,.42,[.32,.60]),
 diveStrike:creature('diveStrike','clawR',1.04,40,.35,[.30,.61]),
 swimBite:creature('swimBite','mouth',.79,20,.30,[.25,.57]),
 kick:creature('kick','hindFootR',.95,20,.25,[.34,.59]),
 stomp:creature('stomp','clawR',.98,26,.30,[.34,.59]),
 pounce:creature('pounce','clawR',1.1,34,.30,[.35,.61])
};
const R={
 swordSlash:rider('weaponSwordSlash','sword',24,[.34,.60]),
 swordBackslash:rider('weaponSwordBackslash','sword',26,[.34,.60]),
 swordCleave:rider('weaponSwordCleave','sword',32,[.39,.64]),
 leftSlash:rider('weaponLeftSlash','leftSword',24,[.34,.60]),
 lanceThrust:rider('weaponLanceThrust','lance',32,[.29,.58]),
 hammerSmash:rider('weaponHammerSmash','hammer',36,[.4,.66]),
 shieldBash:rider('weaponShieldBash','shield',12,[.34,.60],{stagger:.45}),
 bowShot:rider('weaponBowShot','bow',25,null,{release:.52,projectile:'arrow'}),
 airSlash:rider('weaponAirSlash','sword',28,[.34,.60]),
 airBackslash:rider('weaponAirBackslash','sword',30,[.34,.60]),
 airLeftSlash:rider('weaponAirLeftSlash','leftSword',28,[.34,.60]),
 airLance:rider('weaponAirLance','lance',36,[.29,.58]),
 airBow:rider('weaponAirBow','bow',25,null,{release:.52,projectile:'arrow'}),
 waterSlash:rider('weaponWaterSlash','sword',18,[.34,.60]),
 waterLeftSlash:rider('weaponWaterLeftSlash','leftSword',18,[.34,.60]),
 waterThrust:rider('weaponWaterThrust','spear',29,[.29,.58]),
 waterHarpoon:rider('weaponWaterHarpoon','harpoon',27,null,{release:.52,projectile:'bolt'}),
 guard:rider('weaponGuard','shield',0,null,{guard:[.2,.78]}),
 waterGuard:rider('weaponWaterGuard','shield',0,null,{guard:[.2,.78]}),
 parry:rider('weaponParry','shield',0,null,{guard:[.29,.48],parry:true})
};
const cm=(name,modes,cost=.12)=>move(modes,cost,[C[name]]);
const rm=(name,modes,cost=.12,extra={})=>move(modes,cost,[R[name]],{mounted:true,...extra});
const at=(t,seconds)=>({...t,at:seconds});
const combo=(modes,cost,c,r,delay,extra={})=>move(modes,cost,[C[c],at(R[r],delay)],{mounted:true,combo:true,...extra});
export const ATTACKS=Object.freeze({
 bite:cm('bite',GA),claw:cm('claw',GA),tailSwipe:cm('tailSwipe',G,.16),
 diveStrike:cm('diveStrike',A,.19),swimBite:cm('swimBite',W),
 kick:cm('kick',G),stomp:cm('stomp',G,.15),pounce:cm('pounce',G,.20),
 swordSlash:rm('swordSlash',G,.09,{chains:['swordBackslash','swordCleave']}),
 swordBackslash:rm('swordBackslash',G,.10,{chains:['swordCleave']}),
 swordCleave:rm('swordCleave',G,.17),leftSlash:rm('leftSlash',G,.10),
 lanceThrust:rm('lanceThrust',G,.13),hammerSmash:rm('hammerSmash',G,.19),
 shieldBash:rm('shieldBash',GA,.09),bowShot:rm('bowShot',G,.10),
 airSlash:rm('airSlash',A,.12,{chains:['airBackslash']}),
 airBackslash:rm('airBackslash',A,.13),airLeftSlash:rm('airLeftSlash',A,.12),
 airLance:rm('airLance',A,.17),airBow:rm('airBow',A,.12),
 waterSlash:rm('waterSlash',W,.16),waterLeftSlash:rm('waterLeftSlash',W,.16),
 waterThrust:rm('waterThrust',W,.13),waterHarpoon:rm('waterHarpoon',W,.14),
 guard:rm('guard',GA,.04),waterGuard:rm('waterGuard',W,.05),parry:rm('parry',GA,.07),
 biteAndSlash:combo(G,.24,'bite','swordSlash',.06),
 clawAndCleave:combo(G,.31,'claw','swordCleave',.02),
 stompAndHammer:combo(G,.34,'stomp','hammerSmash',.02),
 diveAndLance:combo(A,.34,'diveStrike','airLance',.06),
 airClawAndSlash:combo(A,.29,'claw','airSlash',.02),
 airBiteAndBow:combo(A,.26,'bite','airBow',.02),
 swimBiteAndThrust:combo(W,.26,'swimBite','waterThrust',.04),
 swimBiteAndHarpoon:combo(W,.27,'swimBite','waterHarpoon',.02)
});
export const PROJECTILES={arrow:{speed:32,radius:.035,gravity:9.81,drag:.08,life:3,medium:'dry'},bolt:{speed:17,radius:.06,gravity:1.4,drag:1.5,life:2,medium:'wet'}};
