"""Arrival studies for the campus viewer. East, north, up, in metres."""
from math import sin, cos, pi
import numpy as np
import shapely as sh
from PIL import Image, ImageDraw
from grounds import Site, words, stone, iron, brick, trim, gate_brick


def drive(t, offset=0):
    """Local metres uphill from the end pier, positive offset toward the bank."""
    normal=offset/np.hypot(1,.026*t)
    return -14.65-t+.026*t*normal, -3.94+.013*t*t+normal


def main_frame(model):
    return Site(model,'GateMain',130,-219.3,-35.14,-.057)


def extend(land, name, bounds, elevations):
    # Fill only complete empty cells beyond the original perimeter. Keep
    # installed seam heights and all fractional foundation triangles.
    v,f=land[name]
    ids={(x,y):i for i,(x,y,_) in enumerate(v) if x%2==y%2==0}
    occupied=set(map(tuple,(v[f,:2].mean(1)//2)*2))
    vertices=[]
    faces=[]
    left,bottom,right,top=bounds
    for x in range(left,right,2):
        for y in range(bottom,top,2):
            if (x,y) in occupied:continue
            cell=[]
            for u,w in [(x,y),(x+2,y),(x+2,y+2),(x,y+2)]:
                if (u,w) not in ids:
                    ids[u,w]=len(v)+len(vertices)
                    vertices.append([u,w,elevations[(w-bottom)//2,(u-left)//2]])
                cell.append(ids[u,w])
            a,b,c,d=cell
            faces.extend([(a,b,c),(c,d,a)])
    assert np.isfinite(vertices).all() and faces
    land[name]=(np.vstack([v,vertices]),np.vstack([f,faces]))


def roads(name,field,x,y):
    if name not in ('Hill 0_-1','Hill -1_-1','Hill 0_0','Hill 1_0','Hill 0_1','Hill -1_1','Hill -1_0'):return
    scale=len(field)/300
    im=Image.fromarray(field.astype('uint8'))
    d=ImageDraw.Draw(im)
    def path(points,width,col):
        d.line([((a-x)*scale,(300+y-b)*scale) for a,b in points],col,
               width=round(width*scale),joint='curve')
    asphalt=(99,101,98)
    concrete=(205,194,166)
    red=(163,89,63)
    if name in ('Hill 0_0','Hill -1_0','Hill -1_1','Hill 0_1'):
        # Red runouts, in the same coordinate frame as the track and nets.
        j,i=np.ogrid[:len(field),:len(field)]
        a,b=i/scale+x+78.4,300+y-j/scale-151.3
        u,v=np.abs(a*cos(.074)-b*sin(.074)),a*sin(.074)+b*cos(.074)
        mask=(u>55.2)&(np.hypot(u-42,v)<36.57)
        im.paste((158,65,52),mask=Image.fromarray(mask))
        if name!='Hill 0_0':
            field[:]=np.asarray(im)
            return
    if name in ('Hill 0_-1','Hill -1_-1'):
        path([(-196,-214.6),(-159.4,-216.8),(-99,-220.88)],7.05,asphalt)
        path([(-196,-209.45),(-159.46,-211.95),(-99,-215.9)],1.85,concrete)
    if name=='Hill 0_-1':
        frame=main_frame(None)
        def to_map(pts):
            return [tuple((np.array([u,v,0])@frame.axes+frame.origin)[:2]) for u,v in pts]
        def patch(pts,col):
            d.polygon([((a-x)*scale,(300+y-b)*scale) for a,b in to_map(pts)],col)
        path(to_map([(-14,-2.36),(14.6,-2.36)]),4.33,concrete)
        path([(44,-231),(120,-236.7),(150,-238.4)],8.8,asphalt)
        # The 2025 asphalt is 20 ft wide. Carry the sidewalk around its
        # outside edge, then flare the pavers into the College Street apron.
        def edge(offset):
            return [drive(t,offset) for t in np.linspace(0,22.5,65)]
        patch(edge(3.048)+edge(-3.048)[::-1],asphalt)
        patch(edge(-3.048)+edge(-5.03)[::-1],concrete)
        path(to_map([(-14.65,-7.95),(-12,-8.4),(-10,-9.9),(-9,-12),(-9,-14.2)]),1.97,concrete)
        patch([(-14.65,-.892),(-12,-1.36),(-9,-2.55),(-5.6,-3.95),(5.45,-3.95),
               (6.98,-5.47),(7.1,-13.76),(-8.25,-13.76),(-8.59,-11.43),
               (-9.74,-9.28),(-11.93,-7.66),(-14.65,-6.988)],red)
        path(to_map([(-13.9,-1.2),(-9,-1.24),(-5.5,-2.9),(4.6,-2.9)]),1.92,concrete)
        path([(129,-241.5),(128.4,-246)],9,red)
        path(to_map([(-8.25,-13.76),(7.1,-13.76)]),.38,concrete)
        path([(46,-237),(120,-242),(123.8,-242.26)],1.85,concrete)
        path([(133.5,-242.94),(149,-244)],1.85,concrete)
        for j in range(8):
            path([(119.1+.09*j,-232.6-1.2*j),(121.9+.09*j,-232.6-1.2*j)],.46,(232,225,198))
    elif name=='Hill -1_-1':
        path([(-298.6,-208),(-297.9,-186),(-299,-181),(-304,-177),(-314,-171)],7.7,asphalt)
        path([(-298.6,-208.3),(-287,-209)],7.5,asphalt)
        path([(-298,-183),(-296,-175),(-293,-167),(-284,-158),(-276,-150)],2.6,concrete)
        path([(-159.4,-214.35),(-159.45,-212)],4.6,concrete)
        for j in range(7):
            path([(-160.85,-214.45-j*.83),(-157.95,-214.45-j*.83)],.32,(231,219,188))
    else:
        # East Loop, the small parking bays, the two branches at the
        # wellness court, and walks on both sides of Huffman.
        for p,w in [
            ([(142,-11),(165.7,-19.8),(186.5,-23.1),(211,-21)],7.2),
            ([(153,-50),(149,-65.5),(150.3,-72.2),(155,-77),(162,-79),(168,-79.4)],4.45),
            ([(162,-105),(166,-100),(169.8,-94),(172,-86)],7.55),
            ([(186,-26),(198,-26),(209,-24.5)],4.9),
            ([(249,-118),(254,-112),(260,-102),(270,-87)],7.4),
            ([(254,-109),(248,-111),(243,-109),(240,-106)],6.1),
            ([(259,-105),(252,-99),(249,-97)],5.5),
            ([(243,-108),(251,-102),(255,-98)],6.5)]:
            path(p,w,asphalt)
        for p,w in [
            ([(168.7,-83),(180,-77.6),(187.5,-69.7),(196.1,-60.8),(201,-55),(218.8,-48.8),(223,-48.5),(233,-56),(257,-74)],3.05),
            ([(182.6,-49),(196.1,-60.8),(207,-71.6)],2.05),
            ([(196,-61),(200.16,-65.85),(211,-55),(224,-50)],1.85),
            ([(200.16,-65.85),(196,-72),(195,-77),(197,-80)],1.72),
            ([(187,-70),(196,-77),(207,-89),(220,-92),(228,-88)],1.7),
            ([(206,-98),(212,-99),(222,-94),(228,-88)],1.8),
            ([(228,-88),(216,-83),(209,-79)],1.7),
            ([(244,-109),(236,-109),(223,-112),(207,-105),(206,-98)],1.65)]:
            path(p,w,concrete)
        for j in range(8):
            path([(187+j*2.7,-23.9),(187+j*2.7,-28.05)],.135,white_rgb)
        for j in range(7):
            path([(165+.95*j,-102.4+2.48*j),(168.5+.95*j,-103.75+2.48*j)],.135,white_rgb)
        for j in range(6):
            path([(164.9+.98*j,-84.6+.4*j),(165.65+.98*j,-86.1+.4*j)],.27,white_rgb)
    field[:]=np.asarray(im)


white_rgb=(245,237,207)


def lathe(m,col,x,y,profile,n=20):
    def pt(i,z,r):return x+cos(i*2*pi/n)*r,y+sin(i*2*pi/n)*r,z
    for a,b in zip(profile,profile[1:]):
        for i in range(n):
            row=[pt(i,*a),pt(i+1,*a),pt(i+1,*b),pt(i,*b)]
            if not a[1]:row.pop(0)
            if not b[1]:row.pop()
            m.face(col,*row)


def sphere(m,col,x,y,z,r):
    lathe(m,col,x,y,[(z+r*sin(t),r*cos(t) if abs(t)<1.57 else 0)
                     for t in np.linspace(-pi/2,pi/2,13)])


def lantern(m,x,y,z):
    lathe(m,iron,x,y,[(z,0),(z+.07,.135),(z+.11,.14),(z+.43,.208),
                      (z+.46,.235),(z+.57,.07),(z+.64,0)],6)
    for i in range(6):
        def corner(a,r,h):return x+r*cos(a*pi/3),y+r*sin(a*pi/3),z+h
        m.face('ffe6ac',corner(i+.06,.15,.12),corner(i+.94,.15,.12),
               corner(i+.94,.215,.419),corner(i+.06,.215,.419))


def inscription(m,line,x,y,z,width,h,col=iron):
    m.paint(words(line,width,h),col,lambda u,v:(x+u,y,z+v))


def arch(model,burg):
    x,y,z,a=(-295.2,-175.1,-21.56,-.26) if burg else (-159.46,-211.95,-29.22,.015)
    m=Site(model,'GateBurg' if burg else 'GateBryant',x,y,z,a)
    box=m.rect
    # Distinct wording and proportions on the two college gates.
    panels=([['LANGUAGES ARE NO MORE THAN','THE KEYS OF SCIENCES  HE WHO','DESPISES ONE SLIGHTS THE OTHER'],
             ['DOST THOU LOVE LIFE','THEN DO NOT SQUANDER TIME','FOR THAT IS THE STUFF LIFE IS MADE OF']]
            if burg else [['THE HEIGHTS BY GREAT MEN REACHED AND KEPT','WERE NOT ATTAINED BY SUDDEN FLIGHT','BUT THEY WHILE THEIR COMPANIONS SLEPT','WERE TOILING UPWARD IN THE NIGHT'],
                         ['WORK  FEED THYSELF  TO THINE OWN POWERS APPEAL','NOR WHINE OUT WOES  THINE OWN RIGHT HAND CAN HEAL']])
    radius=1.54
    for s,lines in zip([-1,1],panels):
        u=s*2.03
        for w,h,t,c in [(1.04,.36,1.85,stone),(.92,3.73,3.37,brick),
                        (1,3.81,.08,trim),(1.12,3.96,.15,stone),(1.23,4.05,.09,trim),
                        (.85,4.13,.08,stone),(.65,4.19,.06,trim)]:
            box(c,u,0,h,w,w,t)
        sphere(m,'8d8070',u,0,4.55,.395)
        box(trim,u,-.472,3.38,.47,.035,.32)
        inscription(m,'EST' if s<0 else '1831',u,-.493,3.215,.31,.116)
        # Curve in plan with a wide, flat panel between the returns.
        L=3.16 if burg else 4.02
        def curve(j):return (s*(2.38+L*j),-.85*j*j)
        for j in range(12):
            p,q=curve(j/12),curve((j+1)/12)
            for c,width,h,thick in [(brick,.43,1.83,2.85),(stone,.75,.42,1.6),
                                     (trim,.835,.5,.08),(stone,.56,1.95,.12)]:
                m.line(c,p,q,width,h,thick)
        end,b=curve(1)
        box(brick,end,b,2.14,.73,.76,3.52)
        box(stone,end,b,.54,.89,.94,1.82)
        box(trim,end,b,2.24,.86,.9,.135)
        box(stone,end,b,2.32,.76,.82,.08)
        # Map each character onto the curved inscription bed.
        def panel(t,z,d):
            return (s*(2.38+L*t),-.85*t*t-d,z)
        for j in range(20):
            l,r=.1+j*.039,.1+(j+1)*.039
            m.face('e4d9bf',panel(l,.765,.256),panel(r,.765,.256),panel(r,1.56,.256),panel(l,1.56,.256))
        for i,line in enumerate(lines):
            m.paint(words(line,L*.715*min(1,len(line)/max(map(len,lines))+.08),.106),iron,
                    lambda u,v:panel(.49+s*u/L,1.16+(.5*(len(lines)-1)-i)*.16+v,.264))
    # Slender wrought iron arch and hanging lantern.
    for r in (radius,radius+.116):
        for a,b in zip(np.linspace(0,pi,41),np.linspace(0,pi,41)[1:]):
            for dy in [-.022,.022]:
                m.face(iron,*[(rr*cos(t),dy,2.93+rr*sin(t)) for t,rr in [(a,r),(b,r),(b,r+.034),(a,r+.034)]])
    for t in np.linspace(.05,pi-.05,27):
        box(iron,1.61*cos(t),0,3.03+1.61*sin(t),.032,.066,.19)
    box(iron,0,0,4.48,.029,.029,.44)
    lantern(m,0,0,3.43)
    m.save()
    return m

def roundel(m,z):
    """Interpret the carved seal in low relief, independent of the camera."""
    pale,shadow='d9e2eb','6c7783'
    def pt(x,y,d):return x,-.511-d,z+y
    def ring(radius,width,depth,col,lobes=0):
        def edge(a,r):
            return pt(r*sin(a),r*cos(a),depth)
        for j in range(144):
            a,b=j*pi/72,(j+1)*pi/72
            r=radius+lobes*cos(12*a)
            s=radius+lobes*cos(12*b)
            m.face(col,edge(a,r),edge(b,s),edge(b,s+width),edge(a,r+width))
    ring(.015,.494,.01,'939faa')
    ring(.47,.066,.018,pale,.016)
    ring(.451,.014,.022,shadow)
    ring(.287,.011,.021,pale)
    for text,start,end,sign in [('DENISON UNIVERSITY',-1.91,1.91,1),('GRANVILLE OHIO',-1.11,1.11,-1)]:
        for char,a in zip(text,np.linspace(start,end,len(text))):
            if char==' ':continue
            def wrap(x,y):
                return pt((.377+sign*y)*sin(a)+x*cos(a),
                          sign*(.377+sign*y)*cos(a)-sign*x*sin(a),.028)
            m.paint(words(char,.051 if char!='I' else .021,.096 if sign==1 else .074,True),pale,wrap)
    for j in range(42):
        a=j*pi/21
        r=.277-.033*(j%3)
        m.face(pale,pt(.11*cos(a-.094),.11*sin(a-.094),.025),
               pt(r*cos(a),r*sin(a),.025),pt(.11*cos(a+.094),.11*sin(a+.094),.025))
    for s in [-1,1]:
        def page(t,h):
            return pt(s*t*.16,h+.019*sin(pi*t),.037)
        for j in range(10):
            a,b=j/10,(j+1)/10
            m.face(pale,page(a,-.075),page(b,-.075),page(b,.128),page(a,.128))
        for h in np.arange(-.044,.12,.031):
            m.rect(shadow,s*.077,-.554,z+h,.11,.008,.007)
    m.rect(shadow,0,-.554,z+.133,.008,.01,.21)


def tablet(m):
    # The photographic plaque is roughly half as wide as the central wall.
    # The segmental shoulder has a shallow reverse curve at either side.
    grey='b6c4d1'
    width=4.26
    def point(i):
        u=i/64-.5
        return width*u,3.53+.35*cos(pi*u)**2
    for j in range(64):
        x,z=point(j)
        u,v=point(j+1)
        m.face(grey,(x,-.51,1.19),(u,-.51,1.19),(u,-.51,v),(x,-.51,z))
        m.face(stone,(x,-.51,z),(u,-.51,v),(u,-.412,v),(x,-.412,z))
        m.face('824638' if j%2 else '975343',(x,-.427,z),(u,-.427,v),
               (u,-.427,v+.1),(x,-.427,z+.1))
    for side in [-1,1]:
        m.rect(grey,side*2.135,-.461,3.53,.012,.098,2.34)
        m.rect('8997a3',side*.604,-.512,3.804,.009,.003,2.612)
    m.rect(grey,0,-.46,1.19,4.28,.10,.018)
    def line(text,x,z,w,h):
        m.paint(words(text,w,h,True),'333d44',lambda u,v:(x+u,-.518,z+v))
    for text,z,w,h in [('DENISON UNIVERSITY',2.434,3.93,.229),('A  C O L L E G E  O F',2.066,2.03,.131),
                       ('L I B E R A L  A R T S',1.842,2.01,.129),
                       ('COMMEMORATING  THE  175TH  ANNIVERSARY',1.509,3.85,.079),
                       ('O F   T H E   C O L L E G E',1.36,1.37,.078)]:
        line(text,0,z,w,h)
    line('1 8 3 1',-1.57,3.046,.52,.132)
    line('2 0 0 6',1.57,3.046,.61,.132)
    roundel(m,3.13)


def retaining_wall(m):
    # Closed, tapered sections share the same bends as the asphalt mask.
    def ribbon(col,l,r,bottom,top):
        def section(t):
            return [(*drive(t,v),z+.133*t) for v,z in
                    [(l,bottom),(r,bottom),(r,top),(l,top)]]
        prev=section(0)
        m.face(col,*prev)
        for t in np.linspace(.5,20,40):
            row=section(t)
            for i in range(4):m.face(col,prev[i-1],prev[i],row[i],row[i-1])
            prev=row
        m.face(col,*row[::-1])
    ribbon(gate_brick,3.34,3.83,-1.4,1.29)
    ribbon('c7bda9',3.29,3.88,1.29,1.421)
    ribbon(stone,3.05,3.36,-.56,.119)
    # The end pier is part of the wall. The drive itself is open.
    for mat,w,z,h in [(stone,1.22,.45,1.8),(gate_brick,1.19,2.22,1.77),
                      ('cfc5b1',1.3,2.382,.162)]:
        m.rect(mat,-14.66,-.217,z,w,w,h)
    m.rect(iron,-14.66,-.827,1.775,.431,.04,.24)
    for j in range(3):m.rect(stone,-14.66,-.853,1.713-.053*j,.309,.016,.013)


def flowers(m):
    # Irregular low plantings leave the stone base in view.
    rng=np.random.default_rng(1931)
    for s in [-1,1]:
        m.rect('705743',s*8.56,-1.13,.023,10.86,1.42,.316)
    for j in range(338):
        if j<65:
            x,y,z=rng.uniform(-1.8,1.8),rng.uniform(-1.54,-.885),.537
        else:
            x=rng.choice([-1,1])*rng.uniform(3.33,13.76)
            y,z=rng.uniform(-1.645,-.73),.022
        h=rng.uniform(.105,.345)
        for a in np.arange(6)*pi/3+rng.random():
            col=rng.choice(['45642c','617735','8b973e','506528'])
            tip=(x+h*.6*cos(a),y+h*.6*sin(a),z+h*rng.uniform(.53,1.14))
            mid=np.array([x+.074*cos(a),y+.074*sin(a),z+h*.56])
            side=np.array([-.059*sin(a),.059*cos(a),0])
            m.face(col,(x,y,z),mid-side,tip,mid+side)
        if rng.random()<.54:
            col=rng.choice(['fad358','eab243','e4db88','ab442e'])
            m.rect('566d35',x,y,z+h+.01,.012,.012,h+.014)
            lathe(m,col,x,y,[(z+h,0),(z+h+.021,.043),(z+h+.038,0)],6)


def drive_banner(m):
    # Outside the walk on the far side of the drive in the reopening view.
    x,y=drive(2.5,-5.65)
    m.rect(stone,x,y,.48,.37,.37,1.05)
    lathe(m,iron,x,y,[(.46,.118),(.56,.118),(.63,.078),(.69,.061),
                      (4.42,.043),(4.48,.076),(4.56,0)],12)
    for h in (2.41,4.01):
        m.rect(iron,x+.503,y,h,1.21,.054,.048)
    m.rect('bd1933',x+.564,y,3.98,.85,.022,1.576)
    for sign in (-1,1):
        m.paint(words('DENISON',1.32,.255,True),'fff7f1',
                lambda u,v:(x+.564-sign*v,y+sign*.015,3.19-u))


def main_gate(model):
    m=main_frame(model)
    box=m.rect
    cap='d6d0c2'
    box(gate_brick,0,0,4.96,8.5,.83,4.56)
    box(cap,0,0,5.103,8.68,.985,.145)
    box(stone,0,0,.40,8.52,.888,1.85)
    for s in [-1,1]:
        for j,(lo,hi,h) in enumerate([(4.25,6.32,4.37),(6.32,8.98,3.51),
                                      (8.98,11.59,3.108),(11.59,14.25,2.735)]):
            u=s*(lo+hi)/2
            d=hi-lo
            y=.066 if j==0 else .212
            box(gate_brick,u,y,h,d,.719,h-.395)
            box(cap,u,y,h+.141,d+.075,.838,.144)
            box(stone,u,y,.395,d,.766,1.85)
        # Eight courses frame the central tablet. The shorter second piers
        # carry seven. Each block turns the corner and bonds into the brick.
        for x,y,n in [(3.945,-.415,8),(6.01,-.2935,7)]:
            for j in range(n):
                box('ded8cc',s*x,y+.066,.833+.573*j,.637,.208,.357)
        # Wall-mounted post lamps in the restoration photograph.
        x=s*5.263
        box(iron,x,-.332,2.342,.19,.124,.324)
        box(iron,x,-.559,2.213,.076,.494,.093)
        lathe(m,iron,x,-.763,[(2.16,0),(2.18,.077),(2.44,.061),(2.55,.117),(2.59,.129)],12)
        lathe(m,'e1e0cf',x,-.763,[(2.59,.129),(2.84,.18),(2.907,.186),(2.98,.124)],10)
        lathe(m,iron,x,-.763,[(2.926,.192),(2.974,.194),(3.042,.055),(3.11,0)],12)
    tablet(m)
    box(stone,0,-1.246,.485,3.87,1.34,.829)
    box('d0cabb',0,-1.246,.53,3.928,1.389,.06)
    box('655539',0,-1.246,.538,3.75,1.176,.018)
    flowers(m)
    retaining_wall(m)
    drive_banner(m)
    m.save()


def dining_part(label,mat,v,f,c,frame):
    # Mirror only the isolated porch components about Huffman's local
    # longitudinal centre plane. Keep the clock, entire shell and roof fixed.
    local=np.linalg.inv(frame)@mat
    u,b,z=local[:3,3]
    if (label.startswith(('Double hung','Shade')) and u>23 and abs(b-6.82)<.25
            and 3.4<z<6.4):return None
    if label.startswith(('Porch slate','Porch pediment')) or label=='Entry.001':
        assert u < -23 and abs(b-6.82)<1.2
        mat=frame@np.diag([-1,1,1,1])@local
        f=f[:,::-1]
    if label.startswith('Huffman'):
        moving= (v[:,0]<-23.4)&(v[:,1]>4.7)&(v[:,1]<8.91)&(v[:,2]>2.7)&(v[:,2]<6.44)
        # Select complete boxes, including the slab back edge.
        faces=moving[f].all(1)
        which=np.unique(f[faces])
        assert len(which)==24 and not np.isin(f[~faces],which).any(),len(which)
        v=v.copy()
        f=f.copy()
        v[which,0]*=-1
        f[faces]=f[faces,::-1]
    return mat,v,f,c


def dining(model,frame):
    p=frame@np.array([26.896,6.82,3.33,1])
    m=Site(model,'DiningWalk',*p[:3],np.arctan2(frame[1,0],frame[0,0]))
    m.rect(brick,-1.65,0,-.6,3.28,3.76,4.45)
    for s in (-1,1):
        m.rect(brick,-3.24,2.07*s,3.17,.16,.71,3.42)
    m.rect(brick,-3.24,0,3.46,.16,4.84,.35)
    m.rect(stone,.565,0,0,1.16,2.2,2.84)
    for j in range(4):
        m.rect(trim,1.315+.35*j,0,-.143*(j+1),.35,2.2,1.76)
    m.rect(stone,3.43,0,-.572,1.82,2.2,1.25)
    m.paint(sh.Point(5.68,0).buffer(2.29),brick,lambda x,y:(x,y,-.565))
    m.paint(sh.Point(5.68,0).buffer(2.29).boundary.buffer(.08),trim,lambda x,y:(x,y,-.554))
    m.save()
    return m


def perimeter(model):
    # Fence outside the last running lane, with access breaks. Tall mesh
    # behind each goal stays inside the track and clear of both uprights.
    m=Site(model,'PiperFence',-78.4,151.3,-26.29,-.074)
    for s in (-1,1):
        for l,r in [(-42,-31),(-28,-2),(2,28),(31,42)]:
            m.fence((l,s*46.61),(r,s*46.61),1.87)
        def arc(t):return s*(42+46.61*cos(t)),46.61*sin(t)
        for a,b in [(-pi/2,-.055),(.055,pi/2)]:
            points=np.linspace(a,b,25)
            for u,v in zip(points,points[1:]):
                m.fence(arc(u),arc(v),1.87,pitch=3.1)
        m.fence((s*60,-11.8),(s*60,11.8),7.62,pitch=5.9)
    m.save()


def install(model,land,frame):
    from pathlib import Path
    with np.load(Path(__file__).with_name('elevations.npz')) as grid:
        extend(land,'Hill 0_-1',(46,-246,150,-218),grid['east'])
        extend(land,'Hill -1_-1',(-314,-210,-290,-158),grid['west'])
    arch(model,True)
    arch(model,False)
    main_gate(model)
    porch=dining(model,frame)
    perimeter(model)
    # Set the small brick circle and apron into terrain in the web variant.
    east=land['Hill 1_0'][0]
    a,b,_=porch.local(east).T
    # Include every vertex of each 2 m cell touched by the approach.
    inside=(np.hypot(a-5.68,b)<5.2)|((a>-2.95)&(a<5)&(abs(b)<4.0))
    east[inside,2]=porch.origin[2]-.596
    # Keep the hillside below the exposed stone sills. The cellar under
    # the porch and its uphill neighbour stay below the entrance level.
    u,v,_=((east-frame[:3,3])@frame[:3,:3]).T
    wall=(u>20.7)&(u<26.55)
    upper=wall&(v>8.4)&(v<15.5)
    east[upper,2]=np.minimum(east[upper,2],-.11)
    lower=wall&(v<5.42)&(v>-15.1)
    east[lower,2]=np.minimum(east[lower,2],-3.38)
    west=land['Hill 0_-1'][0]
    x,y=west[:,:2].T
    pad=(x>=114)&(x<=146)&(y>=-224)&(y<=-218)
    west[pad,2]=-35.15
    # Remove the kink at the edge of the former flat apron. Blend the
    # measured rising drive into the grade below the capped retaining wall.
    frame=main_frame(None)
    u,v,_=frame.local(west).T
    t=-14.65-u
    offset=v+3.94-.013*t*t
    weight=np.clip((t+2)/2,0,1)*np.clip((24-t)/4,0,1)*np.clip((8-abs(offset+1))/3,0,1)
    ramp=frame.origin[2]-.01+.133*t
    west[:,2]+=weight*(ramp-west[:,2])
    # Support the full arc beyond the bends.
    piper=Site(None,'',-78.4,151.3,-26.29,-.074)
    for verts,_ in land.values():
        x,y=verts[:,:2].T
        # Both sides of the Burg landing share the Y = -150 seam.
        verts[(abs(x+278)<=4)&(abs(y+152)<=2),2]=-13.42
        a,b,_=piper.local(verts).T
        band=(np.hypot(np.maximum(abs(a)-42,0),b)<49.2)&(abs(b)<47.3)
        verts[band,2]=-26.29
