"""Generate seamless capillary slope and foam fields. Requires numpy, scipy, Pillow."""
from pathlib import Path
import numpy as np
from scipy.ndimage import map_coordinates, gaussian_filter
from scipy.spatial import cKDTree
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
rng = np.random.default_rng(814701)
size = 512
Y, X = np.indices((size, size))
def normalize(a):
    return (a - a.mean()) / a.std()

def field(scale, y=None):
    f = rng.normal(size=(size,size))
    return normalize(gaussian_filter(f, (scale if y is None else y, scale), mode="wrap"))

def warp(a, dx, dy):
    return map_coordinates(a, [Y + dy, X + dx], mode="grid-wrap", order=1)

def pack(name, *channels):
    pixels = np.clip(np.stack(channels,-1) * 255 + .5, 0, 255).astype('uint8')
    Image.fromarray(pixels).save(ROOT / 'assets' / name, optimize=True)

# Broad wind ripples with directionally biased short capillary wavelets.
freq = np.fft.fftfreq(size) * size
kx, ky = np.meshgrid(freq, freq)
k = np.sqrt(kx*kx + ky*ky + 1e-4)
spectrum = (np.exp(-110 / k**2) / k**3.8) * (.135 + .88 * (kx / k)**2) * np.exp(-k*k/15300)
spectrum = np.sqrt(spectrum)
h = np.fft.ifft2(np.fft.fft2(rng.normal(size=k.shape)) * spectrum).real
h = warp(normalize(h), 2.7 * field(18), 4.7 * field(29))
h += .09 * normalize(h)**2
dx, dy = np.roll(h,-1,1)-np.roll(h,1,1), np.roll(h,-1,0)-np.roll(h,1,0)
pack('ripples.png', .5+normalize(dx)*.153, .5+normalize(dy)*.149, .5+h*.16)

# Three scale ranges for the broken, air-filled leading edge of white water.
bendX = 12 * field(23) + 4 * field(8) + 1.4 * field(2) + .4 * field(.53)
bendY = 12 * field(23) + 4 * field(8) + 1.4 * field(2) + .4 * field(.53)
def bubbles(count, warp_factor):
    tree = cKDTree(rng.random((count,2)) * size, boxsize=size)
    near = tree.query(np.stack([(X+bendX*warp_factor)%size,(Y+bendY*warp_factor)%size],axis=-1),k=2)[0]
    return np.exp(-.32*(near[:,:,1]-near[:,:,0]))
coarse = normalize(warp(field(28) + .63 * field(12) + .22 * field(4),bendX,bendY))
fine = normalize(warp(field(5) + .7 * field(2) + .59 * field(.83) + .37 * field(.3), bendX, bendY))
cells = bubbles(750, .87)*.54 + bubbles(4200, .45)*.34 + bubbles(15000,.34)*.12
pack('foam.png', .5+.17*coarse, .5+.168*fine, cells)
