"""Small binary glTF writer for static campus layers with shared indexed vertices."""
import gzip, json, struct
import numpy as np

class Model:
    def __init__(self):
        self.binary=bytearray()
        self.doc=dict(asset=dict(version='2.0',generator='Denison • Blender evaluated map'),
                      scenes=[dict(nodes=[])],scene=0,nodes=[],meshes=[],bufferViews=[],accessors=[])

    def buffer(self,arr,kind,component,normalized=False):
        arr=np.ascontiguousarray(arr)
        assert np.isfinite(arr).all() and arr.size
        data=self.binary
        data.extend(b'\0'*(-len(data)%4))
        item=dict(bufferView=len(self.doc['bufferViews']),componentType=component,
                  type=kind,count=len(arr),normalized=normalized)
        if kind=='VEC3' and component==5126:
            item.update(min=arr.min(0).tolist(),max=arr.max(0).tolist())
        self.doc['bufferViews'].append(dict(buffer=0,byteLength=arr.nbytes,byteOffset=len(data)))
        data.extend(arr.tobytes())
        self.doc['accessors'].append(item)
        return len(self.doc['accessors'])-1

    def mesh(self,name,xyz,faces,colors=None):
        assert faces.min()>=0 and faces.max()<len(xyz)
        index=len(self.doc['nodes'])
        self.doc['nodes'].append(dict(name=name,mesh=index))
        self.doc['scenes'][0]['nodes'].append(index)
        p=xyz[:,[0,2,1]].astype('<f4')
        p[:,2]*=-1
        attributes=dict(POSITION=self.buffer(p,'VEC3',5126))
        if colors is not None:
            assert len(colors)==len(xyz)
            attributes['COLOR_0']=self.buffer(colors.astype('u1'),'VEC4',5121,True)
        indices=self.buffer(faces.astype('<u4').reshape(-1),'SCALAR',5125)
        self.doc['meshes'].append(dict(primitives=[dict(attributes=attributes,indices=indices)]))

    def save(self,path):
        self.binary.extend(b'\0'*(-len(self.binary)%4))
        self.doc['buffers']=[dict(byteLength=len(self.binary))]
        doc=json.dumps(self.doc,separators=(',',':')).encode()
        doc+=b' '*(-len(doc)%4)
        size=28+len(doc)+len(self.binary)
        header=struct.pack('<4sIII4s',b'glTF',2,size,len(doc),b'JSON')
        path.write_bytes(gzip.compress(header+doc+struct.pack('<I4s',len(self.binary),b'BIN\0')+self.binary,4,mtime=0))
