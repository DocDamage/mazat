"""Layered, skinned anatomical forms, distinctive faces and equipment."""
from .geometry import MeshBuilder,material,blend
import math

def palette(s):
    return {
      "coat":material(s.id+"_Coat",s.coat,.68),
      "accent":material(s.id+"_Accent",s.accent,.76),
      "belly":material(s.id+"_Underside",tuple(min(1,c*1.3+.075) for c in s.coat),.8),
      "dark":material(s.id+"_Dark",(.035,.025,.024),.82),
      "horn":material(s.id+"_HornClaw",(.58,.48,.30),.45),
      "eye":material(s.id+"_Iris",(.88,.49,.07) if s.kind!="river" else (.12,.70,.82),.25),
      "pupil":material(s.id+"_Pupil",(.007,.009,.012),.22),
      "leather":material(s.id+"_SaddleLeather",(.15,.063,.024),.76),
      "pad":material(s.id+"_SaddleFabric",(.09,.13,.22),.87),
      "metal":material(s.id+"_Hardware",(.54,.36,.13),.32,.8),
      "membrane":material(s.id+"_WingMembrane",tuple(min(1,c*.7+.07) for c in s.accent),.62),
    }

def skin_body(b,r,n):
    s,d=r.s,r.d;w=s.width;L=s.length;h=s.height
    # Contoured barrel with rump, waist, shoulder and chest.
    b.loft([
      ((0,-L*.45,h*.82),w*.12,h*.15,{"Body":1}),
      ((0,-L*.37,h*.81),w*.38,h*.28,{"Body":1}),
      ((0,-L*.24,h*.82),w*.52,h*.29,{"Body":1}),
      ((0,-L*.06,h*.80),w*.48,h*.26,{"Body":1}),
      ((0,L*.12,h*.83),w*.50,h*.27,{"Body":.72,"Chest":.28}),
      ((0,L*.27,h*.83),w*.49,h*.27,{"Body":.28,"Chest":.72}),
      ((0,L*.39,h*.87),w*.32,h*.19,{"Chest":1}),
      ((0,L*.45,h*.89),w*.12,h*.11,{"Chest":1})],"coat",n)
    # Neck with muscle taper, blending into chest and skull.
    a=r.defs["NeckBase"][0];mid=r.defs["NeckBase"][1];end=r.defs["NeckTop"][1]
    b.loft([
      ((0,a[1]-.12,a[2]-.12),w*.40,w*.40,{"Chest":.8,"NeckBase":.2}),
      (a,w*.40,w*.39,{"Chest":.35,"NeckBase":.65}),
      (mid,w*.31,w*.30,{"NeckBase":.5,"NeckTop":.5}),
      (end,w*.24,w*.26,{"NeckTop":.72,"Head":.28})],"coat",n)
    f,z=d["head_f"],d["head_h"];m=s.muzzle
    # Skull, cheek, jaw, nasal bridge. Bird beak and reptile muzzle differ.
    b.ellipsoid((0,f,z),(w*.34,w*(.49 if s.kind in ("equine","dragon","river") else .43),w*.32),"Head","coat",10,n)
    if s.kind=="griffin":
        b.loft([((0,f+.06,z),w*.30,w*.23,{"Head":1}),((0,f+m*.65,z-.045),w*.20,w*.16,{"Head":1}),((0,f+m*1.12,z-.16),.018,.025,{"Head":1})],"horn",n)
        b.ellipsoid((0,f+m*.42,z-w*.16),(w*.23,m*.42,w*.10),"Jaw","horn",7,n)
    else:
        b.loft([((0,f+.02,z-.02),w*.34,w*.27,{"Head":1}),((0,f+m*.42,z-.05),w*.27,w*.20,{"Head":1}),((0,f+m*.92,z-(.24 if s.kind=="equine" else .10)),w*.23,w*.16,{"Head":1}),((0,f+m,z-(.25 if s.kind=="equine" else .11)),w*.14,w*.11,{"Head":1})],"coat" if s.kind in ("dragon","river") else "accent",n)
        b.loft([((0,f,z-w*.14),w*.29,w*.14,{"Jaw":1}),((0,f+m*.48,z-w*.22),w*.23,w*.11,{"Jaw":1}),((0,f+m*.94,z-w*.20-(.10 if s.kind=="equine" else 0)),w*.15,w*.09,{"Jaw":1})],"belly",n)
    for side,sign in [("L",1),("R",-1)]:
        x=sign*w*.31
        b.ellipsoid((x,f+.11,z+w*.085),(w*.052,w*.095,w*.071),"Head","dark",8,12)
        b.ellipsoid((x*1.07,f+.13,z+w*.085),(w*.037,w*.061,w*.052),"Head","eye",8,12)
        b.ellipsoid((x*1.12,f+.153,z+w*.085),(w*.024,w*.021,w*.043),"Head","pupil",7,10)
        b.ellipsoid((sign*w*.16,f+m*.95,z-(.24 if s.kind=="equine" else .095)),(w*.035,w*.026,w*.037),"Head","dark",6,10)
        ear=r.defs["Ear"+side][0];tip=r.defs["Ear"+side][1]
        if s.kind=="equine":tip=(tip[0],tip[1]+.05,tip[2]+.12)
        b.loft([(ear,w*.14,w*.10,{"Ear"+side:1}),(tuple((a+c)/2 for a,c in zip(ear,tip)),w*.11,w*.065,{"Ear"+side:1}),(tip,.012,.012,{"Ear"+side:1})],"accent",12)
        if s.kind in ("dragon","river"):
            b.spike((sign*w*.29,f-.13,z+w*.24),(sign*w*.47,f-.48,z+w*.53),w*.115,"Head","horn")
            for i in range(3):
                ff=f+.15+i*.12
                b.spike((sign*w*.19,ff,z-w*.16),(sign*w*.19,ff,z-w*.27),.028,"Jaw","horn",8)
        if s.kind=="griffin":
            for i in range(4):b.spike((sign*w*.28,f-.14-i*.07,z),(sign*w*.38,f-.35-i*.10,z-.22),w*.075,"Head","accent",8)
