// Particle channels: type, count, lifetime, initial velocity, vertical acceleration, size, RGB.
export const FX_MATERIALS={
 stone:[['dust',36,1.7,2.4,.3,.55,0xb7ad9c],['chips',24,.9,5,-9.8,.075,0x8b8273],['smoke',12,3.2,.65,.4,.8,0x9b978d]],
 concrete:[['dust',48,2.1,3,.2,.65,0xb9b6ab],['chips',24,1.1,5.2,-9.8,.065,0x97988f],['smoke',16,3.5,.7,.35,.9,0xa4a29b]],
 wood:[['dust',24,1.3,2.1,.1,.42,0xc9a170],['chips',32,1,5.1,-9.8,.1,0xa3723e]],
 glass:[['chips',40,.85,6.5,-9.8,.065,0xc5e6ed],['dust',12,.7,1.5,.1,.2,0xd4e4e5]],
 steel:[['sparks',40,.55,8,-5,.035,0xffbd61],['chips',12,.85,5.8,-9.8,.055,0x8a9ca5],['smoke',8,1.7,.7,.45,.45,0x777d80]]
};
export const FX_LIMITS=[
 {emitters:24,particles:768,voices:12,events:6,range:60,density:1},
 {emitters:16,particles:448,voices:8,events:4,range:45,density:.72},
 {emitters:10,particles:256,voices:5,events:3,range:32,density:.48},
 {emitters:6,particles:112,voices:3,events:1,range:22,density:.30}
];
export const channels=({kind,damage,broken,internal})=>(FX_MATERIALS[kind]??FX_MATERIALS.stone).filter(([type])=>!(type==='smoke'&&!broken&&damage<.55)&&!(type==='sparks'&&(internal||damage<.08)));
