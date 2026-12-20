"""Bake original in-place skeletal actions with analytic foot trajectories.
The game controller owns world root travel and full aerobatic rotations.
"""
import math
import bpy
from mathutils import Vector,Quaternion,Matrix
from .geometry import P
TAU=math.tau

GROUND={"idle":(2.4,True),"walk":(1.12,True),"trot":(.76,True),"canter":(.67,True),"gallop":(.58,True),"sprint":(.49,True),
 "backpedal":(1.25,True),"turnLeft":(1.15,True),"turnRight":(1.15,True),"start":(.7,False),"stop":(.65,False),
 "jump":(.92,False),"land":(.58,False),"rear":(1.3,False),"stumble":(.78,False),"mountAccept":(1.05,False),"dismountAccept":(.8,False)}
FLIGHT={"takeoff":(1.3,False),"flap":(1.15,True),"glide":(2.2,True),"hover":(.84,True),"bankLeft":(1.2,True),"bankRight":(1.2,True),
 "dive":(1.0,True),"recover":(.82,False),"rollLeft":(1.3,False),"rollRight":(1.3,False),"loop":(3.0,False),
 "ascend":(1.2,True),"brake":(.8,False),"flare":(.7,False),"airCatch":(.85,False),"airRelease":(.35,False)}
SWIM={"enterWater":(.85,False),"surfaceIdle":(2.0,True),"surfaceSwim":(1.3,True),"surfaceFast":(.86,True),
 "submergedIdle":(2.0,True),"submergedSwim":(1.0,True),"submergedSprint":(.69,True),"swimDive":(1,True),
 "swimAscend":(1,True),"swimTurnLeft":(1.2,True),"swimTurnRight":(1.2,True),"breach":(.9,False),"exitWater":(1.1,False),"shakeDry":(1.15,False)}
SOCIAL={"alert":(1.4,True),"sit":(1,False),"lie":(1.2,False),"sleep":(3.4,True),"wake":(1,False),"play":(1.1,False),
 "affection":(1.5,True),"sniff":(1.3,True),"eat":(1.6,True),"drink":(1.8,True),"hurt":(.55,False),"stagger":(.85,False),"down":(1.3,False),"getUp":(1.5,False)}
ATTACK={"bite":(.83,False),"claw":(.97,False),"tailSwipe":(1.25,False),"kick":(.92,False),"stomp":(1,False),"pounce":(1.18,False),
 "swimBite":(.79,False),"diveStrike":(1.04,False),"breathStart":(.65,False),"breathLoop":(1.2,True),"breathEnd":(.6,False)}
GAITS={"walk":(.64,.65,[0,.5,.75,.25]),"trot":(.50,.88,[0,.5,.5,0]),"canter":(.44,1.0,[0,.18,.48,.62]),
       "gallop":(.39,1.15,[0,.13,.51,.64]),"sprint":(.34,1.27,[0,.11,.51,.62]),"backpedal":(.68,-.45,[0,.5,.75,.25]),
       "turnLeft":(.65,.38,[0,.5,.75,.25]),"turnRight":(.65,.38,[0,.5,.75,.25]),"start":(.65,.55,[0,.5,.75,.25]),"stop":(.65,.55,[0,.5,.75,.25])}

def smooth(t):
    t=max(0,min(1,t));return t*t*(3-2*t)

def pulse(t,peak=.40):
    return smooth(t/peak) if t<peak else 1-smooth((t-peak)/(1-peak))

def catalog(s):
    clips={**GROUND,**SOCIAL}
    if not s.mount:
        for key in ["mountAccept","dismountAccept"]:clips.pop(key,None)
    if s.wings:clips.update(FLIGHT)
    if s.swim:clips.update(SWIM)
    for key,d in ATTACK.items():
        if key=="diveStrike" and not s.wings:continue
        if key=="swimBite" and not s.swim:continue
        if key.startswith("breath") and s.kind not in ("dragon","river"):continue
        clips[key]=d
    return clips

class Motion:
    def __init__(self,rig):
        self.r=rig;self.obj=rig.obj;self.bones=self.obj.pose.bones
    def reset(self):
        for p in self.bones:p.location=(0,0,0);p.rotation_quaternion=Quaternion();p.scale=(1,1,1)
    def rot(self,bone,x=0,f=0,h=0):
        # Axis calibration from rest world axes into the bone's local coordinates.
        p=self.bones[bone];basis=p.bone.matrix_local.to_quaternion().inverted()
        for axis,angle in [((1,0,0),x),((0,1,0),f),((0,0,1),h)]:
            if abs(angle)>1e-7:p.rotation_quaternion @= Quaternion(basis@P(axis),angle)
    def move_body(self,z,forward=0):
        p=self.bones["Body"];p.location=p.bone.matrix_local.to_3x3().inverted()@P((0,forward,z))
    def aim(self,p,target):
        m=p.matrix.copy();v=p.tail-p.head;d=target-p.head
        if min(v.length,d.length)<1e-6:return
        q=v.normalized().rotation_difference(d.normalized())
        desired=q.to_matrix().to_4x4()@m;desired.translation=m.translation
        p.matrix=desired;bpy.context.view_layer.update()
    def leg(self,leg,target):
        a=self.bones[leg["upper"]];b=self.bones[leg["lower"]];e=self.bones[leg["end"]]
        origin=a.head.copy();target=P(target);d=target-origin;l=d.length
        if l<1e-6:return
        u=d.normalized();A=a.bone.length;B=b.bone.length
        dist=max(abs(A-B)+.0001,min(A+B-.0001,l))
        pole=P((0,-1 if leg["id"].startswith("Fore") else 1,0));pole-=u*pole.dot(u)
        if pole.length<1e-5:pole=Vector((1,0,0))
        pole.normalize();x=(A*A-B*B+dist*dist)/(2*dist);y=math.sqrt(max(0,A*A-x*x))
        self.aim(a,origin+u*x+pole*y);self.aim(b,origin+u*dist)
        # Planted hoof/paw orientation remains neutral in world space.
        mat=e.bone.matrix_local.copy();mat.translation=e.head;e.matrix=mat
        bpy.context.view_layer.update()
    def gait(self,name,t):
        r=self.r;s=r.s;duty,stride,phases=GAITS[name];env=1
        if name=="start":env=smooth(t)
        if name=="stop":env=1-smooth(t)
        stride*=s.height*.52*env
        self.move_body(-.035*s.height+.025*s.height*env*math.cos(TAU*2*t))
        self.rot("Body",x=.035*env*math.sin(TAU*2*t),h=.025*math.sin(TAU*t))
        self.rot("NeckBase",x=-.055*env*math.sin(TAU*2*t))
        bpy.context.view_layer.update()
        for i,leg in enumerate(r.legs):
            x,f,z=leg["rest"][-1];phase=(t+phases[i])%1
            if phase<duty:
                travel=stride*(.5-phase/duty);lift=0
            else:
                u=(phase-duty)/(1-duty);travel=stride*(smooth(u)-.5);lift=math.sin(math.pi*u)**1.4*s.height*.13*abs(env)
            if name.startswith("turn"):travel*=.45 if (name=="turnLeft")==(x>0) else 1.2
            self.leg(leg,(x,f+travel,z+lift))
    def secondary(self,t,amp=.10):
        for i,bone in enumerate(self.r.tail):self.rot(bone,h=amp*math.sin(TAU*(t-i*.09)),x=amp*.25*math.sin(TAU*(t-i*.1)))
        self.rot("EarL",h=.12*math.sin(TAU*t));self.rot("EarR",h=-.12*math.sin(TAU*t+.6))
