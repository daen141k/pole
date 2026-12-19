"""Offline casting process. Run from repository root with the Wikimedia STL in .work/scans."""
from pathlib import Path
import numpy as np
import manifold3d as md
import trimesh as tr
from trimesh.ray.ray_pyembree import RayMeshIntersector
from scipy.spatial import cKDTree
from scipy.spatial.transform import Rotation
import scipy.sparse as sp

raw=tr.load('.work/scans/Rodin.stl', process=False)
raw.update_faces(np.arange(12,len(raw.faces)))
raw.remove_unreferenced_vertices()
raw.merge_vertices()
assert raw.is_volume
v=raw.vertices
raw.vertices=np.c_[-v[:,2]+.16,-v[:,1]-19.3,-v[:,0]-.21] @ Rotation.from_euler('z',-.181).as_matrix().T * .14
body=md.Manifold(md.Mesh(raw.vertices.astype('f'),raw.faces.astype('uint32')))
body=body.trim_by_plane([0,1,0],-1.465)
print(body.status(),body.num_tri(),flush=True)
d=body.to_mesh()
head=tr.Trimesh(d.vert_properties,d.tri_verts)
mesh=head.simplify_quadric_decimation(face_count=266000,aggression=5)
print(mesh,mesh.bounds,mesh.is_volume,flush=True)
body=md.Manifold(md.Mesh(mesh.vertices.astype('f'),mesh.faces.astype('uint32')))
assert body.num_tri()>0
normals=mesh.vertex_normals.copy()
adj=mesh.edges_unique
M=sp.coo_matrix((np.ones(len(adj)),adj.T),shape=(len(normals),)*2).tocsr()
M+=M.T
M=sp.diags(1/np.asarray(M.sum(axis=1)).ravel()) @ M
def blur(val,a,n):
    for _ in range(n):val=(1-a)*val+a*(M@val)
    return val
def unit(u):return u/np.maximum(np.linalg.norm(u,axis=1)[:,None],1e-8)
normals=unit(blur(normals,.38,1))
tree=cKDTree(mesh.vertices)
ray=RayMeshIntersector(head)
v=mesh.vertices
o=v+normals*.0035
a=unit(np.cross(normals,[.014,1,.043]))
b=np.cross(normals,a)
ao=np.zeros(len(v))
N=56
for j in range(N):
    r=(j+.5)/N
    t=j*2.39996323
    direction=(np.cos(t)*a+np.sin(t)*b)*np.sqrt(r)+np.sqrt(1-r)*normals
    ao+=ray.intersects_any(o,direction)/N
ao=np.clip(1.-blur(ao,.65,4)*1.48,.08,1.)
print('ambient',ao.min(),ao.mean(),flush=True)
scene=tr.Scene()
heights=[-1.062,-.735,-.381,-.045,.539,.928,1.8]
for i,y in enumerate(heights):
    body,cut=body.split_by_plane([0,1,0],y)
    d=cut.to_mesh()
    slab=tr.Trimesh(d.vert_properties,d.tri_verts,process=False)
    assert slab.is_watertight
    plane=abs(slab.face_normals[:,1])>.99999999
    plane &= np.ptp(slab.triangles[:,:,1],axis=1)<.000001
    for kind,idx in [('stone',~plane),('silver',plane)]:
        piece=slab.submesh([idx],append=True,repair=False)
        if kind=='stone':
            dist,nn=tree.query(piece.vertices,k=4)
            weights=1/np.maximum(dist,1e-7)**2
            weights/=weights.sum(axis=1,keepdims=True)
            piece.vertex_normals=unit((normals[nn]*weights[:,:,None]).sum(axis=1))
            luminance=(ao[nn]*weights).sum(axis=1)
            piece.visual.vertex_colors=np.c_[np.repeat((255*luminance[:,None]).round(),3,axis=1),np.full(len(nn),255)].astype('uint8')
        else:
            piece.vertex_normals=np.sign(piece.vertex_normals[:,1:2])*np.array([[0,1,0]])
        name=f'{kind}{i}'
        scene.add_geometry(piece,geom_name=name,node_name=name)
        print(name,piece.bounds[:,1],len(piece.faces),flush=True)
scene.export('.work/palim/raw.glb',include_normals=True)
