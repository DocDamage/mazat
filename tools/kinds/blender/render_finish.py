"""Run in a separate background Blender process. No existing project is saved."""
import sys
from pathlib import Path
import bpy
from mathutils import Vector

def aim(obj, target):
    obj.rotation_euler = (Vector(target) - obj.location).to_track_quat('-Z', 'Y').to_euler()

def render(models, out, label, files, street=False, prepare=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    for file in files:
        if bpy.ops.import_scene.gltf(filepath=str(models / file)) != {'FINISHED'}:
            raise RuntimeError(file)
    meshes = [obj for obj in scene.objects if obj.type == 'MESH']
    if prepare is not None:
        prepare(label, meshes)
        bpy.ops.export_scene.gltf(filepath=str(out / (label + '.glb')), export_format='GLB',
                                  export_extras=True, export_cameras=False, export_lights=False)
        meshes = [obj for obj in scene.objects if obj.type == 'MESH']
    bounds = [obj.matrix_world @ Vector(v) for obj in meshes for v in obj.bound_box]
    if not bounds:
        raise RuntimeError(label)
    lo, hi = [Vector([fn(v[i] for v in bounds) for i in range(3)]) for fn in [min, max]]
    mid = (lo + hi) / 2
    bpy.ops.object.camera_add(location=mid + Vector((9, -16, 6.4) if not street else (12, -16, 16)))
    camera = bpy.context.object
    aim(camera, mid)
    scene.camera = camera
    camera.data.type = 'ORTHO'
    bpy.context.view_layer.update()
    coords = [camera.matrix_world.inverted() @ v for v in bounds]
    width = 2 * max(max(abs(v.x), abs(v.y)) for v in coords)
    camera.data.ortho_scale = width * 1.10
    camera.location = mid + (camera.location - mid).normalized() * max(30, 3 * width)
    bpy.ops.mesh.primitive_plane_add(size=500, location=(0, 0, min(lo.z, 0) - .005))
    ground = bpy.data.materials.new('Review ground')
    ground.diffuse_color = (.26, .34, .24, 1)
    bpy.context.object.data.materials.append(ground)
    scene.world = bpy.data.worlds.new('Blue skylight')
    scene.world.color = (.55, .68, .95)
    bpy.ops.object.light_add(type='SUN', location=(-5, -9, 13))
    sun = bpy.context.object
    sun.data.energy = 3.7
    sun.data.angle = .065
    sun.data.color = (1, .88, .71)
    aim(sun, (0, 0, 0))
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 10
    scene.cycles.use_denoising = False
    scene.render.resolution_x = scene.render.resolution_y = 800
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'PNG'
    scene.render.filepath = str(out / (label + '.png'))
    bpy.ops.render.render(write_still=True)
    print(label, len(meshes), 'meshes', sum(len(obj.data.polygons) for obj in meshes), 'polygons')

if __name__ == '__main__':
    if not bpy.app.background:
        raise RuntimeError('Use a new background process')
    args = sys.argv[sys.argv.index('--') + 1:]
    source, target = [Path(v).resolve() for v in args[:2]]
    target.mkdir(parents=True, exist_ok=False)
    if len(args) > 2:
        for name in args[2:]:
            if Path(name).name != name or not name.endswith('.glb'):
                raise ValueError(name)
            render(source, target, Path(name).stem, [name], 'street' in name or 'intersection' in name)
    else:
        for name in ['colonial', 'craftsman', 'medieval_european']:
            render(source / 'models' / name, target, name, ['preview.glb', 'finish.glb'])
