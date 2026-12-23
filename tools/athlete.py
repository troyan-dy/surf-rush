"""Build the wetsuit athlete's mesh and rig from the CC0 MakeHuman assets."""
import gzip
import json
from pathlib import Path
import struct
from urllib.request import urlretrieve

import numpy as np

repo = Path(__file__).resolve().parents[1]
src = repo / 'work' / 'mpfb'
src.mkdir(exist_ok=True, parents=True)
REV = '30c159e4632ce72a6c0c6ec9650987cf432608cc'
url = f'https://raw.githubusercontent.com/makehumancommunity/mpfb2/{REV}/src/mpfb/data/'
def data(path):
    f = src / Path(path).name
    if not f.exists():
        urlretrieve(url + path, f)
    return f

v, groups, faces = [], {}, []
for raw in data('3dobjs/base.obj').read_text().splitlines():
    a = raw.split()
    if not a:
        continue
    if a[0] == 'v':
        v.append(list(map(float, a[1:])))
    elif a[0] == 'g':
        group = a[1]
        groups[group] = set()
    elif a[0] == 'f':
        indices = [int(x.split('/')[0])-1 for x in a[1:]]
        groups[group].update(indices)
        if group == 'body':
            for j in range(2,len(indices)):
                faces.append([indices[0], indices[j-1],indices[j]])

p = np.array(v)
for target, weight in [
    ('caucasian-male-young',.69),
    ('asian-male-young',.19),
    ('african-male-young',.12),
    ('universal-male-young-maxmuscle-averageweight', .77),
    ('universal-male-young-maxmuscle-maxweight', .13),
    ('proportions/male-young-maxmuscle-averageweight-idealproportions',.61),
]:
    delta = np.loadtxt(data('targets/macrodetails/'+target+'.target.gz'))
    p[delta[:,0].astype(int)] += delta[:,1:4] * weight
body = sorted(groups['body'])
p[:,1] -= p[body,1].min()
p *= 1.825 / p[body,1].max()

def joint(group):
    return p[list(groups[group])].mean(0)
rig = json.loads(data('rigs/standard/rig.game_engine.json').read_text())
weights = json.loads(data('rigs/standard/weights.game_engine.json').read_text())['weights']

joints = {k: joint(val['head']['cube_name']) for k,val in rig.items() if k != 'Root'}
joints.update(eye_l=joint('joint-l-eye'),eye_r=joint('joint-r-eye'))
for k,pos in joints.items():
    if not k.startswith(('middle','ring','index','thumb','pinky')):
        print(k,pos.round(4))
joints = {k: pos.round(6).tolist() for k,pos in joints.items()}
keys = list(joints)
N = len(body)
inf = np.zeros((len(p),len(joints)))
for bone, data in weights.items():
    if bone not in keys:
        continue
    pairs = np.array(data)
    if len(pairs):
        inf[pairs[:,0].astype(int),keys.index(bone)] = pairs[:,1]
inf=inf[body,:]
bones=np.argsort(-inf,axis=1)[:,:4]
intensity=np.take_along_axis(inf,bones,axis=1)
assert (intensity.sum(1)>0).all()
intensity/=intensity.sum(1)[:,None]
# Smooth the tightly fitted suit, retaining fingertips, feet and face detail.
mesh = p[body].copy()
faces = np.searchsorted(body,faces)
edges = np.concatenate((faces[:,[0,1]],faces[:,[1,2]],faces[:,[2,0]]))
degree = np.bincount(edges[:,0])
blend = (mesh[:,1]>.10)&(mesh[:,1]<1.585)&(abs(mesh[:,0])<.56)
for _ in range(4):
    means=np.zeros_like(mesh)
    np.add.at(means,edges[:,0],mesh[edges[:,1]])
    means/=np.maximum(1,degree[:,None])
    mesh[blend] = .70*mesh[blend]+.30*means[blend]
# Joint map followed by tightly packed positions, four bone influences, and triangles.
meta = json.dumps(joints,separators=(',',':')).encode('ascii')
meta += b' '*(-len(meta)%4)
with (repo/'assets'/'rider.bin').open('wb') as file:
    file.write(struct.pack('<III',len(meta),N,len(faces)))
    file.write(meta)
    file.write(np.asarray(mesh,dtype='<f4').tobytes())
    file.write(np.asarray(bones,dtype='uint8').tobytes())
    file.write(np.asarray(intensity,dtype='<f4').tobytes())
    file.write(np.asarray(faces,dtype='<u2').tobytes())
print('Vertices and triangles',N,len(faces))
for a,b in [(1.74,1.825),(1.71,1.74),(1.66,1.7),(1.64,1.66),(1.63,1.64),(.01,.05)]:
    sample=mesh[(mesh[:,1]>a)&(mesh[:,1]<b)]
    print(a,b,sample.min(0).round(3),sample.max(0).round(3))
