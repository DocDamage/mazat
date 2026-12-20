"""Continuous tapered limbs, hoof/paw details, segmented tail and decorative anatomy."""
import math
from .geometry import blend

def mix(a,b,t):return tuple(x+(y-x)*t for x,y in zip(a,b))

def skin_limbs(b,r,n):
    s=r.s;w=s.width
    for leg in r.legs:
        upper,lower,foot=[leg[k] for k in ("upper","lower","end")];a,k,e=leg["rest"]
        thick=w*(.23 if s.kind in ("dragon","river","griffin") else .21)
        b.loft([((a[0]*.50,a[1],a[2]+w*.10),thick*.68,thick*.90,{upper:.65,("Chest" if leg["id"].startswith("Fore") else "Body"):.35}),
                (a,thick*1.25,thick*1.5,{upper:1}),
                (mix(a,k,.30),thick*1.12,thick*1.30,{upper:1}),
                (mix(a,k,.78),thick*.66,thick*.78,{upper:.83,lower:.17}),
                (k,thick*.64,thick*.66,{upper:.48,lower:.52}),
                (mix(k,e,.22),thick*.50,thick*.55,{upper:.14,lower:.86}),
                (mix(k,e,.75),thick*.38,thick*.43,{lower:1}),
                ((e[0],e[1],max(.09,w*.12)),thick*.51,thick*.54,{lower:.3,foot:.7})],"coat",n)
        paw_h=max(.065,w*.10)
        b.ellipsoid((e[0],e[1]+w*.09,paw_h),(thick*.72,thick*1.0,paw_h),"{}".format(foot),"dark" if s.kind=="equine" else "accent",7,n)
        if s.kind!="equine":
            for j in range(3):
                x=e[0]+(j-1)*thick*.44
                b.ellipsoid((x,e[1]+thick*.78,paw_h*.80),(thick*.26,thick*.46,paw_h*.70),foot,"coat",6,10)
                b.spike((x,e[1]+thick*1.0,paw_h*.65),(x,e[1]+thick*1.48,.035),thick*.15,foot,"horn",8)

def skin_tail(b,r,n):
    s=r.s;sections=[]
    for i,name in enumerate(r.tail):
        a,e,_,_=r.defs[name];rad=s.width*.22*(1-i/len(r.tail))+.025
        weights={name:1} if i==0 else {r.tail[i-1]:.38,name:.62}
        sections.append((a,rad,rad*(.75 if s.kind=="river" else 1),weights))
        sections.append((mix(a,e,.5),rad*.91,rad*.91,{name:1}))
    tip=r.defs[r.tail[-1]][1];sections.append((tip,.012,.015,{r.tail[-1]:1}))
    b.loft(sections,"accent" if s.kind in ("equine","canine","griffin") else "coat",n)
    if s.kind in ("equine","griffin","canine"):
        for i in range(3,7):
            bone=r.tail[i];a,e,_,_=r.defs[bone];b.spike(a,(e[0],e[1]-.12,e[2]-.16),s.width*.11,bone,"accent",10)
    if s.kind in ("dragon","river"):
        for i,name in enumerate(r.tail[:-1]):
            a,e,_,_=r.defs[name];b.spike((a[0],a[1],a[2]+s.width*.12),(e[0],e[1],e[2]+s.width*.24*(1-i/7)),s.width*.075,name,"accent",8)

def details(b,r):
    s,d=r.s,r.d;w=s.width
    if s.kind=="equine":
        for i in range(15):
            t=i/14;f=d["shoulder"]+(d["head_f"]-d["shoulder"])*t;z=s.height+s.neck*.62*t
            bone="NeckBase" if i<8 else "NeckTop"
            b.spike((0,f-.12,z+w*.19),(-w*.32,f-.28,z-w*.20),w*.12,bone,"accent",10)
        b.spike((0,d["head_f"]-.1,d["head_h"]+w*.27),(0,d["head_f"]+.22,d["head_h"]+.08),w*.13,"Head","accent",10)
    elif s.kind in ("dragon","river"):
        for i in range(12):
            t=i/11;f=d["rump"]+(d["shoulder"]-d["rump"])*t;z=s.height+.02
            b.spike((0,f,z),(0,f-.13,z+w*.21*(.7+.3*math.sin(math.pi*t))),w*.085,"Body" if t<.75 else "Chest","accent",8)
        for side in [-1,1]:
            for j in range(4):
                for i in range(6):
                    f=-s.length*.31+i*s.length*.115;z=s.height*.70+j*w*.12
                    x=side*w*(.43-.055*(j-1.5)**2)
                    b.ellipsoid((x,f,z),(w*.072,w*.088,w*.056),"Body" if i<4 else "Chest","accent" if (i+j)%5==0 else "coat",5,8)
    else:
        for i in range(9):
            f=d["shoulder"]+.1-i*.10
            for side in [-1,1]:b.spike((side*w*.30,f,s.height*.95),(side*w*.49,f-.14,s.height*.74),w*.10,"Chest" if i<4 else "Body","accent",8)

def saddle(b,r,n):
    s=r.s
    if not s.mount:return
    f=-s.length*.06;h=s.height*1.10;w=s.width;drop=.60 if w<.9 else .40
    b.ellipsoid((0,f,h+.045),(w*.62,.46,.075),"Body","pad",8,n)
    b.ellipsoid((0,f,h+.12),(w*.47,.36,.072),"Body","leather",8,n)
    for offset in [-.31,.31]:
        b.ellipsoid((0,f+offset,h+.16),(w*.45,.075,.095),"Body","leather",7,14)
    # Twin handle ends align with hand contacts; bridge follows saddle.
    b.loft([((-.25,f+.40,h+.42),.036,.036,{"Body":1}),((-.13,f+.39,h+.47),.036,.036,{"Body":1}),((.13,f+.39,h+.47),.036,.036,{"Body":1}),((.25,f+.40,h+.42),.036,.036,{"Body":1})],"leather",10)
    for sign in [-1,1]:
        b.loft([((sign*.25,f+.40,h+.42),.038,.038,{"Body":1}),((sign*.24,f+.32,h+.17),.045,.045,{"Body":1})],"metal",10)
    # Girth bands follow flank with a flattened cross-section.
    for sign in [-1,1]:
        pts=[((sign*w*.47,f,h+.03),.044,.085,{"Body":1}),((sign*w*.55,f,h-.27),.043,.085,{"Body":1}),((sign*w*.43,f,h-.52),.038,.075,{"Body":1})]
        b.loft(pts,"leather",10)
        for i in range(9):
            a=math.tau*i/9;c=math.tau*(i+1)/9
            x=sign*(w*.55+.04);z=h+.15-drop
            b.loft([((x,f+.05+math.cos(a)*.12,z+math.sin(a)*.10),.018,.018,{"Body":1}),((x,f+.05+math.cos(c)*.12,z+math.sin(c)*.10),.018,.018,{"Body":1})],"metal",8)
