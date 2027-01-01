"""Verify the legibility of the evaluated, transformed sign faces before packing."""
import numpy as np


def shepardson_letters(vertices, faces, colors, body):
    """Re-space the evaluated inscription in wall-local metres for the map."""
    assert body == 'SHEPARDSON HALL'
    # Each glyph occupies a disjoint horizontal interval. Merge overlapping
    # triangle spans so counters and side faces move with their front caps.
    x = vertices[faces, 0]
    spans = []
    for left, right in sorted(zip(x.min(1), x.max(1))):
        if not spans or left > spans[-1][1]:
            spans.append([left, right])
        else:
            spans[-1][1] = max(spans[-1][1], right)
    first, second = body.split()
    assert len(spans) == len(first + second)
    # The original origin is 1.25 m left of centre on the 16.45 m end wall,
    # 2.52 m above the lobby datum. Keep the sloping site's original frame.
    v = vertices.copy()
    for line, baseline in [(spans[:len(first)], .99), (spans[len(first):], .36)]:
        start = -6.05
        for left, right in line:
            mask = (vertices[:, 0] >= left) & (vertices[:, 0] <= right)
            v[mask, 0] = start + vertices[mask, 0] - left
            v[mask, 1] = baseline + vertices[mask, 1] * 1.32
            start += right - left + .20
    # Pale metal faces over dark returns. Keep the back clear of the brick.
    back, front = vertices[:, 2].min(), vertices[:, 2].max()
    assert front > back
    v[:, 2] = back + 2 * (vertices[:, 2] - back)
    c = colors.copy()
    c[(vertices[faces, 2] > front - .0001).all(1), :3] = [126, 120, 106]
    return v, faces, c


def placement(layer,label,transform):
    # Move the type clear of the projecting trim in the web copy only.
    offset={('Sunset entrance','Sunset House'):.027,
            ('Brownstone residences','Cast lettering'):.058}.get((layer,label),0)
    mat=np.array(transform,dtype='f4')
    mat[:3,3]+=mat[:3,2]*offset
    if layer=='Hoaglin' and label.split('.')[0] in ('ANN & THOMAS','H O A G L I N','WELLNESS CENTER'):
        if label.endswith('.001'):
            # Lift the south group above the lintel, retaining its line spacing.
            mat[2,3]+=.335
        else:
            # Centre the intake-court group within the 2.083 m end pier.
            mat[:3,3]-=.45*mat[:3,0]
            mat[:3,0]*=.745
    return mat


def inspect_front(vertices, faces, surrounding):
    # Cast normal to the inscription from half a metre in front, at the
    # centroid of each front cap. Counters and holes contain no samples.
    high=vertices[:,2].max()
    caps=vertices[faces]
    centres=caps[(caps[:,:,2] > high-.0001).all(axis=1)].mean(axis=1)
    assert len(centres), 'No letter caps'
    extents=np.array([vertices.min(0),vertices.max(0)])
    seen=np.full(len(centres),-np.inf)
    for points,indices in surrounding:
        if np.any(points.max(0)[:2]<extents[0,:2]) or np.any(points.min(0)[:2]>extents[1,:2]):continue
        tris=points[indices]
        lo,hi=tris.min(1),tris.max(1)
        keep=(lo[:,:2]<extents[1,:2]).all(1)&(hi[:,:2]>extents[0,:2]).all(1)&(hi[:,2]>-.22)&(lo[:,2]<.5)
        for a,b,c in tris[keep]:
            ab,ac=b-a,c-a
            det=ab[0]*ac[1]-ab[1]*ac[0]
            if abs(det)<1e-10:continue
            x,y,_=(centres-a).T
            u=(x*ac[1]-y*ac[0])/det
            v=(y*ab[0]-x*ab[1])/det
            h=a[2]+u*ab[2]+v*ac[2]
            mask=(u>=0)&(v>=0)&(u+v<=1)&(h<.5)
            seen[mask]=np.maximum(seen[mask],h[mask])
    return len(seen),int((seen>high-.001).sum()),np.percentile(seen[np.isfinite(seen)],[0,50,100]).round(4).tolist() if np.isfinite(seen).any() else []


def check(layout,mesh):
    for layer,entries in layout['layers'].items():
        for i,label,t in entries:
            name=layout['meshes'][i][0]
            if not (str(i) in layout['fonts'] or name.startswith(('Inscription','Frieze','Silverstein / letters','Taylor / letters','Hall inscription')) or name.isupper()):continue
            v,f,_=mesh(i)
            def neighbors():
                inv=np.linalg.inv(placement(layer,label,t))
                for j,other,matrix in entries:
                    if j==i or not layout['meshes'][j][2]:continue
                    xyz,tri,_=mesh(j)
                    rel=inv @ placement(layer,other,matrix)
                    yield xyz @ rel[:3,:3].T+rel[:3,3],tri
            total,blocked,depth=inspect_front(v,f,neighbors())
            if layer=='Shepardson':
                # Two complete rows at the uphill end, with no ink in the gap.
                top = v[:, 1] > .68
                assert top.any() and (~top).any()
                assert v[top, 1].min() - v[~top, 1].max() > .16
                for row, width in [(v[top], 4.18), (v[~top], 1.50)]:
                    assert abs(row[:, 0].min() + 6.05) < .01
                    assert abs(np.ptp(row[:, 0]) - width) < .08
                assert depth and -.02 < depth[0] <= depth[-1] < -.01
            yield layer,label,total,blocked,depth


if __name__=='__main__':
    from pack import layout,mesh
    errors=[]
    for layer,label,total,blocked,depth in check(layout,mesh):
        print(layer,label,total,blocked,depth)
        # The open mortar joint is 41.5 mm deeper than the slab surface.
        # The glazing recess is deeper still. Test the two offsets independently.
        limit=-.065 if label.endswith('.001') else -.085
        if blocked or (layer=='Hoaglin' and (not depth or depth[0]<limit)):errors.append(label)
    assert not errors,errors
