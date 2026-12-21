"""Original low-poly closed I-section beam for the V14 deformation lab.
Run: blender -b -t 2 -P author-steel-beam.py -- /absolute/steel.glb
No external assets; units meters. This is fictional game geometry.
"""
import bpy
import bmesh
import sys

output = sys.argv[sys.argv.index("--") + 1]
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
# A single watertight concave cross-section, not three intersecting boxes.
outline = [(-.34,-.30),(.34,-.30),(.34,-.22),(.075,-.22),(.075,.22),
           (.34,.22),(.34,.30),(-.34,.30),(-.34,.22),(-.075,.22),
           (-.075,-.22),(-.34,-.22)]
vertices = [(x,y,z) for z in (0.0,4.0) for x,y in outline]
n = len(outline)
faces = [tuple(reversed(range(n))), tuple(range(n,2*n))]
faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
mesh = bpy.data.meshes.new("I_section_mesh")
mesh.from_pydata(vertices,[],faces)
mesh.update()
bm = bmesh.new()
bm.from_mesh(mesh)
bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
bmesh.ops.triangulate(bm,faces=list(bm.faces))
bm.to_mesh(mesh)
bm.free()
obj = bpy.data.objects.new("steel_I_section",mesh)
bpy.context.collection.objects.link(obj)
mat = bpy.data.materials.new("steel_brushed")
mat.diffuse_color = (.37,.43,.50,1.0)
mat.use_nodes = True
bsdf = mat.node_tree.nodes.get("Principled BSDF")
bsdf.inputs["Base Color"].default_value = (.37,.43,.50,1.0)
bsdf.inputs["Metallic"].default_value = .86
bsdf.inputs["Roughness"].default_value = .32
mesh.materials.append(mat)
bpy.context.view_layer.objects.active = obj
obj.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project()
bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.export_scene.gltf(filepath=output,export_format="GLB",use_selection=True)
print(f"steel_I_section triangles={len(mesh.polygons)} vertices={len(mesh.vertices)}")
