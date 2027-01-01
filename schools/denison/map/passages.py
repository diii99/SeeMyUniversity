"""Web-only passage estimates on the two fitted West Quad grids."""
import numpy as np

def grid(x,y,a):
    return np.array([[np.cos(a),-np.sin(a),0],[np.sin(a),np.cos(a),0],[0,0,1]]),np.array([x,y,0])

smith=grid(-532.407,65.769,-.144361)
curtis=grid(-447.788,51.286,-.146203)

def cut(name,xyz,f,c):
    if name=='Smith':
        (rot,origin),left,right,y,r,top=smith,-5.68,.04,2.1,1.68,12.44
    elif name=='Curtis Dining':
        (rot,origin),left,right,y,r,top=curtis,-22.47,-12.73,3.8,1.85,12.48
    else:
        (rot,origin),left,right,y,r,top=smith,9.8,10.5,2.1,1.68,11.5
    local=(xyz-origin)@rot
    tri=local[f]
    lo,hi=tri.min(1),tri.max(1)
    hit=((hi[:,0]>left-.26)&(lo[:,0]<right+.26)&(hi[:,1]>y-r)&
         (lo[:,1]<y+r)&(lo[:,2]<top+.49)&(hi[:,2]>9))
    if not hit.any():return xyz,f,c
    # Keep every fragment outside the convex opening, including crossing triangles.
    planes=[(1,0,0,right+.26),(-1,0,0,.26-left),(0,1,0,y+r),(0,-1,0,r-y),(0,0,-1,-9)]
    profile=[(y-r,top),(y+r,top)]
    if name=='Smith':
        profile=[(y+t,top+.48*(1-(t/r)**2)) for t in np.linspace(-r,r,13)]
    for (a,b),(d,e) in zip(profile,profile[1:]):
        slope=(e-b)/(d-a)
        planes.append((0,-slope,1,b-slope*a))
    pieces=[]
    colors=[]
    def emit(poly,color):
        for i in range(1,len(poly)-1):
            pieces.append([poly[0],poly[i],poly[i+1]])
            colors.append(color)
    for t,color in zip(tri[hit],c[hit]):
        poly=list(t)
        for *normal,limit in planes:
            if not poly:break
            inside,outside=[],[]
            for a,b in zip(poly[-1:]+poly[:-1],poly):
                da,db=np.dot(normal,a)-limit,np.dot(normal,b)-limit
                if (da>0)!=(db>0):
                    p=a+(b-a)*da/(da-db)
                    inside.append(p)
                    outside.append(p)
                (outside if db>0 else inside).append(b)
            emit(outside,color)
            poly=inside
    if name!='West court':
        brick=[80,32,21,254]
        arch=[(y-r,9),*profile,(y+r,9)]
        for a,b in zip(arch,arch[1:]):
            emit([(left,*a),(left,*b),(right,*b),(right,*a)],brick)
        z=10.14 if name=='Smith' else 9.345
        start,end=(-6.1,1.1) if name=='Smith' else (-23.4,-12.47)
        emit([(start,y-r,z),(end,y-r,z),(end,y+r,z),(start,y+r,z)],[154,132,105,255])
    if not pieces:return xyz,f[~hit],c[~hit]
    p=np.asarray(pieces).reshape(-1,3)@rot.T+origin
    return (np.vstack([xyz,p]),np.vstack([f[~hit],np.arange(len(p)).reshape(-1,3)+len(xyz)]),
            np.vstack([c[~hit],colors]).astype('u1'))


def approaches(field,x,y,scale):
    # Match the existing walk at the lawn and turn north to the Curtis opening.
    from PIL import Image,ImageDraw
    mask=Image.new('1',field.shape[:2])
    for (rot,origin),points in [
        (smith,[(-13,2.1),(-5,2.1),(7,2.1),(14,1.45)]),
        (curtis,[(-44,2.3),(-32,2.3),(-26,3.8),(-22,3.8)])]:
        line=[]
        for u,v in points:
            east,north,_=rot@[u,v,0]+origin
            line.append((round((east-x)*scale),round((300+y-north)*scale)))
        ImageDraw.Draw(mask).line(line,1,width=round(2.9*scale),joint='curve')
    field[np.asarray(mask)]=[198,148,106]


# Place the shared picnic sets on Smith's upper forecourt, west of the stair.
TABLES=(17.4,20.7,24.0)
DECK=11.89

def picnic_transform(index):
    rot,origin=smith
    mat=np.eye(4)
    mat[:3,:3]=rot
    mat[:3,3]=origin+rot@[TABLES[index],12.5,DECK]
    return mat

def smith_terrace():
    rot,origin=smith
    corners=[(15.85,10.6),(26.13,10.6),(26.13,14.4),(15.85,14.4)]
    xyz=np.array([(u,v,z) for z in (11.25,DECK) for u,v in corners])@rot.T+origin
    faces=[(4,5,6),(4,6,7),(0,2,1),(0,3,2)]
    for i in range(4):
        j=(i+1)%4
        faces.extend([(i,j,j+4),(i,j+4,i+4)])
    return xyz,np.array(faces),np.tile(np.array([164,142,114,255],'u1'),(len(faces),1))

def landing_access(v,f,c):
    """End the two horizontal bars on existing posts beside the level terrace."""
    left,right=10.38025,13.13075
    t=v[f]
    rail=(np.abs(t[:,:,0]-26.308)<.03).all(1)&(t[:,:,2].min(1)>11.84)
    lo,hi=t[:,:,1].min(1),t[:,:,1].max(1)
    bars=rail&(lo>=8.97)&(hi<=14.54)&((hi-lo)>5.5)
    pickets=rail&(lo>left)&(hi<right)
    assert bars.sum()==16 and pickets.any()
    a,b=v.copy(),v.copy()
    a[:,1]=np.minimum(a[:,1],left)
    b[:,1]=np.maximum(b[:,1],right)
    keep=~(bars|pickets)
    return (np.vstack([v,a,b]),np.vstack([f[keep],f[bars]+len(v),f[bars]+2*len(v)]),
            np.vstack([c[keep],c[bars],c[bars]]))
