"""Terrain coordinates: u along the projection, v toward the viewer; distances in village units."""
import math
import numpy as np

def make_profile(bounds):
    # The nearest feasible riverbank lies beyond the foremost street on every sightline.
    samples = np.arange(-50, 50.051, .1)
    edge = np.full(samples.shape,-4.)
    for a,b,c,d in bounds:
        lo=np.maximum(math.sqrt(2)*a-samples, samples-math.sqrt(2)*d)
        hi=np.minimum(math.sqrt(2)*c-samples, samples-math.sqrt(2)*b)
        edge=np.maximum(edge,np.where(lo<=hi,hi,-4.))
    edge=np.maximum.reduce([np.roll(edge,i) for i in range(-15,16)])
    # Wide alluvial bends, a protected narrow shoulder and a broad meadow opposite the square.
    knots=[(-50,4),(-27,4),(-20,7.5),(-14,13.1),(-9,16.2),(-4,17.0),(1,16.5),(7,16.6),(11,16.8),(17,12.3),(25,9.8),(50,10)]
    base=np.maximum(np.interp(samples,*zip(*knots)),edge+1.05)
    taper=np.exp(-.5*(np.arange(-24,25)/10)**2);taper/=taper.sum()
    near=np.convolve(np.pad(base,24,mode='edge'),taper,'valid')+.18
    def banks(u):
        x=min(len(near)-1.001,max(0,(u+50)*10));i=int(x)
        inner=near[i]+(near[i+1]-near[i])*(x-i)+.12*math.sin(.83*u)+.055*math.sin(1.73*u+.2)
        return inner,85.
    return banks
