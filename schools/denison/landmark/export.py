"""From the Denison root, run python landmark/export.py. Never save over a library."""
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
TARGET = ROOT / "landmark/public/swasey.glb"


def bake_contact(meshes):
    """Approximate short-range occlusion for one example of each repeated part."""
    from math import cos, sin, sqrt
    from mathutils import Vector
    from mathutils.bvhtree import BVHTree

    vertices, faces = [], []
    for obj in meshes:
        offset = len(vertices)
        vertices.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        faces.extend(tuple(offset + i for i in p.vertices) for p in obj.data.polygons)
    surface = BVHTree.FromPolygons(vertices, faces)
    # Deterministic cosine-weighted hemisphere. Units are metres.
    samples = []
    for i in range(20):
        r = sqrt((i + .5) / 20)
        a = 2.39996323 * i
        samples.append(Vector((r*cos(a), r*sin(a), sqrt(1-r*r))))
    for mesh, obj in {o.data: o for o in meshes}.items():
        attr = mesh.color_attributes.new(name='Contact', type='BYTE_COLOR', domain='CORNER')
        mesh.color_attributes.active_color = attr
        normals = obj.matrix_world.to_3x3().inverted().transposed()
        for face in mesh.polygons:
            center = obj.matrix_world @ face.center
            normal = (normals @ face.normal).normalized()
            rot = normal.to_track_quat('Z', 'Y')
            rays = [rot @ v for v in samples]
            for loop in face.loop_indices:
                point = obj.matrix_world @ mesh.vertices[mesh.loops[loop].vertex_index].co
                start = point.lerp(center, .08) + normal*.004
                blocked = 0
                for ray in rays:
                    distance = surface.ray_cast(start, ray, 1.65)[3]
                    if distance is not None:
                        blocked += 1 - distance/1.65
                value = (1 - .61*blocked/len(rays))**1.6
                attr.data[loop].color = (value, value, value, 1)


def export():
    import bpy

    folder = Path(sys.argv[-1])
    scene = bpy.context.scene
    meshes = [obj for obj in scene.objects if obj.type == 'MESH']
    if not meshes or scene.unit_settings.scale_length != 1:
        raise ValueError("Expected the chapel in metres")
    print("Source", len(meshes), "objects,", len({o.data for o in meshes}), "meshes")
    bake_contact(meshes)
    for material in bpy.data.materials:
        if material.users:
            print(material.name, tuple(round(x, 3) for x in material.diffuse_color))
            # Procedural stone and brick are re-surfaced in the browser.
            for node in material.node_tree.nodes if material.node_tree else []:
                if node.type == 'BSDF_PRINCIPLED':
                    for key in ('Base Color', 'Normal'):
                        for link in list(node.inputs[key].links):
                            material.node_tree.links.remove(link)
                    node.inputs['Base Color'].default_value = material.diffuse_color
    (folder/'counts.json').write_text(json.dumps([len(meshes),len({o.data for o in meshes})]))
    bpy.ops.export_scene.gltf(filepath=str(folder/TARGET.name), export_format='GLB',
                             export_animations=False, export_yup=True,
                             export_cameras=False, export_lights=False, export_vertex_color='ACTIVE')


def build():
    import argparse
    import struct
    from tempfile import TemporaryDirectory
    sys.path.insert(0, str(ROOT))
    from portable import blender, install, snapshot
    parser = argparse.ArgumentParser(description='Rebuild the standalone chapel model.')
    parser.add_argument('--output', type=Path, default=TARGET.parent)
    args = parser.parse_args()
    scene = 'libraries/chapel.blend'
    before = snapshot([scene])
    with TemporaryDirectory() as tmp:
        folder = Path(tmp)
        blender(scene, __file__, folder)
        counts = folder / 'counts.json'
        objects, meshes = json.loads(counts.read_bytes())
        counts.unlink()
        data = (folder / TARGET.name).read_bytes()
        magic, version, length, size, chunk = struct.unpack_from('<4sIII4s', data)
        assert (magic, version, length, chunk) == (b'glTF', 2, len(data), b'JSON')
        model = json.loads(data[20:20+size])
        assert sum('mesh' in n for n in model['nodes']) == objects
        assert len(model['meshes']) == meshes
        assert all('COLOR_0' in p['attributes'] for m in model['meshes'] for p in m['primitives'])
        if snapshot([scene]) != before:
            raise ValueError('Chapel changed during export. Rerun with stable inputs.')
        install(folder, args.output)


if __name__ == '__main__':
    if 'bpy' in sys.modules:
        export()
    else:
        build()
