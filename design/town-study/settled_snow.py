"""Turn paired Blender exposures into two transparent layers of settled snow."""
import numpy as np
from PIL import Image, ImageFilter


def softened(values, radius):
    mask = Image.fromarray(np.uint8(np.clip(values, 0, 1)*255))
    return np.asarray(mask.filter(ImageFilter.GaussianBlur(radius)), dtype=np.float32)/255


def snow_layers(bare, snowy, woodland, walkway, scale=1):
    # The Blender material deposits only on exposed geometry. Its change in
    # light and colour separates receiving surfaces from water, shopfronts and sky.
    dry = np.asarray(bare.convert('RGBA'), dtype=np.float32)
    wet = np.asarray(snowy.convert('RGB'), dtype=np.float32)
    delta = np.max(np.abs(wet-dry[:, :, :3]), axis=2)
    coverage = np.clip((delta-3)/15, 0, 1)
    coverage *= dry[:, :, 3]/255
    coverage = .72*coverage + .28*softened(coverage, .85*scale)
    ground = woodland is not None
    if ground:
        coverage *= 1-.86*walkway
    # Texture is fixed in the bake, so each donation grows the same patches.
    rng = np.random.default_rng(202612)
    drift = np.zeros(delta.shape, dtype=np.float32)
    for spacing, amount in ((73, .54), (28, .31), (9, .15)):
        spacing = round(spacing*scale)
        h, w = delta.shape
        knots = rng.integers(0, 256, (h//spacing+2, w//spacing+2), dtype=np.uint8)
        pattern = Image.fromarray(knots).resize(bare.size, Image.Resampling.BICUBIC)
        drift += amount*(np.asarray(pattern, dtype=np.float32)/127.5-1)
    light = wet @ np.array([.22, .69, .09], dtype=np.float32)
    relief = light - np.asarray(Image.fromarray(light.astype('uint8')).filter(
        ImageFilter.GaussianBlur(2*scale)), dtype=np.float32)
    tone = np.clip(light*(1.24 if ground else 1.08) + (36 if ground else 97)
                   + .65*relief, 0, 232)
    # The continuous hillside is a separate object pass. Preserve baked shade
    # under trees, while the open glades collect a softer blanket than the crowns.
    if ground:
        clearing = softened(woodland, 7*scale)
        ground_light = dry[:, :, :3] @ np.array([.22, .69, .09], dtype=np.float32)
        floor_tone = 24 + 1.25*ground_light + 18*clearing + 3*drift
        tone = tone*(1-woodland) + floor_tone*woodland
        coverage = np.maximum(coverage, woodland*(.52+.31*clearing+.12*drift))
    for stage, height, threshold in [('dusting', 1, .60), ('deep', 3, .12)]:
        weight = np.clip((coverage-threshold + drift*(.54 if stage=='dusting' else .09))
                         /(1-threshold), 0, 1)
        alpha = weight * (.66 if stage=='dusting' else .98)
        # A shaded lip at the receiving surface, with a brighter crown lifted
        # towards the camera top. Sprite atlas cells have transparent gutters.
        layer = Image.new('RGBA', bare.size)
        for rise in range(height+1):
            level = tone - (height-rise)*(7 if ground else 13)
            swatch = np.dstack((level+5, level+3, level, alpha*255))
            patch = Image.fromarray(np.uint8(np.clip(swatch, 0, 255)))
            layer.alpha_composite(patch, dest=(0, -round(rise*scale)))
        yield stage, layer
