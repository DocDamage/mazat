"""UV lofts, ellipsoids, skinning and material palettes. All coordinates in metres.
Author space: x right, f forward, h high. Blender conversion is x,-f,h.
"""
import math
import bpy
from mathutils import Vector

def P(xyz):
    x,f,h=xyz
    return Vector((x,-f,h))

def material(name, rgb, rough=.65, metallic=0):
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*rgb,1)
    m.use_nodes=True
    bs=m.node_tree.nodes.get("Principled BSDF")
    bs.inputs["Base Color"].default_value=(*rgb,1)
    bs.inputs["Roughness"].default_value=rough
    bs.inputs["Metallic"].default_value=metallic
    return m

class MeshBuilder:
    def __init__(self, name, collection, rig, materials):
        self.name=name; self.collection=collection; self.rig=rig; self.materials=materials
        self.vertices=[];self.faces=[];self.uv=[];self.mats=[];self.weights=[]
    def vertex(self,p,weights):
        p=Vector(p)
        merged={}
        for bone,value in weights.items():
            if value>1e-8:merged[bone]=merged.get(bone,0)+value
        merged=dict(sorted(merged.items(),key=lambda kv:-kv[1])[:4])
        total=sum(merged.values())
        if total<=0:raise ValueError("Unweighted vertex")
        self.vertices.append(tuple(p));self.weights.append({k:v/total for k,v in merged.items()})
        return len(self.vertices)-1
    def face(self,ids,uv,mat):
        self.faces.append(ids);self.uv.append(uv);self.mats.append(mat)
    def loft(self, sections, mat, sides=16, preferred=(1,0,0)):
        # section = (centre author coords, transverse radius A, radius B, weights)
        if len(sections)<2 or sides<3:raise ValueError("Invalid loft")
        centres=[P(s[0]) for s in sections];rings=[]
        for i,(_,ra,rb,w) in enumerate(sections):
            if min(ra,rb)<=0:raise ValueError("Nonpositive radius")
            tangent=(centres[min(i+1,len(centres)-1)]-centres[max(0,i-1)]).normalized()
            axis=P(preferred);axis-=tangent*axis.dot(tangent)
            if axis.length<1e-4:
                axis=Vector((0,0,1));axis-=tangent*axis.dot(tangent)
            axis.normalize();up=tangent.cross(axis).normalized()
            rings.append([self.vertex(centres[i]+axis*(ra*math.cos(j*math.tau/sides))+up*(rb*math.sin(j*math.tau/sides)),w) for j in range(sides)])
        for i in range(len(rings)-1):
            v0=i/(len(rings)-1);v1=(i+1)/(len(rings)-1)
            for j in range(sides):
                k=(j+1)%sides;u0=j/sides;u1=(j+1)/sides
                self.face([rings[i][j],rings[i][k],rings[i+1][k],rings[i+1][j]],[(u0,v0),(u1,v0),(u1,v1),(u0,v1)],mat)
        for i,reverse in [(0,True),(len(rings)-1,False)]:
            c=self.vertex(centres[i],sections[i][3])
            for j in range(sides):
                k=(j+1)%sides
                ids=[c,rings[i][k],rings[i][j]] if reverse else [c,rings[i][j],rings[i][k]]
                self.face(ids,[(.5,.5),(0,0),(1,0)],mat)
    def ellipsoid(self, center, radii, bone, mat, rings=9, sides=16):
        x,f,h=center;rx,rf,rh=radii
        sections=[]
        for i in range(rings+1):
            a=-math.pi/2+math.pi*i/rings
            q=max(.025,math.cos(a))
            sections.append(((x,f,h+rh*math.sin(a)),rx*q,rf*q,{bone:1}))
        self.loft(sections,mat,sides)
    def spike(self,a,b,r,bone,mat,sides=10):
        c=tuple(a[i]+(b[i]-a[i])*.6 for i in range(3))
        self.loft([(a,r,r,{bone:1}),(c,r*.48,r*.48,{bone:1}),(b,.006,.006,{bone:1})],mat,sides)
    def finish(self):
        mesh=bpy.data.meshes.new(self.name+"_Geometry");mesh.from_pydata(self.vertices,[],self.faces);mesh.update()
        obj=bpy.data.objects.new(self.name,mesh);self.collection.objects.link(obj)
        obj.parent=self.rig
        for m in self.materials.values():obj.data.materials.append(m)
        order=list(self.materials)
        layer=mesh.uv_layers.new(name="UVMap")
        for poly,coords,mat in zip(mesh.polygons,self.uv,self.mats):
            poly.material_index=order.index(mat);poly.use_smooth=True
            for li,uv in zip(poly.loop_indices,coords):layer.data[li].uv=uv
        groups={name:obj.vertex_groups.new(name=name) for name in sorted({n for w in self.weights for n in w})}
        for i,w in enumerate(self.weights):
            for n,v in w.items():groups[n].add([i],v,"REPLACE")
        mod=obj.modifiers.new("CreatureSkin","ARMATURE");mod.object=self.rig;mod.use_deform_preserve_volume=True
        return obj

def blend(a,b,t):
    result={}
    for k,v in a.items():result[k]=result.get(k,0)+v*(1-t)
    for k,v in b.items():result[k]=result.get(k,0)+v*t
    return result
