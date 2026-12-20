"""Capability-specific animation choreography. Intentional procedural stylization."""
import math
import bpy
from .motion import Motion,GAITS,TAU,pulse,smooth,FLIGHT,SWIM,ATTACK

def wing_pose(m,t,amplitude=.5,fold=0,bank=0):
    for side,(a,b,c,_) in m.r.wings.items():
        sign=1 if side=="L" else -1
        m.rot(a,f=sign*(fold*.64+amplitude*math.sin(TAU*t)+bank*.15))
        m.rot(b,f=sign*(-fold*.45+amplitude*.44*math.sin(TAU*t-.7)),h=sign*fold*.52)
        m.rot(c,f=sign*amplitude*.25*math.sin(TAU*t-1.1),h=sign*fold*.34)
def paws(m,t,strength=.65):
    for i,leg in enumerate(m.r.legs):
        a,b,e=[leg[k] for k in ("upper","lower","end")]
        p=TAU*(t+i*.25)
        m.rot(a,x=strength*.65*math.sin(p));m.rot(b,x=-strength*.45*(.5+.5*math.cos(p)))
def tuck(m,amount):
    for leg in m.r.legs:
        sign=1 if leg["id"].startswith("Fore") else -1
        m.rot(leg["upper"],x=sign*.45*amount);m.rot(leg["lower"],x=-sign*.9*amount)
def crouch(m,amount):
    m.move_body(-m.r.s.height*.30*amount)
    bpy.context.view_layer.update()
    for leg in m.r.legs:
        x,f,z=leg["rest"][-1]
        m.leg(leg,(x,f,z))
def flight(m,name,t):
    env=pulse(t);amp=.58;fold=0;bank=0;lift=.6
    if name=="glide":amp=.045
    elif name=="hover":amp=.83
    elif name=="takeoff":amp=.70;fold=1-smooth(t);lift=smooth(t)
    elif name=="dive":amp=.035;fold=.73;lift=1
    elif name=="recover":amp=.72*env+.13;fold=.45*(1-t)
    elif name in ("bankLeft","bankRight"):bank=1 if name=="bankLeft" else -1;amp=.16
    elif name.startswith("roll"):amp=.04;fold=.48*env;bank=(1 if name=="rollLeft" else -1)*env
    elif name=="loop":amp=.16+.36*env;fold=.25*env
    elif name=="ascend":amp=.72
    elif name in ("brake","flare"):amp=.40;fold=.15;lift=1-smooth(t)
    elif name=="airCatch":amp=.50;lift=.80
    elif name=="airRelease":amp=.24
    wing_pose(m,t,amp,fold,bank);tuck(m,lift)
    m.rot("NeckBase",x=(-.22 if name=="dive" else .13 if name=="ascend" else .04)*max(.4,env))
    m.rot("Chest",f=.07*bank)
    m.secondary(t,.035 if name=="glide" else .11)
def swim(m,name,t):
    strength=.15 if "Idle" in name else .85 if "Sprint" in name or name=="surfaceFast" else .5
    if name in ("enterWater","exitWater","breach"):strength*=pulse(t)
    if name=="shakeDry":
        m.rot("Body",h=.14*pulse(t)*math.sin(TAU*4*t));m.rot("Head",h=.28*pulse(t)*math.sin(TAU*4*t));m.secondary(t,.28);return
    paws(m,t,strength)
    m.rot("Body",h=.09*strength*math.sin(TAU*t))
    m.rot("NeckBase",x=.14 if name=="swimAscend" else -.17 if name=="swimDive" else .025*math.sin(TAU*t))
    m.secondary(t,strength*(.48 if m.r.s.kind=="river" else .23))
    if "Turn" in name:m.rot("Head",h=.25 if name.endswith("Left") else -.25)
    for bone in ("FinL","FinR"):
        if bone in m.bones:m.rot(bone,f=(1 if bone.endswith("L") else -1)*.35*math.sin(TAU*t))
    if m.r.wings:wing_pose(m,t,.20,fold=.7)
def attack(m,name,t):
    if name.startswith("breath"):
        v=pulse(t) if name!="breathLoop" else .7+.1*math.sin(TAU*t)
        m.rot("NeckBase",x=.17*v);m.rot("Jaw",x=-.48*v);m.rot("Head",x=.15*v);return
    # Active contact aligns approximately with existing runtime windup/active windows.
    v=pulse(t,.40);wind=math.sin(math.pi*min(1,t/.28)) if t<.28 else 0
    if name in ("bite","swimBite"):
        m.rot("NeckBase",x=-.16*v+.09*wind);m.rot("NeckTop",x=-.20*v);m.rot("Jaw",x=-.64*max(0,math.sin(math.pi*min(1,t/.65))))
        if name=="swimBite":paws(m,t,.35)
    elif name in ("claw","diveStrike","stomp"):
        m.rot("ForeRUpper",x=.72*v);m.rot("ForeRLower",x=-.48*v)
        m.rot("Body",f=.10*v)
        if name=="diveStrike":wing_pose(m,t,.16,.42);tuck(m,.65)
    elif name=="tailSwipe":
        for i,bone in enumerate(m.r.tail):m.rot(bone,h=.32*v*math.sin(TAU*(t-i*.045)))
        m.rot("Body",h=.12*v)
    elif name=="kick":
        m.rot("HindRUpper",x=-.8*v);m.rot("HindRLower",x=.7*v)
    elif name=="pounce":
        tuck(m,.92*v);m.rot("NeckBase",x=-.18*v)
def social(m,name,t):
    v=pulse(t);s=m.r.s
    if name in ("mountAccept","dismountAccept"):crouch(m,.22*v);m.rot("Head",h=.12*v)
    elif name in ("jump","rear"):tuck(m,.8*v);m.rot("Body",x=.24*v);m.rot("NeckBase",x=-.18*v)
    elif name in ("land","stumble"):crouch(m,.27*v);m.rot("NeckBase",x=-.16*v)
    elif name in ("sit","lie","down","sleep","getUp","wake"):
        a=smooth(t) if name in ("sit","lie","down") else 1-smooth(t) if name in ("getUp","wake") else .96
        crouch(m,a*(.74 if name!="sit" else .53));m.rot("NeckBase",x=-.36*a)
    elif name in ("eat","drink"):m.rot("NeckBase",x=-.65*(.75+.25*math.sin(TAU*t)));m.rot("NeckTop",x=-.25);m.rot("Jaw",x=-.10*(1+math.sin(TAU*3*t)))
    elif name in ("sniff","affection","alert"):m.rot("Head",h=.22*math.sin(TAU*t));m.rot("NeckBase",x=.09*math.sin(TAU*t))
    elif name=="play":paws(m,t,.8*v);m.rot("Head",h=.28*v)
    elif name in ("hurt","stagger"):m.rot("Body",f=.26*v);m.rot("NeckBase",x=.22*v)
    else:m.move_body(.012*s.height*math.sin(TAU*t));m.rot("NeckBase",x=.024*math.sin(TAU*t))
    m.secondary(t,.075 if name=="idle" else .12)
def pose(m,name,t):
    m.reset()
    if name in GAITS:
        m.gait(name,t);m.secondary(t,.12);wing_pose(m,t,.025,fold=.9)
    elif name in FLIGHT:flight(m,name,t)
    elif name in SWIM:swim(m,name,t)
    elif name in ATTACK:
        attack(m,name,t)
        if name!="diveStrike":wing_pose(m,t,.025,fold=.87)
    else:social(m,name,t);wing_pose(m,t,.025,fold=.87)
