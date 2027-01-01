"""Exterior door studies in metres. Positions are estimates, not access data."""
from pathlib import Path
import csv
from math import cos, sin, pi, radians
import numpy as np
from grounds import Site, trim, stone, iron, glass, brick, buff_brick, color

OLIN = '386125787'


def entries():
    with Path(__file__).with_suffix('.csv').open(newline='') as f:
        for key, aspect, design, x, y, angle, depth in list(csv.reader(f))[1:]:
            yield key, aspect, design, float(x), float(y), radians(float(angle)), float(depth)


def olin_window(label, mat):
    # Replace the two ground-level paired sashes, including both sets of
    # stiles, rails, sills and lintels. Keep the higher lights and cornices.
    if not label.startswith('Olin / return ') or not 4.7 < mat[2,3] < 6.65:
        return False
    x, y = mat[:2,3]
    return min(np.hypot(x-u,y-v) for u,v in
               [(-314.38954,100.97789),(-306.36234,86.86888)]) < 1.6


def surface(site, terrain, across, away):
    """Interpolate on the actual triangles on both sides of a tile seam."""
    values = np.full(across.shape,-np.inf)
    for xyz, f in terrain.values():
        if (np.abs(xyz[:,:2]-site.origin[:2]).min(0)>7).any():
            continue
        p = site.local(xyz)
        ids = np.max(np.abs(p[:,:2]),1)<7
        for a,b,c in p[f[ids[f].any(1)]]:
            u,v = b-a,c-a
            det = u[0]*v[1]-u[1]*v[0]
            if abs(det)<1e-9: continue
            dx,dy = across-a[0],away-a[1]
            s,t = (dx*v[1]-dy*v[0])/det,(dy*u[0]-dx*u[1])/det
            mask = (s>=-1e-6)&(t>=-1e-6)&(s+t<=1.000001)
            values[mask] = np.maximum(values[mask],a[2]+s[mask]*u[2]+t[mask]*v[2])
    return values


def landing(site, terrain, half, length, design, base=None):
    # Short flat sill, then a graded apron. Its toe follows the verge across
    # the whole width. Closed foundations can remove grade behind the sill.
    x,y = np.meshgrid(np.linspace(-half,half,11),np.linspace(.14,length,19))
    if base is None:
        z = surface(site,terrain,x,y)
        assert np.isfinite(z[5:]).all(), (site.origin, 'missing approach')
        threshold = max(z[:4].max(), z[4].mean()) + .032
        z = np.maximum(z+.018, threshold + (z[-1]+.018-threshold)*
                       np.clip((y-.42)/(length-.42),0,1))
    else:
        threshold = base+.028
        z = threshold-.008*y
    site.origin[2] = threshold
    z -= threshold
    x[0,:],y[0,:],z[0,:] = x[0,:],-.05,0
    pts = np.stack([x,y,z],axis=2)
    for i in range(len(y)-1):
        for j in range(len(x[0])-1):
            col = stone if i<3 or j in (0,9) else 'cfc4af'
            if design=='olin' and (i in (4,15) or j in (1,8)):col=brick
            site.face(col,pts[i,j],pts[i,j+1],pts[i+1,j+1],pts[i+1,j])
    for edge in (pts[:,0],pts[:,-1],pts[-1]):
        for p,q in zip(edge,edge[1:]):
            site.face(stone,p,q,q-[0,0,.46],p-[0,0,.46])


def portal(site, design, width, projection):
    # Positive local Y faces out. Share the same construction at every
    # orientation, using the authored trim depth for the masonry return.
    panel = design in ('panel','porch')
    twin = design in ('pair','olin','hall')
    large = design=='olin'
    service = design=='service'
    paint = 'ede6d4' if panel or large else '414344'
    leaf = '64382b' if panel else '545952' if service else '28383c'
    outer = 1.44 if large or design=='porch' else width/2+.105
    front = max(.035,projection+.028)
    h = 2.12 if not large else 2.28
    top = h+(.44 if large else .31 if twin or design=='porch' else .075)
    def box(col,x,y,z,w,d,r):
        site.rect(col,x,front+y,z+r,w,d,r)
    # Deep jambs close the joint to the wall, including projecting water tables.
    depth = front+.23
    site.rect(iron,0,front-depth/2,top,2*outer,depth,top+.08)
    site.rect(stone,0,front+.056,.037,2*outer+.08,.32,.084)
    for sign in [-1,1]:
        box(paint,sign*(outer-.048),.052,.038,.105,.126,top-.04)
        if large:
            box(glass,sign*1.158,.026,.21,.34,.044,h-.2)
            for r in [.24,1.19,h-.06]:box(paint,sign*1.158,.065,r,.37,.067,.046)
            box(trim,sign*.947,.051,.037,.082,.105,h)
        if design=='porch':
            box(trim,sign*.56,.052,.02,.135,.126,top)
            box(glass,sign*.98,.071,.34,.68,.066,h-.34)
            box(paint,sign*.98,.063,.047,.69,.12,.29)
            for r in [.8,1.23,1.66,2.07]:
                box(paint,sign*.98,.103,r,.69,.042,.032)
            box(paint,sign*.98,.103,.34,.033,.042,h-.34)
    for i in range(2 if twin else 1):
        w=width/(2 if twin else 1)
        a=(i-.5)*w if twin else 0
        edge=1 if i==0 else -1
        box(leaf,a,.044,.04,w-.014,.079,h-.05)
        if not service:
            box(glass,a,.089,.81 if panel else .31,w-.17,.017,h-(.94 if panel else .44))
            box('738889',a,.1,h-.235,w-.18,.009,.077)
            if panel or large:
                box(paint,a,.11,1.51,w-.14,.02,.032)
                box(paint,a,.11,.82,.025,.022,h-.94)
            if panel:
                for s in [-1,1]:box('824c38',a+s*w*.205,.091,.17,w*.33,.032,.53)
        else:
            box(iron,a,.092,1.26,.316,.026,.572)
            box(glass,a,.11,1.294,.257,.02,.501)
        box('ac9268' if panel else '848888',a,.088,.059,w-.07,.02,.12)
        grip=a+edge*(w/2-.135)
        for r in [.91,1.23]:box(iron,grip,.137,r,.042,.103,.035)
        box('d7b474' if panel else 'c6c3ae',grip,.18,.91,.036,.038,.355)
    if twin:
        box(iron,0,.058,.04,.035,.049,h-.04)
    if twin or design=='porch':
        box(glass,0,.044,h,2*outer-.15,.046,top-h)
        for u in [-.33,0,.33]:box(paint,2*outer*u,.085,h,.041,.055,top-h)
    for z in [h-.035,top-.046]:box(paint,0,.082,z,2*outer,.09,.058)
    box(iron,0,.14,top+.005,2*outer+.29,.45,.045)
    box(stone if large or panel else '667273',0,.126,top+.052,2*outer+.33,.48,.103)
    if large:
        for s in [-1,1]:
            box(stone,s*1.54,.01,0,.202,.31,top+.14)
            box(trim,s*1.54,.065,top-.11,.265,.357,.142)
        box(trim,0,.15,top+.154,3.52,.52,.108)
    if panel:
        # Stepped head and painted corner blocks at residential entrances.
        for sign in (-1,1):
            box(trim,sign*(outer-.048),.079,.031,.155,.18,.21)
            box(trim,sign*(outer-.048),.079,top-.135,.153,.16,.121)
        box('f8f3e8',0,.126,top+.15,2*outer+.39,.51,.044)
    if design=='hall':
        for sign in (-1,1):
            box(stone,sign*(outer+.063),-.056,.032,.142,.38,top+.033)
    # Shielded downlight above the closed leaf.
    box('f4e6ba',0,.247,top-.021,.46,.08,.025)


def burke_wall(label,v,f,c,mat):
    """Open the upper west return between Burke and the teaching wing."""
    import eisner_fit as e
    # Only shorten the plaster/masonry box. Keep the lower plinth and
    # continuous roof edge intact. The cut closes on the new sill wall.
    wall = np.isclose(v[:,2],-35.051) | np.isclose(v[:,2],-27.84)
    wall &= np.isclose(v[:,1],0) | np.isclose(v[:,1],.412)
    assert wall.sum()==8 and wall[f].all(1).sum()==12
    c=c.copy()
    c[wall[f].all(1)]=color(buff_brick)
    if label=='Retained wing.005':
        u,n=e.uv(*mat[:2,3])
        assert abs(u+1.86)<.001 and abs(n-65.965)<.001 and abs(mat[1,0]+e.c)<.001
        v=v.copy()
        end=wall & (v[:,0]>0)
        assert np.allclose(v[end,0],13.755)
        v[end,0]=n-57.90
    return v,c


def burke_entry(site,terrain):
    """College Street level. Positive x is toward Burke, y is out to Doane."""
    import eisner_fit as e
    u,v=e.uv(*site.origin[:2])
    assert abs(u-.888)<.001 and abs(v-55.122)<.001
    site.origin[2]=e.high+.032
    south,north=52.21-v,57.90-v
    span,mid,depth=north-south,(north+south)/2,u+1.86
    # The backing, underside and side reveals belong to the building.
    shell=Site(site.model,'blockEisnerWest',*site.origin,e.angle+pi/2)
    b=shell.rect
    b(buff_brick,mid,depth-.206,-.15,span,.412,site.origin[2]-(-35.048)-.15)
    b(stone,mid,depth/2,-.022,span,depth,.15)
    b(iron,mid,-.225,2.70,span,.17,2.85)
    b(buff_brick,mid,-.16,3.95,span,.32,1.25)
    for edge in (south+.14,north-.14):
        b(buff_brick,edge,depth/2,3.94,.28,depth,4.06)
    b(buff_brick,south+.14,(depth+u+5)/2,3.925,.28,3.14,4.1)
    b(stone,south+.14,(depth+u+5)/2,3.979,.294,3.14,.054)
    b('c7c1b3',mid,depth/2,3.91,span,depth,.11)
    b('bdb7a6',mid,.05,2.76,span,.28,.113)
    # A single dark flush panel on the south return is visible in the photo.
    b('514f47',south+.297,1.36,2.27,.035,.96,2.3)
    b('a19884',south+.324,1.76,1.1,.026,.061,.231)
    shell.save()

    metal='bcbab0'
    b=site.rect
    b('8c8b83',mid,.05,.021,span-.56,.29,.055)
    # Two outward-opening 0.92 m leaves flank the fixed centre light.
    # Keep all of the mullions resident at every streaming distance.
    for x,w in [(0,1.35),(-1.135,.92),(1.135,.92),
                ((south+.28-1.595)/2,-south-.28-1.595),
                ((north-.28+1.595)/2,north-.28-1.595)]:
        moving=abs(x)==1.135
        b(glass,x,-.044,2.65,w,.048,2.66)
        for side in [-1,1]:
            b(metal,x+side*(w/2-.027),.007,2.65,.054,.117,2.65)
        for h,t in [(.135,.118),(.913,.043),(2.653,.097)]:
            b(metal,x,.013,h,w,.106,t)
        if moving:
            b(metal,x,.038,.285,w-.1,.079,.245)
            for edge in [-1,1]:
                b('e1dfd4',x+edge*.389,.031,2.585,.054,.082,2.37)
            b(metal,x,.048,2.562,w-.1,.052,.071)
            b(metal,x,0,2.56,.032,.084,2.43)
            grip=x-np.sign(x)*.345
            for z in [.885,1.24]:b(iron,grip,.117,z,.036,.20,.035)
            b('e2ddd0',grip,.206,1.257,.043,.043,.39)
        else:
            b(metal,x,0,2.59,.044,.092,2.5)

    # The first 2.748 m sit on the structural slab inside the terrain cut.
    # The outer apron reaches both tiles and tapers down to the verge.
    half,length=2.49,12.
    across=np.linspace(-half,half,25)
    station=np.array([-.08,0,1.37,depth,3.25,4.5,6.,7.5,9.,10.5,length])
    x,y=np.meshgrid(across,station)
    z=-.0015*np.maximum(y,0)
    sample=Site(None,'',*(np.array([0.,6.,0.])@site.axes+site.origin),e.angle+pi/2)
    ground=surface(sample,terrain,x,y-6.)
    assert np.isfinite(ground[4:]).all()
    z[4:]=np.maximum(ground[4:]+.016,
        z[3]+(ground[-1]+.016-z[3])*(y[4:]-depth)/(length-depth))
    p=np.stack([x,y,z],axis=2)
    for i in range(len(station)-1):
        for j in range(len(across)-1):
            mat=stone if j in (0,23) else '87837e' if i%2 else '8c8781'
            site.face(mat,p[i,j],p[i,j+1],p[i+1,j+1],p[i+1,j])
    for edge in (p[:,0],p[:,-1],p[-1]):
        for a,t in zip(edge,edge[1:]):site.face(stone,a,t,t-[0,0,.26],a-[0,0,.26])
    # Low border clear of the door panels, leading into the south return.
    b(stone,-2.636,8.36,.366,.26,5.,.72)
    b('dfd9c7',-2.636,8.36,.423,.287,5.04,.057)
    return 3.19,half,length


def install(model,terrain,rows):
    # One web draw per spatial cell. Every door is present at all quality levels.
    groups={}
    records=[]
    for key,aspect,design,x,y,a,depth in rows:
        site=Site(model,'Doors',x,y,0.,a-pi/2)
        if design=='burke':
            width,half,length=burke_entry(site,terrain)
        else:
            width={'olin':1.8,'pair':1.72,'hall':1.74,'glass':.99,'panel':.96,
                   'porch':.96,'narrow':.884,'service':1.02}[design]
            half=1.76 if design=='olin' else 1.51 if design=='porch' else width/2+.29
            length=3.85 if design=='olin' and aspect=='side' else 2.46
            # The eastern shed door shares the raised Facilities loading apron.
            base=-31.81 if key=='services' or (key,aspect)==('shed74','east') else None
            landing(site,terrain,half,length,design,base)
            portal(site,design,width,depth)
        k=(int(x//150),int(y//150))
        target=groups.setdefault(k,Site(model,'Doors'+str(len(groups)),0.,0.,0.))
        verts,faces,colors=site.parts['']
        v,f,c=target.parts.setdefault('',([],[],[]))
        f.extend((np.asarray(faces)+len(v)).tolist())
        v.extend(np.asarray(verts)@site.axes+site.origin)
        c.extend(colors)
        records.append(dict(id=key,aspect=aspect,x=x,z=-y,floor=round(float(site.origin[2]),4),
                            view=8.8 if design=='burke' else 6.3 if design=='olin' else 4.8,half=half,
                            dx=round(cos(a),7),dz=round(-sin(a),7),width=width,length=length,group=target.name))
    for part in groups.values():part.save()
    return records
