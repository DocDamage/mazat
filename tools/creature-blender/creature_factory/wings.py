"""Articulated bat membrane or overlapping feather rows with skin weights."""
from .geometry import P,blend
from .limbs import mix

def skin_wings(b,r,n):
    for side,(shoulder,elbow,wrist,pts) in r.wings.items():
        s=r.s;sgn=1 if side=="L" else -1
        names=[shoulder,elbow,wrist,wrist]
        for i in range(3):
            bone=names[i];a,e=pts[i],pts[i+1];rad=s.width*(.14-i*.033)
            b.loft([(a,rad,rad,{bone:1}),(mix(a,e,.6),rad*.82,rad*.82,{bone:1}),(e,rad*.60,rad*.60,{bone:.55,names[i+1]:.45} if bone!=names[i+1] else {bone:1})],"coat",12)
        if s.kind=="griffin":
            for band in range(3):
                for i in range(10):
                    j=min(2,i//4);t=(i-j*4)/4
                    base=mix(pts[j],pts[j+1],min(1,t));length=(.44+min(1,i/7)*.55)*s.length*.43*(1-band*.22)
                    a=(base[0],base[1]-.13*band,base[2]-.025*band)
                    e=(a[0]+sgn*length*.23,a[1]-length,a[2]-.06-band*.02)
                    bone=names[j]
                    b.loft([(a,.044,.025,{bone:1}),(mix(a,e,.38),.087*(1-band*.16),.028,{bone:1}),(mix(a,e,.78),.06,.018,{bone:1}),(e,.007,.005,{bone:1})],"accent" if band==0 else "belly",8,preferred=(1,0,0))
        else:
            # Six columns and four rows: membrane is bound to adjacent wing bones.
            trail=[(pts[0][0],pts[0][1]-s.length*.45,pts[0][2]-.28),
                   (pts[1][0],pts[1][1]-s.length*.54,pts[1][2]-.18),
                   (pts[2][0],pts[2][1]-s.length*.39,pts[2][2]-.10),pts[3]]
            grid=[]
            for col in range(13):
                i=min(2,col//4);t=(col-i*4)/4
                lead=mix(pts[i],pts[i+1],t);end=mix(trail[i],trail[i+1],t)
                if col==12:end=(end[0]-.015*sgn,end[1]-.025,end[2]-.015)
                weights=blend({names[i]:1},{names[i+1]:1},t)
                row=[]
                for j in range(6):
                    v=j/5;p=list(mix(lead,end,v));p[2]-=.08*4*v*(1-v)
                    row.append(b.vertex(P(p),weights))
                grid.append(row)
            for i in range(12):
                for j in range(5):
                    ids=[grid[i][j],grid[i+1][j],grid[i+1][j+1],grid[i][j+1]]
                    if sgn<0:ids.reverse()
                    b.face(ids,[(i/12,j/5),((i+1)/12,j/5),((i+1)/12,(j+1)/5),(i/12,(j+1)/5)],"membrane")
            for i in range(1,3):
                b.loft([(pts[i],.067,.067,{names[i]:1}),(mix(pts[i],trail[i],.5),.035,.035,{names[i]:1}),(trail[i],.012,.012,{names[i]:1})],"accent",9)
def fins(b,r):
    if r.s.kind!="river":return
    for side,sign in [("L",1),("R",-1)]:
        a,e,_,_=r.defs["Fin"+side]
        b.loft([(a,.15,.08,{"Fin"+side:1}),(mix(a,e,.5),.18,.045,{"Fin"+side:1}),(e,.012,.012,{"Fin"+side:1})],"accent",12)
    name=r.tail[-1];a,e,_,_=r.defs[name]
    for sign in [-1,1]:
        b.loft([(a,.09,.055,{name:1}),(e,.18,.06,{name:1}),((e[0]+sign*.55,e[1]-.21,e[2]),.014,.02,{name:1})],"accent",12)
