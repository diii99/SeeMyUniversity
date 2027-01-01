"""Original, illustrative golf cart and seated guide. Blender metres, +Y forward."""
import math
from math import sin, cos, pi
from pathlib import Path

import bpy
from mathutils import Vector

out = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.name = 'Visitor cart | design study'
materials = {}
meshes = {}

def finish(name, color, rough=.55, metal=0, alpha=1):
    mat = bpy.data.materials.new(name)
    if bpy.app.version < (5,0,0):
        mat.use_nodes = True
    p = mat.node_tree.nodes.get("Principled BSDF").inputs
    rgba = [((int(color[i:i+2], 16) / 255 + .055) / 1.055) ** 2.4 for i in (0, 2, 4)] + [alpha]
    mat.diffuse_color = rgba
    p["Base Color"].default_value = rgba
    p["Roughness"].default_value = rough
    p["Metallic"].default_value = metal
    p["Alpha"].default_value = alpha
    materials[name] = mat
    return name


red = finish('Enamel', 'bd092f', .29, .17)
rim = finish('Wine', '750e27', .39)
ivory = finish('Ivory', 'fff6de', .4)
seat = finish('Saddle', 'bd7345')
sand = finish('Honey', 'ecad73')
steel = finish('Alloy', 'abb6bc', .31, .58)
black = finish('Frame', '242730', .4, .2)
tire = finish('Rubber', '151720', .84)
dash = finish('Graphite', '373b42')
glass = finish('Windscreen', '8fcaea', .25, 0, .105)
lens = finish('Lamp', 'fff2cb', .22)
amber = finish('Amber', 'ff9623', .25)
stop = finish('Stop', 'ff3c29', .23)
skin = finish('Skin', 'bf744d', .79)
cheek = finish('Freckles', '914427')
hair = finish('Espresso', '291918', .78)
ink = finish('Ink', '1a1118')
fabric = finish('Varsity', 'b10b30', .76)
wool = finish('Canvas', 'f5e8ce', .82)
jeans = finish('Denim', '293959', .86)


def place(name, mesh, pos, parent):
    o = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(o)
    o.parent = parent
    o.location = pos
    return o


def group(name, pos=(0, 0, 0), parent=None):
    return place(name, None, pos, parent)


cart = group('Cart')
guide = group('Guide')
head = group('Head', parent=guide)
hands = group('Hands', parent=guide)


def shape(name, key, material, pos, generate, parent, smooth=True):
    key = key, material
    if key not in meshes:
        verts, faces = generate()
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(verts, [], faces)
        mesh.materials.append(materials[material])
        mesh.update()
        for f in mesh.polygons:
            f.use_smooth = smooth
        meshes[key] = mesh
    return place(name, meshes[key], pos, parent)


def rings(rows, n, power=1):
    # Elliptic sections in local XY. Higher squareness gives rounded body panels.
    verts, faces = [], []
    def curve(v):
        return math.copysign(abs(v)**power, v)
    for j, (z, x, y, rx, ry) in enumerate(rows):
        for i in range(n):
            t = i*2*pi/n
            verts.append((x+rx*curve(cos(t)), y+ry*curve(sin(t)), z))
            if j:
                a, b = (j-1)*n+i, (j-1)*n+(i+1)%n
                faces.append((a, b, b+n, a+n))
    faces += [tuple(reversed(range(n))), tuple(range(len(verts)-n, len(verts)))]
    return verts, faces


def loft(name, m, rows, parent=cart, power=.45, n=32, pos=(0, 0, 0)):
    return shape(name, ('loft', tuple(rows), n, power), m, pos,
                 lambda: rings(rows, n, power), parent)


def box(name, m, pos, size, radius=.012, parent=cart):
    import bmesh
    def data():
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        bmesh.ops.scale(bm, vec=size, verts=bm.verts[:])
        bm.normal_update()
        bmesh.ops.bevel(bm, geom=bm.edges[:] + bm.verts[:], offset=min(radius, min(size)*.48),
                        segments=3, profile=.5, affect='EDGES', clamp_overlap=True)
        bm.verts.index_update()
        vs = [tuple(v.co) for v in bm.verts]
        fs = [tuple(v.index for v in f.verts) for f in bm.faces]
        bm.free()
        return vs, fs
    return shape(name, ('box', size, radius), m, pos, data, parent, False)


def egg(name, m, pos, radii, parent=cart, n=16):
    def data():
        rows = []
        for j in range(n//2+1):
            a = (2*j/n-.5)*(pi-.025)
            rows.append((sin(a)*radii[2], 0, 0, radii[0]*cos(a), radii[1]*cos(a)))
        return rings(rows, n)
    return shape(name, ('egg', radii, n), m, pos, data, parent)


def rod(name, m, a, b, r, parent=cart, end=None, n=12):
    a, b = Vector(a), Vector(b)
    h = (b-a).length
    rows = [(0,0,0,r,r), (h,0,0,end or r,end or r)]
    o = shape(name, ('rod', round(h,6),r,end,n), m, a, lambda: rings(rows,n), parent, False)
    for f in o.data.polygons[:n]:
        f.use_smooth = True
    o.rotation_euler = (b-a).to_track_quat('Z','Y').to_euler()
    return o


def tube(name, m, pts, r, parent=cart):
    for a, b in zip(pts, pts[1:]):
        rod(name, m, a, b, r, parent)
    for a in pts[1:-1]:
        egg(name, m, a, (r,r,r), parent, 10)


def hoop(name, m, pos, normal, radius, thickness, parent=cart, count=40):
    def data():
        verts, faces = [], []
        for i in range(count):
            u = 2*pi*i/count
            for j in range(10):
                v = 2*pi*j/10
                d = radius+thickness*cos(v)
                verts.append((d*cos(u),d*sin(u),thickness*sin(v)))
                a = 10*i+j
                b = 10*i+(j+1)%10
                faces.append((a, (a+10)%(count*10), (b+10)%(count*10), b))
        return verts, faces
    o = shape(name, ('hoop',radius,thickness,count), m, pos, data, parent)
    o.rotation_euler = Vector(normal).to_track_quat('Z','Y').to_euler()
    return o


def lettering(label, m, pos, height, side, parent=cart):
    font = bpy.data.curves.new(label, 'FONT')
    font.body = label
    font.align_x, font.align_y = 'CENTER', 'CENTER'
    font.size, font.space_character = height, 1.11
    font.extrude, font.resolution_u = (.002 if label=='D' else .0007), 5
    font.materials.append(materials[m])
    ob = place(label, font, pos, parent)
    ob.rotation_euler = (pi/2, 0, side)
    return ob


# Chassis, hubs, spokes and deep sidewalls. Each hub pivots at its own axle.
box('Chassis', tire, (0,0,.233), (.8,1.95,.142), .05)
box('Floor', black, (0,.2,.299), (1.115,1.17,.048))
for s in [-1,1]:
    box('Sill', red, (s*.551,.203,.27), (.055,1.15,.081))
    box('Footboard', black, (s*.569,.222,.221), (.166,.837,.043))
    for x in [.52,.56,.6,.64]:
        box('Grip', dash, (s*x,.222,.245), (.009,.788,.007))
    for y in [-.755,.755]:
        axle = group(('Front' if y>0 else 'Rear') + ('Left' if s<0 else 'Right'),
                     (.503*s,y,.223), cart)
        rows = [(z,0,0,r,r) for z,r in [(-.1,.136),(-.099,.176),(-.09,.202),
                (-.069,.219),(-.048,.223),(.048,.223),(.069,.219),(.09,.202),(.099,.176),(.1,.136)]]
        loft('Tyre', tire, rows, axle, 1, 40).rotation_euler.y = pi/2
        for rad in [.145,.181]:
            hoop('Sidewall', black, (.099*s,0,0),(1,0,0),rad,.003,axle)
        for i in range(32):
            t = 2*pi*i/32
            box('Tread', black, (0,.221*sin(t),.221*cos(t)),(.137,.012,.004),.001,axle).rotation_euler.x = -t
        def disc(m,u,v,r):
            rod('Hub',m,(s*u,0,0),(s*v,0,0),r,axle,n=32)
        disc(steel,.098,.105,.127)
        disc(black,.105,.109,.106)
        for j in range(6):
            a = pi*j/3
            box('Spoke',steel,(s*.111,.067*sin(a),.067*cos(a)),(.015,.032,.088),.006,axle).rotation_euler.x=-a
        disc(steel,.105,.122,.053)
        disc(rim,.122,.125,.036)
        disc(red,.125,.126,.031)
        for j in range(4):
            a=j*pi/2
            egg('Bolt',steel,(s*.127,.022*sin(a),.022*cos(a)),(.004,.005,.005),axle,10)

# A raked front cowl and a separate painted rear tub, both over the wheels.
loft('Bonnet', red, [
    (.458,0,.835,.508,.276),(.468,0,.84,.568,.298),(.50,0,.84,.595,.308),
    (.612,0,.831,.597,.307),(.659,0,.819,.588,.298),(.724,0,.765,.567,.25),
    (.793,0,.701,.532,.174),(.814,0,.686,.51,.147),(.82,0,.683,.428,.107)], power=.36)
box('Nose',rim,(0,1.02,.396),(.817,.194,.207),.054)
box('Front bumper', black, (0,1.13,.321),(1.15,.142,.127),.053)
box('Bumper insert',dash,(0,1.202,.332),(.76,.008,.043))
for i in range(3):
    box('Grille',tire,(0,1.119,.405+i*.033),(.481,.012,.016))
for s in [-1,1]:
    for m,y,w,h in [(black,1.117,.274,.116),(steel,1.132,.25,.094),(lens,1.141,.229,.074)]:
        ob = box('Headlamp', m, (s*.397,y,.569),(w,.046,h),.022)
        ob.rotation_euler.z = -s*.235
    box('Indicator', amber,(s*.496,1.126,.568),(.041,.041,.069)).rotation_euler.z=-s*.235
lettering('DENISON',ivory,(0,1.145,.585),.071,pi)
loft('Rear tub', red, [
    (.457,0,-.637,.553,.43),(.474,0,-.637,.593,.459),
    (.586,0,-.633,.604,.469),(.669,0,-.617,.593,.462),(.686,0,-.61,.565,.444)],power=.28)
box('Battery box',rim,(0,-.43,.389),(1.065,.526,.2),.04)
box('Rear skirt',red,(0,-.963,.37),(.774,.22,.22),.039)
box('Rear bumper',black,(0,-1.107,.294),(1.14,.125,.103),.044)
box('Number plate',ivory,(0,-1.109,.538),(.344,.018,.103))
lettering('DU  01',rim,(0,-1.12,.535),.075,0)
for s in [-1,1]:
    box('Lamp bezel',black,(s*.433,-1.091,.564),(.191,.047,.094),.023)
    box('Tail light',stop,(s*.433,-1.112,.572),(.157,.032,.053))
    box('Reverse',ivory,(s*.433,-1.114,.539),(.153,.023,.013))
    box('Side stripe', ivory, (s*.604,-.509,.542),(.006,.46,.016))
    lettering('01', ivory, (s*.605,-.53,.597), .093, s*pi/2)
box('Rear tray',black,(0,-.872,.705),(1.028,.367,.055),.025)
for x in [-.46,-.23,0,.23,.46]:
    rod('Rack',black,(x,-1.025,.71),(x,-1.025,.861),.012)
for z in [.775,.86]:
    tube('Rack',black,[(-.51,-.688,z),(-.51,-1,z),(-.46,-1.025,z),(.46,-1.025,z),
                       (.51,-1,z),(.51,-.688,z)],.015)
box('Bench piping',sand,(0,-.391,.716),(1.124,.486,.084),.039)
box('Bench',seat,(0,-.391,.74),(1.127,.484,.091),.044)
for s in [-1,1]:
    box('Backrest',seat,(s*.272,-.614,1.004),(.528,.129,.368),.058).rotation_euler.x=.11
    box('Back shell',black,(s*.272,-.67,1.002),(.5,.049,.323),.024).rotation_euler.x=.11
    tube('Armrest',black,[(s*.555,-.209,.667),(s*.555,-.212,.87),(s*.555,-.25,.905),
                          (s*.555,-.592,.905),(s*.555,-.641,.848),(s*.555,-.641,.67)],.02)
    box('Arm pad',dash,(s*.555,-.425,.911),(.072,.322,.051))
    for y1,y2,z in [(-.745,-.717,.696),(.753,.514,.744)]:
        rod('Roof pillar',black,(s*.515,y1,z),(s*.515,y2,1.886),.022)
        rod('Socket',dash,(s*.515,y1,z),(s*.515,y1+(y2-y1)*.09,z+(1.886-z)*.09),.032)
    rod('Rear brace', black,(s*.515,-.736,.86),(s*.515,-.508,.672),.017)
box('Back bar',black,(0,-.723,1.072),(1.074,.045,.046))
box('Back panel', red,(0,-.732,.965),(.784,.047,.188),.021)
lettering('DENISON',ivory,(0,-.757,.963),.122,0)
box('Glass',glass,(0,.634,1.316),(1.033,.007,1.11),.002).rotation_euler.x=.207
for y,z in [(.738,.816),(.533,1.806)]:
    box('Seal',black,(0,y,z),(1.035,.024,.024))
loft('Canopy edging',rim,[(1.854,0,-.095,.567,.943),(1.868,0,-.095,.624,.992),
                       (1.894,0,-.095,.63,1)],power=.24)
loft('Canopy',ivory,[(1.886,0,-.095,.626,.996),(1.896,0,-.095,.639,1.005),
                    (1.931,0,-.095,.635,.999),(1.959,0,-.095,.585,.942),
                    (1.974,0,-.095,.417,.716)],power=.25)
for x in [-.38,-.19,0,.19,.38]:
    box('Canopy rib',ivory,(x,-.095,1.973),(.039,1.428,.017),.008)

# Steering wheel plane, controls and dashboard.
box('Dashboard',black,(0,.532,.739),(1.058,.202,.21),.046)
box('Dash top',dash,(0,.561,.841),(1.088,.226,.049),.02)
box('Locker',dash,(.295,.425,.742),(.38,.03,.144))
box('Latch',steel,(.295,.404,.778),(.089,.018,.018))
for x in [.195,.38]:
    hoop('Cup holder',tire,(x,.549,.867),(0,0,1),.061,.009)
    rod('Recess',tire,(x,.549,.862),(x,.549,.867),.058,n=24)
box('Instrument cluster',tire,(-.268,.449,.856),(.302,.093,.123),.034)
box('Display',black,(-.268,.399,.852),(.253,.019,.088))
led = finish('LED', '72dec1')
for j in range(5):
    box('Charge',led,
        (-.235+j*.018,.387,.852),(.012,.007,.025))
lettering('00',ivory,(-.317,.386,.851),.069,0)
for x in [-.369,-.177]:
    box('Pedal',dash,(x,.432,.401),(.083,.035,.124)).rotation_euler.x=-.42
cx = -.27
hub = Vector((cx,.294,1.056))
axis = Vector((0,-.6,.8))
up = Vector((0,.8,.6))
rod('Column',black,hub-axis*.482,hub,.033)
rod('Boss',dash,hub-axis*.096,hub,.062)
hoop('Steering wheel',tire,hub,axis,.17,.016)
for a in [.2,pi-.2,1.5*pi]:
    rod('Steering spoke',dash,hub-axis*.014,hub+Vector((.166*cos(a),0,0))+up*(.166*sin(a)),.019)
rod('Horn',black,hub-axis*.018,hub+axis*.022,.065,n=32)
rod('Horn inlay',red,hub+axis*.022,hub+axis*.024,.045,n=32)
lettering('D',ivory,hub+axis*.026,.074,0).rotation_euler.x=.644

# Seated student ambassador. Separate head for the eye-level camera.
egg('Hips',jeans,(cx,-.327,.863),(.194,.173,.103),guide)
loft('Jacket',fabric,[
    (.866,0,-.343,.16,.101),(.897,0,-.339,.184,.119),(.974,0,-.34,.181,.137),
    (1.115,0,-.342,.17,.124),(1.21,0,-.331,.197,.132),(1.26,0,-.328,.194,.11),
    (1.297,0,-.324,.134,.088),(1.308,0,-.324,.08,.07)],guide,.86,pos=(cx,0,0))
for z in [.907,.922]:
    hoop('Rib knit',wool,(cx,-.339,z),(0,0,1),.183,.005,guide).scale.y=.672
rod('Neck',skin,(cx,-.32,1.247),(cx,-.313,1.418),.063,guide)
for z,m,r in [(1.296,rim,.098),(1.306,wool,.092),(1.315,fabric,.083)]:
    hoop('Collar',m,(cx,-.317,z),(0,0,1),r,.01,guide).scale.y=.85
placket = [(cx,y,z) for z,y in [(.92,-.213),(.974,-.203),(1.115,-.218),
                               (1.21,-.199),(1.26,-.218),(1.293,-.235)]]
tube('Placket',rim,placket,.004,guide)
for z,y in [(1.242,-.21),(1.177,-.204),(1.112,-.215),(1.047,-.209),(.982,-.202)]:
    egg('Snap',steel,(cx,y,z),(.008,.006,.008),guide,10)
lettering('D',wool,(cx-.082,-.206,1.195),.085,pi,guide).rotation_euler.z=pi+.29
for s in [-1,1]:
    x = cx+s*.104
    knee = (x,.078,.776)
    rod('Thigh',jeans,(x,-.349,.868),knee,.094,guide,.078)
    egg('Knee',jeans,knee,(.078,.079,.079),guide)
    rod('Shin',jeans,knee,(x,.201,.441),.077,guide,.055)
    rod('Cuff',dash,(x,.188,.475),(x,.201,.439),.061,guide)
    box('Sole',ivory,(x,.259,.345),(.137,.277,.043),.02,guide)
    egg('Sneaker',wool,(x,.257,.389),(.069,.14,.057),guide)
    egg('Heel',fabric,(x,.173,.403),(.066,.057,.052),guide)
    for y in [.246,.269,.292]:
        rod('Lace',ivory,(x-.043,y,.435),(x+.043,y,.435),.005,guide)
    shoulder = Vector((cx+s*.17,-.323,1.219))
    elbow = Vector((cx+s*.226,-.036,1.029))
    grip = hub+Vector((s*.159,0,0))+up*.059
    d = (grip-elbow).normalized()
    egg('Shoulder',wool,shoulder,(.083,.088,.083),guide)
    rod('Sleeve',wool,shoulder,elbow,.084,guide,.064)
    egg('Elbow',wool,elbow,(.065,.066,.064),guide)
    rod('Forearm',wool,elbow,grip-d*.083,.066,hands,.053)
    for a,b,m in [(.102,.082,fabric),(.082,.073,wool),(.073,.052,fabric)]:
        rod('Wristband',m,grip-d*a,grip-d*b,.052,hands)
    rod('Wrist',skin,grip-d*.055,grip,.039,hands)
    egg('Grip',skin,grip,(.046,.052,.056),hands)
    egg('Thumb',skin,grip+Vector((-s*.034,-.019,.021)),(.023,.032,.028),hands)
    for k in range(3):
        egg('Finger',skin,grip+Vector((-s*.019,.032,.021-k*.022)),(.028,.023,.015),hands,12)

loft('Face',skin,[
    (1.334,0,-.264,.039,.054),(1.354,0,-.274,.083,.088),
    (1.394,0,-.292,.124,.124),(1.447,0,-.298,.146,.141),
    (1.52,0,-.302,.151,.146),(1.599,0,-.306,.14,.132),
    (1.654,0,-.321,.109,.119),(1.677,0,-.328,.062,.071)],head,.91,pos=(cx,0,0))
egg('Hair',hair,(cx,-.379,1.526),(.164,.132,.149),head,24)
for j in range(11):
    a = j*pi/10
    egg('Curl',hair,(cx+.139*cos(a),-.318-.157*sin(a),1.475+.012*cos(j*3)),
        (.043,.048,.056),head)
for s in [-1,1]:
    x = cx+s*.058
    egg('Ear',skin,(cx+s*.147,-.299,1.456),(.032,.029,.044),head)
    egg('Ear stud',ivory,(cx+s*.168,-.278,1.437),(.008,.008,.008),head)
    egg('Iris',ink,(x,-.164,1.483),(.014,.01,.021),head)
    egg('Catchlight',ivory,(x-.004,-.155,1.49),(.004,.003,.005),head,10)
    tube('Brow',hair,[(cx+s*dx,y,z) for dx,y,z in [
        (.034,-.157,1.527),(.049,-.161,1.532),(.063,-.166,1.532),(.079,-.175,1.526)]],.005,head)
    for dx,z in [(.064,1.439),(.076,1.447),(.087,1.438)]:
        egg('Freckle',cheek,(cx+s*dx,-.158-dx*dx*3.15,z),(.0035,.0035,.0035),head,10)
    for i in range(3):
        egg('Curl',hair,(cx+s*(.146-i*.015),-.285+i*.034,1.515+i*.014),(.031,.032,.035),head)
egg('Nose',skin,(cx,-.153,1.446),(.022,.021,.019),head)
tube('Smile',hair,[(cx+i*.009,-.163-.00057*i*i,1.399+.001*i*i) for i in range(-4,5)],.004,head)
loft('Ball cap', fabric, [
    (1.555,0,-.326,.172,.178),(1.59,0,-.328,.181,.189),
    (1.662,0,-.332,.158,.169),(1.71,0,-.339,.107,.126),
    (1.733,0,-.341,.044,.055)],head,1,pos=(cx,0,0))
egg('Button',rim,(cx,-.341,1.733),(.021,.021,.012),head)
egg('Visor',fabric,(cx,-.17,1.568),(.167,.118,.014),head,32).rotation_euler.x=-.051
lettering('D',ivory,(cx,-.145,1.631),.104,pi,head).rotation_euler.x=1.233
group('Eye', (cx,-.16,1.483),guide)

bpy.context.view_layer.update()
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(out/'VisitorCart.blend'))


