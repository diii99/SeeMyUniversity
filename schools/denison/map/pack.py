"""Pack the Blender extraction and coverage masks. No aerial photography is included."""
from collections import defaultdict
from functools import lru_cache
import json,shutil,sys
from pathlib import Path
import numpy as np
from PIL import Image
from glb import Model
import passages
import grounds
import gateways
import entrances
from signs import placement, shepardson_letters

HERE=Path(__file__).resolve().parent
CACHE=Path(sys.argv[1])
PUBLIC=CACHE/'public'
PUBLIC.mkdir(exist_ok=True)
layout=json.loads((CACHE/'layout.json').read_bytes())
model=Model()
data={'ground':{},'detail':[],'sources':json.loads((CACHE/'sources.json').read_bytes())}
trees=np.array(layout['trees'])
base,extra=defaultdict(list),defaultdict(list)
def finish(name):
    # The opaque vertex alpha byte is decoded in finishes.js before lighting.
    if name=='Doane / masonry':return 250
    if name=='Doane / rough':return 249
    name=name.lower()
    if any(k in name for k in ('brick','running bond','flemish','painted bond')):return 254
    if any(k in name for k in ('glazing','low iron','clear laminated','insulated glass',' / window','atrium glass')):return 253
    if 'slate' in name or 'shingle' in name:return 252
    if any(k in name for k in ('limestone','sandstone','ashlar','bedford','buff stone')):return 251
    return 255

@lru_cache(maxsize=None)
def mesh(i):
    with np.load(CACHE/f'm{i}.npz') as raw:
        v,f,s=raw['v'],raw['f'],raw['s']
    # Retain the colors from the authored linear material swatches.
    colors=np.array([c for name,c in layout['meshes'][i][1]])
    for name,c in layout['meshes'][i][1]:
        if name in ('Doane / masonry','Doane / rough') and c[1]<.15:
            raise ValueError('Stale Knobel swatches. Run map/extract.py first.')
    colors=np.clip(colors*255+.5,0,255).astype('u1')
    tags=[finish(name) for name,_ in layout['meshes'][i][1]]
    c=np.column_stack([colors,np.asarray(tags,'u1')])[s]
    body=layout['fonts'].get(str(i))
    if body=='SHEPARDSON HALL':
        return shepardson_letters(v,f,c,body)
    return v,f,c

def terrain(name,xyz,f):
    key='land'+str(len(data['ground']))
    mask,x,y=layout['ground'][name]
    data['ground'][key]=[x,y,name]
    model.mesh(key,xyz,f)
    # The site's red and green coverage channels distinguish footways and roads.
    im=Image.open(HERE.parent/'blender/masks'/mask).convert('RGB')
    # A zero *coverage mask* means no paved paths. No image registration is involved.
    assert im.size==(2048,2048) and (name=='Hill 1_-1' or im.getbbox())
    r,g,b=np.array(im).astype('f4').transpose(2,0,1)
    field=np.empty((*b.shape,3),dtype='f4')
    field[:]=[154,176,107]
    palette=[[91,93,94],[171,85,57],[91,150,84],[70,133,170],[207,180,129],[159,57,41],[237,237,226]]
    for k,c in enumerate(palette):
        field[np.abs(b-[30,61,90,122,180,212,245][k])<15]=c
    for coverage,c in [(r,[198,148,106]),(g,[101,102,95]),(np.minimum(r,g),[219,205,173])]:
        w=np.clip((coverage-50)/170,0,1)[:,:,None]
        field=field*(1-w)+np.array(c,dtype='f4')*w
    # Soften ground contact under the measured canopy candidates.
    scale=im.width/300
    if name=='Hill -1_0':
        # Vehicle aprons on the graded mesh, aligned with the two open bays.
        row,col=np.ogrid[:im.height,:im.width]
        east=col/scale+x+208.35
        north=300+y-row/scale-20
        u=east*np.cos(.099)-north*np.sin(.099)
        v=north*np.cos(.099)+east*np.sin(.099)
        for centre in (-40.5,40.5):
            field[(abs(u-centre)<3.08+np.clip(v-29,0,4)*.65)&(v>19)&(v<36)]=[99,99,95]
        field[(abs(u-8.3)<1.34)&(v>27.8)&(v<36.6)]=[212,191,161]
        field[(np.hypot(u-8.3,v-30.2)<2.5)&(v>28)]=[212,191,161]
    gateways.roads(name,field,x,y)
    if name=='Hill -2_0':passages.approaches(field,x,y,scale)
    for east,north,z,h in trees:
        a,d=(east-x)*scale,(300+y-north)*scale
        radius=min(h,21)*.43*scale
        i,j=max(0,int(a-radius)),max(0,int(d-radius))
        k,l=min(im.width,int(a+radius+1)),min(im.height,int(d+radius+1))
        if k<=i or l<=j:continue
        delta=((np.arange(i,k)-a)**2+(np.arange(j,l)[:,None]-d)**2)/radius**2
        field[j:l,i:k]*=(1-.46*np.maximum(0,1-delta)**2)[:,:,None]
    Image.fromarray(field.astype('u1')).resize((1536,1536),Image.Resampling.LANCZOS).save(PUBLIC/(key+'.webp'),quality=90)

def add(bucket,xyz,f,c):
    if not len(f):return
    # Weld by position and palette together so adjacent window frames keep their color.
    packed=(c[:,0].astype('i8')<<16)+(c[:,1].astype('i8')<<8)+c[:,2]
    packed+=c[:,3].astype('i8')<<24
    ids,indices=np.unique((f.astype('i8')<<32)+packed[:,None],return_inverse=True)
    p=xyz[ids>>32].round(4)
    colors=np.column_stack([(ids>>16)&255,(ids>>8)&255,ids&255,(ids>>24)&255]).astype('u1')
    bucket.append((p,indices.reshape(-1,3).astype('i4'),colors))

def combined(pieces):
    points,faces,colors=zip(*pieces)
    offsets=np.cumsum([0]+[len(p) for p in points])
    return np.concatenate(points),np.concatenate([f+offsets[i] for i,f in enumerate(faces)]),np.concatenate(colors)

def build():
    land={}
    doors=list(entrances.entries())
    omitted=0
    frame=np.array(next(t for i,n,t in layout['layers']['Huffman'] if n.startswith('Huffman')))
    signage=[]
    picnic_count=0
    west_returns=0
    add(base[(-6,0)],*passages.smith_terrace())
    for name,items in layout['layers'].items():
        for i,label,transform in items:
            if not layout['meshes'][i][2]:continue
            v,f,c=mesh(i)
            mat=placement(name,label,transform)
            if name=='Eisner' and label in ('Retained wing.005','Retained wing.006','Retained wing.007'):
                v,c=entrances.burke_wall(label,v,f,c,mat)
                west_returns+=1
            if name=='West court' and label.startswith('West court / paving'):
                v,f,c=passages.landing_access(v,f,c)
            if name=='West court' and layout['meshes'][i][0]=='Courtyard redwood picnic table':
                mat=passages.picnic_transform(picnic_count)
                picnic_count+=1
            if name=='Olin science exterior' and entrances.olin_window(label,mat):
                omitted+=1
                continue
            if name=='Huffman':
                part=gateways.dining_part(label,mat,v,f,c,frame)
                if part is None:continue
                mat,v,f,c=part
            if name=='Forecourt' and label=='Halyard':
                # Estimated fit in rope-local metres. Keep the cleat fixed and
                # seat the upper end inside the cap, against the cloth edge.
                v=v.copy()
                v[v[:,2]<0,1:]-=(.0116,.075)
            xyz=v@mat[:3,:3].T+mat[:3,3]
            if label.startswith('USGS ground'):
                land[name]=(xyz,f)
                continue
            if layout['meshes'][i][0].startswith('Northern red oak'):
                # Three detailed oaks use a separate library and no generic candidate.
                h=np.ptp(xyz[:,2])
                layout['trees'].append([*mat[:2,3].tolist(),float(xyz[:,2].min()),float(h)])
                continue
            if name in ('Smith','Curtis Dining','West court'):
                xyz,f,c=passages.cut(name,xyz,f,c)
                if not len(f):continue
            p=xyz[f]
            edges=p[:,1:]-p[:,:1]
            area=np.linalg.norm(np.cross(edges[:,0],edges[:,1]),axis=1)/2
            # Separate near details from large continuous surfaces. Use centroid
            # partitioning only for streaming, never for placement.
            cell=tuple(np.floor(xyz.mean(0)[:2]/90).astype(int))
            large=(area>=.12)|(np.max(np.abs(edges),axis=(1,2))>2.1)
            # Thin type loses strokes and counters if filtered by triangle area.
            # Preserve complete converted signs and custom-built channel letters too.
            kind=layout['meshes'][i][0]
            body=layout['fonts'].get(str(i))
            if body or kind.isupper() or kind.startswith(('Mitchell / name ', 'Mitchell / desk letter ',
                                        'Silverstein / letters','University wordmark','Livingston / inscription',
                                        'Frieze','Inscription','Hall inscription','Taylor / letters')):
                large[:]=True
                signage.append([name,body or (kind if kind.isupper() else label),len(f),xyz.mean(0).round(3).tolist()])
            if name=='Chapel Walk bridge':large[:]=True
            fine=(area>.0012)&~large
            # Small faces carry the stars, folds and collars of Slayter's flagstaff.
            if name=='Forecourt' and kind.startswith(('Folded cloth','Flagstaff','Halyard')):
                fine=~large
            if 'Swasey'==name or any(k in label.lower() for k in ('lamp','lantern','bollard','light post')):fine=~large
            if large.any():add(base[cell],xyz,f[large],c[large])
            if fine.any():add(extra[cell],xyz,f[fine],c[fine])
    assert picnic_count==len(passages.TABLES)
    assert west_returns==3
    data['signage']=signage
    data['northTrees'],north=grounds.build(model,land)
    gateways.install(model,land,frame)
    assert omitted==32 and sum(r[0]==entrances.OLIN for r in doors)==2
    for name,(xyz,f) in land.items():
        terrain(name,xyz,f)
    for i,(cell,group) in enumerate(sorted(base.items())):
        model.mesh('block'+str(i),*combined(group))
    data['doors']=entrances.install(model,{**land,'NorthGround':north},doors)
    model.save(PUBLIC/'campus.glb.gz')
    print('Base',len(model.binary),len(base),flush=True)
    for i,(cell,group) in enumerate(sorted(extra.items())):
        xyz,f,c=combined(group)
        key='near'+str(i)
        m=Model()
        m.mesh(key,xyz,f,c)
        m.save(PUBLIC/(key+'.glb.gz'))
        data['detail'].append([key,*xyz[:,:2].min(0).tolist(),*xyz[:,:2].max(0).tolist(),len(f)])
    data['trees']=np.array(layout['trees']).round(3).tolist()
    assert len(data['ground'])==14
    track=np.load(CACHE/'camera.npy')
    assert track.shape==(5760,7) and np.isfinite(track).all()
    (PUBLIC/'tour.bin').write_bytes(track.tobytes())
    data['walkStart']=track[0,:3].tolist()
    shutil.copyfile(HERE.parent/'landmark/public/sky.webp',PUBLIC/'sky.webp')
    shutil.copyfile(HERE.parent/'landmark/public/field.webp',PUBLIC/'field.webp')
    shutil.copyfile(HERE.parent/'landmark/public/brick.webp',PUBLIC/'brick.webp')
    shutil.copyfile(HERE.parent/'landmark/public/joints.webp',PUBLIC/'joints.webp')
    data['places']=json.loads((HERE/'site.json').read_bytes())['places']
    (PUBLIC/'map.json').write_text(json.dumps(data,separators=(',',':')))
    print('Detail',len(data['detail']),sum(r[-1] for r in data['detail']),len(data['trees']))
    print('Bytes',sum(p.stat().st_size for p in PUBLIC.iterdir()))
if __name__=='__main__':build()




