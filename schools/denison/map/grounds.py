"""Web-only additions, local east/north/up metres. See MAP-SOURCES.md."""
from functools import lru_cache
from math import atan2, cos, sin, pi, hypot, ceil
import numpy as np
import shapely as sh
from shapely import affinity
from matplotlib.textpath import TextPath
from matplotlib.font_manager import FontProperties

stone, trim, iron, brick = 'c4b8a4', 'ede4cd', '333939', '9a5240'
glass, white, red, turf = '34495b', 'f9f9ee', 'b21c32', '50804a'
gate_brick, buff_brick = '985342', 'd8bb95'


@lru_cache(None)
def color(hexcode):
    rgb = np.frombuffer(bytes.fromhex(hexcode), dtype=np.uint8) / 255
    finish={brick:254,glass:253,stone:251,buff_brick:250,gate_brick:248}.get(hexcode,255)
    return [*np.rint(255 * ((rgb + .055) / 1.055)**2.4).astype(int), finish]


@lru_cache(None)
def words(text, width, height, serif=False):
    font=FontProperties(family='DejaVu Serif') if serif else FontProperties(family='DejaVu Sans',weight='bold')
    path = TextPath((0, 0), text, prop=font)
    shape = sh.Polygon()
    for p in path.to_polygons():
        shape ^= sh.Polygon(p).buffer(0)
    a, b, c, d = shape.bounds
    return affinity.scale(affinity.translate(shape, -(a+c)/2, -(b+d)/2),
                          width/(c-a), height/(d-b), origin=(0, 0))


class Site:
    def __init__(self, model, name, x, y, z, angle=0):
        self.model, self.name = model, name
        self.origin = np.array([x, y, z])
        self.axes = np.array([[cos(angle), sin(angle), 0], [-sin(angle), cos(angle), 0], [0, 0, 1]])
        self.parts = {}

    def local(self, points):
        return (points-self.origin) @ self.axes.T

    def face(self, col, *points):
        v, f, colors = self.parts.setdefault('MeshNet' if col == 'net' else '', ([], [], []))
        for i in range(2, len(points)):
            f.append([len(v), len(v)+i-1, len(v)+i])
        v.extend(points)
        colors.extend([color(iron if col == 'net' else col)]*len(points))

    def save(self):
        for suffix, (v, f, colors) in self.parts.items():
            xyz = np.asarray(v) @ self.axes + self.origin
            self.model.mesh(self.name+suffix, xyz, np.asarray(f), np.asarray(colors))

    def slab(self, col, ring, z, h=0):
        top = [(x,y,z) for x,y in ring]
        self.face(col, *top)
        if h:
            bottom = [(x,y,z-h) for x,y in ring]
            self.face(col, *bottom[::-1])
            for i in range(len(ring)):
                self.face(col, bottom[i-1], bottom[i], top[i], top[i-1])

    def rect(self, col, x, y, z, w, d, h=0, a=0):
        self.slab(col, [(x+i*w*cos(a)/2-j*d*sin(a)/2,y+i*w*sin(a)/2+j*d*cos(a)/2)
                        for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]], z, h)

    def line(self, col, p, q, width, z, h=0):
        x,y = p
        u,v = q
        self.rect(col,(x+u)/2,(y+v)/2,z,hypot(x-u,y-v),width,h,atan2(v-y,u-x))

    def fence(self, p, q, height, cap=iron, bottom=0, pitch=3):
        n = ceil(hypot(p[0]-q[0],p[1]-q[1])/pitch)
        top = height+bottom
        self.face('net',(*p,bottom),(*q,bottom),(*q,top),(*p,top))
        self.line(cap,p,q,.074,top+.025,.068)
        self.line(iron,p,q,.04,bottom+.06,.04)
        for x,y in np.linspace(p,q,n+1):
            self.rect(iron,x,y,top+.054,.095,.095,height+.08)

    def paint(self, shape, col, transform):
        for tri in sh.get_parts(sh.constrained_delaunay_triangles(shape)):
            self.face(col, *[transform(x,y) for x,y in list(tri.exterior.coords)[:3][::-1]])

    def lamp(self, x, y, h, width=4):
        self.rect('8f979c',x,y,h,.29,.29,h+1)
        self.rect(iron,x,y,h,width,.22,1.44)
        for i in range(6):
            for s in (-1,1):
                self.rect(white,x+width*(i-2.5)/6,y,h-.155 if s==1 else h-.85,width*.133,.44,.48)


def morgan_court(model, terrain):
    # Match the evaluated tops of the 16 x 14 sloping panels in art/morgan.py.
    # The planter stays on its own horizontal footing above this plane.
    court = Site(model,'MorganCourtBed',-154,14.7,0,-.099)
    west,east,south,north = 11.89,32.0778,-13.717,3.737
    def paving(x):
        return -3.43258 - .042*(x-west)
    xyz,faces = terrain['Hill 0_0']
    x,y,_ = court.local(xyz).T
    # Include the outside vertices of every triangle crossing a slab edge.
    # Blend back into the measured verge without moving the tile boundary.
    touch = ((x[faces].max(1)>=west) & (x[faces].min(1)<=east) &
             (y[faces].max(1)>=south) & (y[faces].min(1)<=north))
    distance = np.hypot(x-np.clip(x,west,east),y-np.clip(y,south,north))
    weight = np.clip(1-distance/4,0,1)
    weight[faces[touch]] = 1
    assert np.all(xyz[weight>0,0]>-150)
    xyz[:,2] += weight*(paving(x)-.024-xyz[:,2])
    # Carry the walking surface across the 4 mm gaps between individual tiles.
    court.face('84786b',*((u,v,paving(u)-.005) for u,v in
                          [(west,south),(east,south),(east,north),(west,north)]))
    court.save()


def common(model):
    # Layout in the local frame of Slayter. Positive Y faces the drive.
    m = Site(model,'Common',-208.35,20,1.12,-.099)
    box = m.rect
    box('839956',0,2,0,93,35.6,.49)
    box('829452',0,-17.275,0,76,2.95,.31)
    box('bca58c',0,-18,.012,13,9,.19)
    box(stone,-44,0,.012,17,2.6,.18)
    # The two upper Morgan doors are 7 m apart. Stop at the facade and
    # meet both canopies with a shared landing and two links to the path.
    box(stone,40.25,0,.012,9.5,2.6,.18)
    box(stone,42.9625,-8.32,.012,4.075,2.6,.18)
    box(stone,46.75,-4.45,.012,3.5,11.5,.18)
    for y in [-9.92,1.12]:
        box(brick,46.75,y,.015,3.5,.22,.02)
    for s in (-1,1):
        m.line('d9cbae',(s*34,-4),(s*40,-17),1.85,.014,.16)
        m.line('d9cbae',(s*40,-17),(s*40,0),1.85,.014,.16)
    m.line(stone,(31,9),(31,19.6),1.92,.016,.16)
    for x in [-10,-6,-2,2,6,10]:
        y=18.94-.007*x*x
        box(trim,x,y,.5,1.95,.53,.12)
        for s in [-1,1]:box(stone,x+s*.68,y,.38,.21,.41,.39)
    # Diamond-cut lawn, herringbone-toned perimeter, limestone borders.
    def ellipse(t,r=0):
        return (34.2+r)*cos(t),(15.85+r)*sin(t)
    angles = np.linspace(0,2*pi,145)
    lawn = sh.Polygon([ellipse(a) for a in angles])
    for i in range(-10,10):
        for j in range(-10,10):
            x,y=(i-j)*2.45,(i+j)*2.45
            patch=sh.Polygon([(x-2.45,y),(x,y-2.45),(x+2.45,y),(x,y+2.45)])
            if lawn.intersects(patch):
                m.paint(lawn & patch, ['679044','70984b','759e50','6b9649'][2*(i%2)+j%2],
                        lambda u,v:(u,v,.024))
    for i,(a,b) in enumerate(zip(angles,angles[1:])):
        for r,s,c in [(0,.22,trim),(.22,2.53,['b67457','b9775c','ad6a52'][i%3]),(2.53,2.83,stone)]:
            m.slab(c,[ellipse(a,r),ellipse(a,s),ellipse(b,s),ellipse(b,r)],.036,.035)
        if 5<=i<67 and not 10<=i<=14 or 79<=i<137 and not 103<=i<=112:
            x,y=ellipse(a,2.72)
            if i%2==0:
                box(iron,x,y,1.06,.075,.075,1.04)
            for h in (.51,1.04):
                m.line(iron,(x,y),ellipse(b,2.72),.047,h,.044)
    for a,b in [(.32,1.19),(1.95,2.82),(3.61,4.41),(5.01,5.81)]:
        curve=np.linspace(a,b,10)
        for i,t in enumerate(curve):
            x,y=ellipse(t,2.65)
            box(trim,x,y,3.28,.16,.16,3.28)
            if i:
                for r in [1.48,2.65]:
                    m.line(trim,ellipse(curve[i-1],r),ellipse(t,r),.13,3.33,.18)
                for u in np.linspace(curve[i-1],t,5,endpoint=False):
                    m.line('927055',ellipse(u,1.2),ellipse(u,2.88),.095,3.43,.12)
            if i%2:
                m.line(stone,ellipse(curve[i-1],2.22),ellipse(t,2.22),.46,.48,.45)
    for x,y in [(-40,6),(-43,11),(-37,12),(-33,16),(-42,17)]:
        for i in range(24):
            def arc(j,r):
                return x+r*cos(j*pi/12),y+r*sin(j*pi/12)
            m.slab(stone,[arc(i,1.57),arc(i,2),arc(i+1,2),arc(i+1,1.57)],.43,.44)
            m.face('65803c',(x,y,.32),(*arc(i,1.58),.32),(*arc(i+1,1.58),.32))
    # Recessed parking floors with open bays and a deeper exposed east end.
    for floor in [-3.67,-7.48,-10.32]:
        box('706f6b',0,11.5,floor,92.8,16.8,.28)
        box('363536',0,6,floor+2.8,92.8,.36,3)
        for x in range(-44,45,3):
            box(trim,x,15,floor+.012,.08,5)
        for x in range(-44,46,6):
            box(stone,x,14,floor+3.5,.47,.5,3.5)
        for s in (-1,1):
            box(stone,46.36*s,11.5,floor+3.6,.36,16.8,3.6)
    box(stone,0,19.61,-.35,93.1,.45,1.08)
    for a,b in [(-46.4,30),(32,46.4)]:
        box(trim,(a+b)/2,19.65,.09,b-a,.62,.2)
    for lo,hi in [(-3.67,-1.43),(-7.48,-4.85),(-10.32,-8.27)]:
        for i in range(31):
            x=-45+3*i
            if (lo==-3.67 and i in (1,2)) or (lo==-10.32 and i in (28,29)):continue
            box(stone,x,19.67,lo+1.01,3,.4,1.19)
            box(trim,x,19.67,lo+1.06,3,.46,.064)
            box(stone,x-1.24,19.67,hi,.53,.48,hi-lo)
            box(stone,x,19.66,lo,3,.44,1.18 if lo==-3.67 else .79)
        box(stone,46.22,19.66,hi,.58,.48,hi-lo)
    # OSM 426349338. Four flights with level landings and continuous rails.
    start=32
    runs=[(2,0)]
    for flight in range(4):
        runs.extend([(.415,1)]*10)
        runs.append((2.2 if flight==3 else 1.4,0))
    x,level=start,0
    for length,rise in runs:
        level-=rise*.187
        box(stone,x-length/2,21.02,level,length,2.45,.34)
        box(trim,x-length+.036,21.02,level+.002,.072,2.45,.036)
        for y in [19.88,22.16]:
            if not rise and ((x==start and y<21) or (x<10 and y>21)):continue
            h=1+rise*.0935
            box(iron,x-length/2,y,level+h,.041,.041,h+.02)
            top=[(u,y+s,z) for u,z,s in [
                (x,level+1+rise*.187,-.033),(x,level+1+rise*.187,.033),
                (x-length,level+1,.033),(x-length,level+1,-.033)]]
            low=[(u,v,z-.058) for u,v,z in top]
            m.face(iron,*top)
            m.face(iron,*low[::-1])
            for i in range(4):
                m.face(iron,top[i-1],low[i-1],low[i],top[i])
        if not rise:
            for y in [20.22,21.8]:
                box(stone,x-length/2,y,level-.3,.35,.35,11+level)
        x-=length
    box(stone,31,19.74,.008,2,.58,.5)
    box(stone,8.3,23.4875,-7.48,2.6,2.485,1)
    # Guard the exposed ends of the landings, leaving the turns open.
    for u in (7.06,31.94):
        z=0 if u>30 else -7.48
        box(iron,u,21.02,z+1,.064,2.28,.063)
        for v in (19.88,21.02,22.16):box(iron,u,v,z+1,.052,.052,1.03)
    for u in (7.06,9.52):
        box(iron,u,23.53,-6.48,.064,2.4,.063)
        box(iron,u,23.48,-6.48,.052,.052,1.03)
        for j in range(9):
            v=24.73+.42*j
            z=-6.48-.116*j
            box(iron,u,v,z,.05,.05,1.15)
            if j<8:
                for dx in (-.032,.032):
                    m.face(iron,(u+dx,v,z),(u+dx,v+.42,z-.116),
                           (u+dx,v+.42,z-.18),(u+dx,v,z-.064))
                for dz in (0,-.064):
                    m.face(iron,(u-.032,v,z+dz),(u+.032,v,z+dz),
                           (u+.032,v+.42,z+dz-.116),(u-.032,v+.42,z+dz-.116))
    for i in range(8):
        box(trim,8.3,24.94+.42*i,-7.48-.116*(i+1),2.6,.42,.55)
    for a,b in [(-46.4,30),(32,46.4)]:
        m.fence((a,19.66),(b,19.66),1.03,bottom=.09,pitch=2.4)
    m.save()
    return m


def piper(model):
    m = Site(model,'Piper',-78.4,151.3,-26.29,-.074)
    box=m.rect
    axis=sh.LineString([(-42,0),(42,0)])
    # Nine lane boundaries on the outer oval.
    for i in range(9):
        r=36.55+i*1.21
        m.paint(axis.buffer(r,quad_segs=56).boundary.buffer(.045),trim,lambda x,y:(x,y,.013))
    for j in range(-10,10):
        box('497c48' if j%2 else '51844c',4.572*(j+.5),0,.02,4.572,48.77)
    for i in range(-10,11):
        box(white,i*4.572,0,.031,.12,48.77)
    for s in (-1,1):
        box(red,s*50.292,0,.021,9.144,48.77)
        box(white,0,s*24.39,.033,110,.19)
        box(white,s*54.86,0,.033,.19,48.9)
        for i in range(-49,50):
            if i%5:
                for y in [6.25,23.92]:
                    box(white,i*.9144,y*s,.033,.087,.69)
        for i in range(-4,5):
            number=str(50-10*abs(i))
            m.paint(words(number,3.2,1.84),white,lambda x,y:(9.144*i-x*s,(16-y)*s,.04))
        word=words('DENISON' if s<0 else 'BIG RED',32,4.5)
        for col,shape,z in [(iron,word.buffer(.17),.035),(white,word,.047)]:
            m.paint(shape,col,lambda x,y:(s*(50.29+y),-s*x,z))
        box('f4bc35',s*55.4,0,3.24,.18,.18,3.5)
        box('f4bc35',s*55.4,0,3.24,.135,5.64,.13)
        for t in (-1,1):
            box('f4bc35',s*55.4,t*2.77,9.3,.12,.12,6.1)
            m.lamp(43*t,47.2*s,23.4,5)
        for row in range(12 if s<0 else 6):
            for x in range(-3,4):
                y=s*(47.3+.73*row)
                box('b5bdc1',x*11,y,.5+row*.33,10.9,.74,1+row*.33)
                box('dde0df',x*11,y-.17*s,.85+row*.33,9.64,.28,.13)
    for i,(col,shape) in enumerate(zip([iron,white,red],mark())):
        m.paint(shape,col,lambda x,y:(x,y,.056+i*.014))
    for z,col in [(12.8,trim),(11.4,red),(8.1,white)]:
        box(col,0,-57.8,z,16,5.4,3.4)
        for i in range(-6,7):
            box(glass,i*1.14,-55.05,z-1.65,1.02,.14,.85)
    box(trim,0,-54.9,12.47,16.1,.26,1.78)
    m.paint(words('PIPER STADIUM',14.7,1.21),red,lambda x,y:(-x,-54.74,11.58+y))
    m.save()
    return m


def basketball(model):
    m=Site(model,'Basketball',15.13,245.18,-29.16,.056)
    m.rect('4d5f68',0,0,0,15.55,28.82,.52)
    m.rect(white,0,0,.014,15.24,.076)
    for i,(col,shape) in enumerate(zip([iron,white,red],mark())):
        m.paint(shape,col,lambda x,y:(.29*x,.29*y,.021+i*.009))
    for s in (-1,1):
        m.rect(white,s*7.59,0,.015,.076,28.62)
        m.rect(white,0,s*14.27,.015,15.24,.076)
        m.rect(white,0,s*8.48,.015,3.66,.076)
        for t in (-1,1):m.rect(white,t*1.83,s*11.38,.015,.076,5.8)
        for y,r in [(8.48,1.83),(12.7,6.75)]:
            arc=sh.Point(0,y).buffer(r,quad_segs=32).boundary.buffer(.04)
            m.paint(arc & sh.box(-7,4,7,14.27),white,lambda x,y:(x,s*y,.016))
        m.rect(iron,0,s*14.59,3.55,.16,.16,4)
        m.rect(iron,0,s*13.85,3.52,.12,1.55,.12)
        m.rect(white,0,s*13.07,3.96,1.83,.085,1.07)
        m.paint(sh.Point(0,s*12.76).buffer(.23).boundary.buffer(.023),'df5c23',lambda x,y:(x,y,3.05))
    m.save()
    return m


def tennis(model,name,x,y,z,a,n):
    m=Site(model,name,x,y,z,a)
    width=n*14.45+4.3
    m.rect('799463',0,0,0,width,36.4,.75)
    for i in range(n):
        u=(i-(n-1)/2)*14.45
        m.rect('446897',u,0,.014,11.1,23.88)
        for s in (-1,1):
            for offset in [4.115,5.485]:
                m.rect(white,u+offset*s,0,.025,.079,23.78)
            m.rect(white,u,s*11.885,.025,11.03,.092)
            m.rect(white,u,s*6.4,.025,8.23,.078)
        m.rect(white,u,0,.025,.079,12.8)
        m.fence((u-6.36,0),(u+6.36,0),1,white,pitch=13)
    for s in (-1,1):
        m.fence((-width/2,18*s),(width/2,18*s),3.55)
        for t in [-1,1]:
            m.fence((s*width/2,t*.86),(s*width/2,t*18),3.55)
    m.save()
    return m,width


def ballpark(model,soft,outline):
    x,y,z,base,distance=(232,559,-37.55,18.29,61) if soft else (321,530,-37.94,27.43,104)
    m=Site(model,'Softball' if soft else 'Baseball',x,y,z,-.356)
    ring=m.local(np.column_stack((outline,np.zeros(len(outline)))))[:,:2]
    park=sh.Polygon(ring)
    m.paint(park,turf,lambda u,v:(u,v,0))
    for i in range(0,125,12):
        m.paint(park & sh.box(i,-30,i+6,140),'598953',lambda u,v:(u,v,.007))
    clay='be704b'
    centre=sh.Point(base/2,base/2)
    lanes=sh.box(-1.55,-1.55,base+1.55,base+1.55)
    arc=sh.Point(base*.44,base*.44).buffer(base*1.02) & sh.box(0,0,50,50)
    dirt=(lanes|arc)
    if not soft:
        dirt-=sh.box(1.6,1.6,base-1.6,base-1.6)
    dirt|=sh.Point(0,0).buffer(4.5)|centre.buffer(2.75)
    for p in [(base,base),(base,0),(0,base)]:
        dirt|=sh.Point(p).buffer(2.9)
    m.paint(dirt,clay,lambda u,v:(u,v,.025))
    if soft:
        m.paint(centre.buffer(2.44).boundary.buffer(.06),white,lambda u,v:(u,v,.046))
    m.rect(white,base/2,base/2,.068,.61,.16,.036,-pi/4)
    for p in [(0,0),(base,base),(base,0),(0,base)]:
        m.rect(white,*p,.10,.43,.43,.065)
    for axis in [0,1]:
        def pair(u,v):
            return (u,v) if axis==0 else (v,u)
        pole=sh.LineString([(0,0),pair(distance+25,0)]).intersection(park).length
        m.line(white,(0,0),pair(pole,0),.12,.045)
        m.rect('f5be26',*pair(pole,0),10,.19,.19,10)
        m.rect(brick,*pair(18,-5.8),2.8,*pair(14,3),3.75)
        m.rect('414749',*pair(18,-5.8),3,*pair(14.54,3.38),.21)
        m.rect(iron,*pair(18,-4.25),2.42,*pair(13,.13),1.89)
        for d in (base+9,distance*.82):
            m.lamp(*pair(d,-8.8),18 if soft else 22.86)
    for p,q in zip(ring,ring[1:]):
        if min(*p,*q)>-2 or max(*p,*q)>distance*.78:
            m.line('28483e',p,q,.21,2.42,2.79)
            m.line('ebbe4a',p,q,.24,2.5,.095)
        else:
            m.line(brick,p,q,.32,.87,1.19)
            m.fence(p,q,5.7,bottom=.87,pitch=6)
    for i in range(6):
        m.rect('b3b8bc',-7.7-.54*i,-7.7-.54*i,.52+.32*i,14,.8,1+.32*i,-pi/4)
    m.rect(brick,-11,-11,5.25,7,4,6,-pi/4)
    m.rect('505357',-11,-11,5.54,7.6,4.6,.3,-pi/4)
    m.save()
    return m,park


def services(model):
    m=Site(model,'Facilities',66,747,-31.77,.097)
    box=m.rect
    box('888580',0,0,-.04,74,92,.35)
    box(brick,0,0,5.53,45,72,6.35)
    box(stone,0,0,5.85,45.4,72.4,.37)
    box('9b9891',0,0,5.91,44.6,71.6,.09)
    box('b9b9b0',6,-3,6.57,30,27,.76)
    for y in [-29,-18,17,28]:
        for x in [-12,4,14]:
            box('979993',x,y,6.66,2.7,3.75,.85)
            box(iron,x,y,6.68,1.8,2.2,.09)
    for s in (-1,1):
        for j in range(-4,5):
            y=j*6.5
            if s<0 and abs(j)<2: continue
            box('716d68',s*22.53,y,4.2,.18,4.9,4.2)
            for k in range(1,7):
                box(stone,s*22.65,y,k*.6,.09,4.86,.057)
            box(glass,s*22.66,y,2.88,.12,4.32,.42)
    box(trim,-22.94,0,5,1.16,17,5)
    for i in range(-6,7):
        box(glass,-23.56,i*1.14,3.56,.11,1.06,3.47)
    box(trim,-24,0,5.1,3.5,19,.22)
    m.paint(words('DENISON UNIVERSITY PHYSICAL PLANT',13.1,.53),iron,
            lambda u,v:(-23.58,-u,4.22+v))
    for i in range(-7,8):
        box(white,-32,5*i,.001,5,.11)
    m.save()
    for x,y,z,w,d,a in [(74,697,-33,31,12,.42),(157,712,-32.16,40,19,-.43)]:
        shed=Site(model,'ServiceBay'+str(x),x,y,z,a)
        shed.rect(brick,0,0,4.38,w,d,6.6)
        for s in [-1,1]:
            shed.face('8e9393',(-w/2,s*d/2,4.36),(w/2,s*d/2,4.36),(w/2,0,6),(-w/2,0,6))
            shed.face(brick,(s*w/2,-d/2,4.36),(s*w/2,d/2,4.36),(s*w/2,0,6))
        for i in range(-2,3):
            shed.rect('cec5b5',i*5,-d/2,3.61,4,.17,3.7)
        shed.save()
    return m


def mark():
    outer=sh.Polygon([(-5.32,5.52),(3.36,5.52),(5.60,3.57),(5.60,-3.31),(3.30,-5.39),
                (-5.32,-5.39),(-5.32,-2.47),(-3.76,-2.47),(-3.76,2.57),(-5.32,2.57)])
    hole=sh.Polygon([(-1.31,2.83),(1.79,2.83),(2.42,2.25),(2.42,-2.07),(1.80,-2.61),(-1.31,-2.61)])
    body=outer-hole
    face=body.buffer(-.36,join_style=2)
    slash=sh.Polygon([(-8,-8),(8,-8),(8,8),(5.6,8)])
    return [body,face,face & slash]


def north(model,terrain):
    import json
    from pathlib import Path
    folder=Path(__file__).parent
    inputs=json.loads((folder/'site.json').read_bytes())
    paths={int(key):value for key,value in inputs['paths'].items()}
    with np.load(folder/'elevations.npz') as elevations:
        heights=elevations['north']
    fields=[ballpark(model,soft,paths[863145719+soft]) for soft in [False,True]]
    plant=services(model)
    # Clip tightly to the improved grounds. No northern woods or trail system.
    boundary=sh.Polygon([(10,804),(105,804),(110,750),(188,734),(198,682),
                         (228,664),(257,641),(398,641),(443,613),(465,557),
                         (448,501),(415,478),(306,483),(246,401),(189,380),
                         (89,468),(44,552),(0,621)])
    # Extend the existing two-metre grid, sharing the exact boundary vertices.
    grid=Site(model,'NorthGround',0,0,0)
    x,y=np.meshgrid(np.arange(0,468,2),np.arange(380,808,2))
    vertices=np.column_stack([x.ravel(),y.ravel(),heights.ravel()])
    u,v,z=vertices.T
    active=sh.contains_xy(boundary.buffer(1.45),u+1,v+1)
    outline=sh.contains_xy(boundary.boundary.buffer(1.46),u+1,v+1)
    practice=Site(model,'Practice',227,475,-37.5,-.68)
    a,b,_=practice.local(vertices).T
    z[(abs(a)<35.4)&(abs(b)<48.9)]=practice.origin[2]-.13
    for site,park in fields:
        a,b,_=site.local(vertices).T
        z[sh.contains_xy(park.buffer(3.5),a,b)]=site.origin[2]-.06
    a,b,_=plant.local(vertices).T
    z[(abs(a)<39)&(abs(b)<48)]=plant.origin[2]-.13
    stride=x.shape[1]
    for _,(xyz,faces) in terrain.items():
        if xyz[:,1].max()<380 or xyz[:,0].max()<0:continue
        pts=xyz[faces,:2].mean(1)
        mask=(pts[:,0]>=0)&(pts[:,1]>=380)
        i,j=(pts[mask]//2).astype(int).T
        active[i+stride*(j-190)]=False
        exact=xyz[(xyz[:,0]>=0)&(xyz[:,1]>=380)]
        # Fractional foundation cuts around Rose House are inside the old grid.
        exact=exact[np.all(exact[:,:2]%2==0,axis=1)]
        z[(exact[:,0]/2+stride*(exact[:,1]/2-190)).astype(int)]=exact[:,2]
    street=sh.union_all([sh.LineString(paths[k]).buffer(3.5) for k in (731082257,1433936806)]+[
        sh.LineString([(287.7,527.9),(301,524),(308,517)]).buffer(3.2),
        sh.LineString([(114.9,631.1),(76,644),(45,658),(24,681),(22,712),(35,716)]).buffer(3.5),
        sh.LineString([(123,617),(184,596)]).buffer(12,cap_style=2)])
    pavement=sh.contains_xy(street,u+1,v+1)
    edge=sh.contains_xy(street.boundary.buffer(1.5),u+1,v+1)
    for i in np.flatnonzero(active):
        corners=vertices[[i,i+1,i+1+stride,i+stride]]
        if edge[i] or outline[i]:
            for ids in [[0,1,2],[0,2,3]]:
                tri=corners[ids]
                plane=np.linalg.solve(np.column_stack([tri[:,:2],np.ones(3)]),tri[:,2])
                face=sh.Polygon(tri[:,:2])
                if outline[i]:face=face & boundary
                for col,shape in [('787775',face & street),('93aa65',face-street)]:
                    grid.paint(shape,col,lambda x,y:(x,y,x*plane[0]+y*plane[1]+plane[2]))
        else:
            grid.face('787775' if pavement[i] else '93aa65',*corners)
    grid.save()
    surface,triangles,_ = grid.parts['']
    trees=inputs['northTrees']
    practice.rect('669154',0,0,0,65,92,1.5)
    for s in [-1,1]:
        practice.rect(white,s*32,0,.023,.13,91)
        practice.rect(white,0,s*45,.023,64,.13)
        practice.rect(white,0,s*29,.023,37,.14)
        for j in [-1,1]:
            practice.rect(white,j*18.5,s*37,.023,.14,16)
        practice.fence((-3.66,s*45),(3.66,s*45),2.44,white,pitch=8)
    practice.rect(white,0,0,.023,64,.13)
    practice.paint(sh.Point(0,0).buffer(9.15).boundary.buffer(.075),white,lambda x,y:(x,y,.025))
    practice.save()
    return trees,(np.asarray(surface),np.asarray(triangles))


def build(model,terrain):
    quad=common(model)
    morgan_court(model,terrain)
    stadium=piper(model)
    hoops=basketball(model)
    courts=[tennis(model,*spec) for spec in [
        ('SouthTennis',71.65,252.85,-29.52,.079,6),
        ('NorthTennis',90.1,338.25,-30.64,-.072,3),
        ('EastTennis',147.5,334.05,-32.21,-.078,3)]]
    platform=Site(model,'Platform',53.8,357.9,-29,-.075)
    platform.rect('517d85',0,0,0,19,9,3)
    for s in [-1,1]:
        platform.fence((s*9.5,-4.5),(s*9.5,4.5),3.6)
        platform.fence((-9.5,s*4.5),(9.5,s*4.5),3.6)
    platform.fence((0,-4.5),(0,4.5),.91,white,pitch=10)
    platform.save()
    for xyz,_ in terrain.values():
        z=xyz[:,2]
        a,b,_=quad.local(xyz).T
        apron=(abs(a)<47)&(b>-17)&(b<23)
        z[apron]=np.minimum(z[apron],1.055)
        # Recess below lawn. Expose the north face down to the sloping drive.
        cut=(abs(a)<46.5)&(b>4)&(b<22)
        drive=np.interp(a,[-46,-25,0,10,32,46],[-3.65,-3.68,-5.1,-6.47,-9.21,-9.21])
        z[cut]=np.where(b[cut]<18,-9.62,drive[cut])
        toe=(a>4)&(a<13)&(b>=18)&(b<31)
        z[toe]=-6.49-np.clip(b[toe]-24,0,3.8)*.25
        a,b,_=stadium.local(xyz).T
        z[np.hypot(np.maximum(abs(a)-42,0),b)<46.7]=stadium.origin[2]
        stands=(abs(a)<41)&(abs(b)>46)&(abs(b)<np.where(b<0,57,53))
        z[stands]=stadium.origin[2]+np.maximum(0,abs(b[stands])-48)*.29
        a,b,_=hoops.local(xyz).T
        z[(abs(a)<9.85)&(abs(b)<16.6)]=hoops.origin[2]-.065
        for court,width in [*courts,(platform,19)]:
            a,b,_=court.local(xyz).T
            mask=(abs(a)<width/2+1.9)&(abs(b)<(6.45 if court==platform else 20.2))
            z[mask]=court.origin[2]-.065
    return north(model,terrain)
