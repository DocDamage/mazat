"""Explicit deform skeleton, ground-contact chains, animated sockets."""
import bpy
from mathutils import Matrix
from .geometry import P
from .species import dimensions

class Rig:
    def __init__(self,s,collection):
        self.s=s;self.d=dimensions(s);self.collection=collection;self.defs={};self.legs=[];self.tail=[];self.wings={};self.sockets={}
    def bone(self,name,head,tail,parent=None,deform=True):
        if name in self.defs:raise ValueError("Duplicate bone "+name)
        self.defs[name]=(head,tail,parent,deform);return name
    def build(self):
        s,d=self.s,self.d
        r,c=d["rump"],d["shoulder"];h=d["hip"];w=s.width
        self.bone("Root",(0,0,0),(0,.35,0),deform=False)
        self.bone("Body",(0,r,h),(0,c,d["chest"]),"Root")
        self.bone("Chest",(0,c,d["chest"]),(0,c+.20,s.height),"Body")
        self.bone("NeckBase",(0,c+.05,s.height*.91),(0,d["neck_base"]+s.neck*.18,s.height+s.neck*.31),"Chest")
        self.bone("NeckTop",(0,d["neck_base"]+s.neck*.18,s.height+s.neck*.31),(0,d["head_f"],d["head_h"]),"NeckBase")
        self.bone("Head",(0,d["head_f"],d["head_h"]),(0,d["head_f"]+s.muzzle*.8,d["head_h"]-.10),"NeckTop")
        self.bone("Jaw",(0,d["head_f"]+.035,d["head_h"]-w*.18),(0,d["head_f"]+s.muzzle*.8,d["head_h"]-w*.24),"Head")
        for side,sign in [("L",1),("R",-1)]:
            ear=(sign*w*.22,d["head_f"]-.07,d["head_h"]+w*.28)
            self.bone("Ear"+side,ear,(ear[0]*1.2,ear[1]-.08,ear[2]+w*.38),"Head")
        for front,f,origin_h,parent in [(True,c,d["chest"],"Chest"),(False,r,h,"Body")]:
            for side,sign in [("L",1),("R",-1)]:
                prefix=("Fore" if front else "Hind")+side
                # Fore elbow behind shoulder; hind stifle ahead of hip.
                x=sign*w*.43; yoffset=(-.12 if front else .18)*s.length
                a=(x,f,origin_h);b=(x,f+yoffset,origin_h*.50);e=(x,f+.02,0.04)
                upper=self.bone(prefix+"Upper",a,b,parent)
                lower=self.bone(prefix+"Lower",b,e,upper)
                end=self.bone(prefix+"Foot",e,(x,f+.18,0.04),lower)
                self.legs.append(dict(id=prefix,upper=upper,lower=lower,end=end,rest=[a,b,e],pole=[0,0,-1 if front else 1],phase=(0 if front else .5)+(0 if side=="L" else .5)))
        previous="Body";start=(0,r-.14,h)
        for i in range(7):
            t=(i+1)/7;end=(0,r-.14-s.tail*t,h-s.tail*(.31*t+.12*t*t))
            name=self.bone("Tail%02d"%i,start,end,previous);self.tail.append(name);previous=name;start=end
        if s.wings:
            for side,sign in [("L",1),("R",-1)]:
                span=s.length*.83;z=s.height+.08
                a=(sign*w*.42,c,z);b=(sign*span*.36,c+.10,z+.18);e=(sign*span*.68,c-.31,z+.12);tip=(sign*span,c-.85,z-.03)
                shoulder=self.bone("Wing"+side+"Shoulder",a,b,"Chest")
                elbow=self.bone("Wing"+side+"Elbow",b,e,shoulder)
                wrist=self.bone("Wing"+side+"Wrist",e,tip,elbow)
                self.wings[side]=(shoulder,elbow,wrist,[a,b,e,tip])
        if s.kind=="river":
            for side,sign in [("L",1),("R",-1)]:
                a=(sign*w*.45,0,h);self.bone("Fin"+side,a,(sign*w*.98,-.28,h-.18),"Body")
        arm=bpy.data.armatures.new(s.id+"_Skeleton");obj=bpy.data.objects.new(s.id+"_Rig",arm)
        self.collection.objects.link(obj);bpy.context.view_layer.objects.active=obj;obj.select_set(True)
        bpy.ops.object.mode_set(mode="EDIT")
        for name,(head,tail,parent,deform) in self.defs.items():
            eb=arm.edit_bones.new(name);eb.head=P(head);eb.tail=P(tail);eb.use_deform=deform
            if parent:eb.parent=arm.edit_bones[parent]
            # Default roll is recorded; animations convert world axes explicitly.
        bpy.ops.object.mode_set(mode="OBJECT")
        obj.show_in_front=True;arm.display_type="OCTAHEDRAL";self.obj=obj
        for p in obj.pose.bones:p.rotation_mode="QUATERNION"
        self.add_sockets();return self
    def socket(self,key,point,parent):
        name="Socket_"+key;o=bpy.data.objects.new(name,None);self.collection.objects.link(o);o.empty_display_type="ARROWS";o.empty_display_size=.16
        o.parent=self.obj;o.parent_type="BONE";o.parent_bone=parent
        bpy.context.view_layer.update()
        m=Matrix.Translation(P(point));o.matrix_world=m
        self.sockets[key]={"node":name,"offset":[0,0,0],"rotation":[0,0,0,1]}
    def add_sockets(self):
        s,d=self.s,self.d;w=s.width;z=s.height*1.10+.15
        self.socket("mouth",(0,d["head_f"]+s.muzzle,d["head_h"]-(.24 if s.kind=="equine" else w*.13)),"Jaw")
        self.socket("clawR",self.legs[1]["rest"][-1],"ForeRFoot")
        self.socket("tailTip",self.defs[self.tail[-1]][1],self.tail[-1])
        if s.mount:
            f=-.06*s.length;drop=.60 if w<.9 else .40
            self.socket("seat",(0,f,z+.13),"Body")
            for side,sign in [("L",1),("R",-1)]:
                self.socket("grip"+side,(sign*.25,f+.40,z+.27),"Body")
                self.socket("foot"+side,(sign*(w*.55+.04),f+.05,z-drop),"Body")
                self.socket("entry"+side,(sign*(w*.5+.75),f,1.0),"Body")
                self.socket("exit"+side,(sign*(w*.5+.95),f,1.0),"Body")
                self.socket("catch"+side,(sign*(w*.5+.18),f,z-.32),"Body")
