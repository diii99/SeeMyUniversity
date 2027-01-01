"""Run from Denison root with Python 3.12. Extract actual evaluated geometry and action in fresh Blender sessions."""
from pathlib import Path
import json, sys
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / 'blender'
HERE = Path(__file__).resolve().parent
STADIUM = ['Barclay-Thomsen \u2022 inlaid turf', 'Kienzle-Hylbert \u2022 perimeter',
           'Hill -1_2', 'Hill 0_1', 'Hill 0_2']

def read(p):
    return json.loads(Path(p).read_bytes())

def swatch(material):
    # The copied viewport color is still red on both Knobel materials.
    # Read their distinct linear endpoints from the linked shader instead.
    if material.name in ('Doane / masonry', 'Doane / rough'):
        # The header and stretcher grids use separate nodes. Require
        # matching palettes before representing them by one linear mean.
        palettes = {tuple(tuple(node.inputs[k].default_value[:3]) for k in ('Color1', 'Color2'))
                    for node in material.node_tree.nodes if node.type == 'TEX_BRICK'}
        if len(palettes) != 1:
            raise ValueError(f'{material.name} has {len(palettes)} distinct brick palettes')
        return np.mean(next(iter(palettes)), axis=0).tolist()
    return list(material.diffuse_color[:3])

def collect():
    import bpy
    from mathutils import Euler, Matrix, Vector
    sc=bpy.context.scene
    CACHE=Path(sys.argv[-1])
    source=Path(bpy.data.filepath).name
    assert sc.unit_settings.scale_length==1
    for library in bpy.data.libraries:
        path=Path(bpy.path.abspath(library.filepath)).resolve()
        if not path.is_relative_to(MODELS) or not path.is_file():
            raise ValueError(f'Missing or external library: {path}')
    for image in bpy.data.images:
        if image.source=='FILE' and not image.packed_file and image.filepath:
            path=Path(bpy.path.abspath(image.filepath,library=image.library)).resolve()
            if not path.is_relative_to(MODELS) or not path.is_file():
                raise ValueError(f'Missing or external texture: {path}')
    for block in bpy.data.user_map():
        if block.is_missing:
            raise ValueError(f'Missing data: {block.name}')
    if source=='Chapel Walk.blend':
        cam=sc.camera
        assert sc.render.fps==24 and sc.render.fps_base==1 and (sc.frame_start,sc.frame_end)==(1,5760)
        assert not cam.parent and not cam.constraints and cam.rotation_mode=='XYZ'
        assert not cam.data.animation_data and (cam.data.lens,cam.data.sensor_width)==(26,36)
        a=cam.animation_data
        assert not a.drivers and not a.nla_tracks and len(a.action.layers)==1 and len(a.action.layers[0].strips)==1
        curves={(c.data_path,c.array_index):c for c in a.action.layers[0].strips[0].channelbag(a.action_slot).fcurves}
        track=[]
        last=None
        for f in range(1,5761):
            pos,rot=[[curves[k,i].evaluate(f) for i in range(3)] for k in ('location','rotation_euler')]
            q=(Matrix.Rotation(-np.pi/2,3,'X') @ Euler(rot).to_matrix()).to_quaternion()
            if f in (1,529,1394,2324,2689,2839,4321,5041,5759,5760):
                sc.frame_set(f)
                expected=Matrix.LocRotScale(Vector(pos),Euler(rot),Vector((1,1,1)))
                assert np.allclose(cam.matrix_world,expected,atol=.00004),f
            if last and q.dot(last)<0:q.negate()
            last=q
            track.append([pos[0],pos[2],-pos[1],q.x,q.y,q.z,q.w])
        np.save(CACHE/'camera.npy',np.asarray(track,'<f4'))
        return
    from collections import Counter
    if source=='Stadium.blend':
        changes=[]
        for name in STADIUM:
            obj,=[o for o in sc.objects if o.instance_collection and o.instance_collection.name==name]
            path=Path(bpy.path.abspath(obj.instance_collection.library.filepath)).resolve()
            changes.append([str(path),name,[list(row) for row in obj.matrix_world]])
        (CACHE/'stadium.json').write_text(json.dumps(changes))
        return
    assert source=='Campus.blend'
    for path,name,matrix in read(CACHE/'stadium.json'):
        if name.startswith('Hill '):
            o,=[a for a in sc.objects if a.instance_collection and a.instance_collection.name==name]
        else:
            o=bpy.data.objects.new(name,None)
            sc.collection.objects.link(o)
            o.instance_type='COLLECTION'
        with bpy.data.libraries.load(path,link=True) as (src,lib):
            assert name in src.collections,name
            lib.collections=[name]
        o.instance_collection=lib.collections[0]
        o.matrix_world=Matrix(matrix)
    bpy.context.view_layer.update()
    meshes={}
    records=[]
    trees=[]
    layers={}
    ground=read(HERE/'site.json')['ground']
    lettering={}
    text_sources=Counter()
    text_meshes=Counter()
    def attr(items,key,count,dtype):
        arr=np.empty(len(items)*count,dtype)
        items.foreach_get(key,arr)
        return arr.reshape(-1,count)
    for inst in bpy.context.evaluated_depsgraph_get().object_instances:
        o=inst.object
        original=o.original
        is_font=original.type=='FONT'
        # Blender exposes both the source FONT and its evaluated MESH
        # at each placement. Export just the latter and reconcile both.
        if is_font:
            key=(original.as_pointer(),tuple(tuple(row) for row in inst.matrix_world))
            if o.type=='FONT':
                text_sources[key]+=1
                continue
            assert o.type=='MESH' and len(o.data.loop_triangles),original.name
            text_meshes[key]+=1
        if o.type!='MESH':continue
        layer=inst.parent.instance_collection.name if inst.parent else 'local'
        if o.name.startswith('Canopy candidate'):
            trees.append([*inst.matrix_world.translation,inst.matrix_world.to_scale().z])
            continue
        mesh=o.data
        uid=mesh.as_pointer()
        if is_font:
            lettering[uid]=original.data.body
        if uid not in meshes:
            key=len(meshes)
            meshes[uid]=key
            xyz=attr(mesh.vertices,'co',3,np.float32)
            faces=attr(mesh.loop_triangles,'vertices',3,np.int32)
            slots=attr(mesh.loop_triangles,'material_index',1,np.int32).flatten()
            mats=[(m.name,swatch(m)) for m in mesh.materials if m]
            if not mats:mats=[('Ivory',[.55,.5,.42])]
            assert not len(slots) or max(slots)<len(mats)
            np.savez(CACHE/f'm{key}.npz',v=xyz,f=faces,s=slots)
            records.append([original.data.name if is_font else mesh.name,mats,len(faces)])
        layers.setdefault(layer,[]).append([meshes[uid],o.name,np.array(inst.matrix_world).tolist()])
    assert set(ground)<=layers.keys() and trees
    assert text_sources==text_meshes and all(v==1 for v in text_meshes.values())
    fonts={meshes[uid]:body for uid,body in lettering.items()}
    (CACHE/'layout.json').write_text(json.dumps(dict(layers=layers,trees=trees,meshes=records,ground=ground,fonts=fonts)))

def main():
    import argparse, subprocess
    from tempfile import TemporaryDirectory
    sys.path.insert(0,str(HERE.parent))
    from portable import blender, snapshot, install
    parser=argparse.ArgumentParser(description="Regenerate the interactive campus from the portable scenes.")
    parser.add_argument('--output',type=Path,default=HERE/'public')
    args=parser.parse_args()
    inputs={r['file']:r['sha256'] for r in read(MODELS/'manifest.json')['files'] if not r['file'].startswith('cart/')}
    def fingerprint():
        libraries={f.relative_to(MODELS).as_posix() for f in (MODELS/'libraries').rglob('*.blend')}
        return snapshot(inputs.keys() | libraries)
    before=fingerprint()
    with TemporaryDirectory() as folder:
        cache=Path(folder)
        for scene in ('Chapel Walk.blend','Stadium.blend','Campus.blend'):
            blender(scene,__file__,cache)
        origins=read(HERE/'site.json')['sources']
        edits={name:sha for name,sha in before.items() if sha!=inputs.get(name)}
        if edits:
            origins['portableEdits']=edits
        (cache/'sources.json').write_text(json.dumps(origins))
        for script in ('signs.py','pack.py'):
            subprocess.run([sys.executable,HERE/script,cache],check=True)
        if fingerprint()!=before:
            raise ValueError('Model files changed during export. Rerun with stable inputs.')
        install(cache/'public',args.output)

if __name__=='__main__':
    if 'bpy' in sys.modules:collect()
    else:main()
