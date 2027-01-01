"""Reopen the source in a fresh process, verify the model, then export for WebGL."""
from pathlib import Path
import math
import bpy
from mathutils import Vector

scene = bpy.context.scene
assert scene.unit_settings.system == 'METRIC' and scene.unit_settings.scale_length == 1
objects = scene.objects
for parent, names in [(None, ['Cart', 'Guide']),
                      ('Cart', ['FrontLeft', 'FrontRight', 'RearLeft', 'RearRight']),
                      ('Guide', ['Head', 'Hands', 'Eye'])]:
    for name in names:
        obj = objects.get(name)
        if not obj or obj.type != 'EMPTY' or obj.parent != (objects[parent] if parent else None):
            raise ValueError(f'Visitor cart requires {name} under {parent or "the root"}')
required = {'Skin', 'Freckles'}
guide = set(objects['Guide'].children_recursive)
deps = bpy.context.evaluated_depsgraph_get()
points, labels, wheels = [], [], []
for ob in objects:
    if ob.type == 'EMPTY':
        continue
    assert ob.type in {'MESH', 'FONT'}
    ev = ob.evaluated_get(deps)
    mesh = ev.to_mesh()
    assert mesh.polygons and mesh.vertices and mesh.materials, ob.name
    if ob.type == 'FONT':
        labels.append(ob.data.body)
    if ob in guide:
        for index in {face.material_index for face in mesh.polygons}:
            material = ev.material_slots[index].material
            if material:
                required.discard(material.name)
    coords = [ev.matrix_world @ v.co for v in mesh.vertices]
    assert all(math.isfinite(n) for p in coords for n in p)
    points.extend(coords)
    if ob.name.startswith('Tyre'):
        assert abs(min(p.z for p in coords)) < .0001
        wheels.append(ob.data)
    if ob.name.startswith('Grip') and ob.parent == objects['Hands']:
        d = ob.location - Vector((-.27, .294, 1.056))
        assert abs(d.length-.17) < .002 and abs(d.dot(Vector((0,-.6,.8)))) < .001
    ev.to_mesh_clear()

if required:
    raise ValueError('Visitor cart requires materials on Guide: ' + ', '.join(sorted(required)))
assert labels.count('DENISON') == 2 and labels.count('D') == 3
assert len(wheels) == 4 and len(set(wheels)) == 1
assert objects['Button'].location.z + .1 < objects['Canopy'].bound_box[0][2]
assert objects['Eye'].type == 'EMPTY' and objects['Eye'].parent == objects['Guide']
assert objects['Eye'].matrix_world.translation.z > 1.45
assert len([o for o in objects if o.parent == objects['Hands'] and o.name.startswith('Grip')]) == 2
assert min(p.z for p in points) > -.0001
print('Metres XYZ:', [round(max(a)-min(a),3) for a in zip(*points)], 'labels', labels)
# Convert type only on the disposable export copy. Preserve the editable source.
bpy.ops.object.select_all(action='DESELECT')
for o in objects:
    if o.type == 'FONT':
        o.select_set(True)
        bpy.context.view_layer.objects.active = o
bpy.ops.object.convert(target='MESH')
bpy.ops.export_scene.gltf(filepath=str(Path(bpy.data.filepath).with_suffix('.glb')),
                          export_format='GLB', export_yup=True, export_animations=False)

