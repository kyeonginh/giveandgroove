"""Denoise the two opaque landscape passes in sRGB with Open Image Denoise."""
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

import numpy as np
from PIL import Image


def clean(folder, name):
    image = Image.open(folder / f'{name}.png').convert('RGB')
    width, height = image.size
    with TemporaryDirectory() as tmp:
        source, target = Path(tmp) / 'raw.pfm', Path(tmp) / 'filtered.pfm'
        with source.open('wb') as stream:
            stream.write(f'PF\n{width} {height}\n-1.0\n'.encode())
            (np.asarray(image, dtype='<f4')[::-1]/255).tofile(stream)
        subprocess.run(['oidnDenoise', '-d', 'cpu', '--ldr', str(source), '--srgb',
                        '-o', str(target), '--threads', '6'], check=True)
        with target.open('rb') as stream:
            for _ in range(3):
                stream.readline()
            pixels = np.fromfile(stream, dtype='<f4').reshape(height, width, 3)[::-1]
    Image.fromarray(np.uint8(np.clip(pixels, 0, 1)*255+.5)).save(folder / f'{name}-clean.png')


if __name__ == '__main__':
    for name in ('ground', 'snow'):
        clean(Path(sys.argv[1]), name)
