import {lightLevel} from './town-plan.js?v=2';

// A shop window throws a widening patch from the threshold onto the walking line.
// Stamp coordinates measure grid cells across the frontage and out into the lane.
function windowSpill() {
  const stamp = document.createElement('canvas');
  stamp.width = 104;
  stamp.height = 84;
  const brush = stamp.getContext('2d');
  const pixels = brush.createImageData(stamp.width, stamp.height);
  for (let row = 0; row < stamp.height; row++) {
    const depth = 1.8 * (row + .5) / stamp.height - .15;
    const width = .43 + .27 * Math.max(0, depth);
    const tail = Math.max(0, 1 - Math.max(0, depth) / 1.65);
    const start = Math.min(1, Math.max(0, (depth + .15) / .2));
    for (let col = 0; col < stamp.width; col++) {
      const across = 2.6 * ((col + .5) / stamp.width - .5);
      const spread = Math.exp(-1.25 * (across / width) ** 2);
      const i = (row * stamp.width + col) * 4;
      pixels.data.set([255, 172, 86, 156 * spread * start * tail ** 1.6], i);
    }
  }
  brush.putImageData(pixels, 0, 0);
  return stamp;
}

let spill;
export function frontageReflections(town, festival, pavement) {
  const cells = new Map(town.roads.map(road => [String(road.cell), road.p]));
  const [ox, oy] = cells.get('0,0');
  const [xx, xy] = cells.get('1,0');
  const [yx, yy] = cells.get('0,1');
  const sources = [];
  town.buildings.forEach(({frontage, venue}, index) => {
    if (!frontage) return;
    const [x, y, dx, dy] = frontage;
    const scale=town.buildings[index].scale??1;
    const xx0=x+dx*.475*scale, yy0=y+dy*.475*scale;
    const cx=ox+(xx-ox)*xx0+(yx-ox)*yy0, cy=oy+(xy-oy)*xx0+(yy-oy)*yy0;
    const nx = dx*(xx-ox) + dy*(yx-ox), ny = dx*(xy-oy) + dy*(yy-oy);
    const tx = -dy*(xx-ox) + dx*(yx-ox), ty = -dy*(xy-oy) + dx*(yy-oy);
    // The fitted front edge is .475 cells from the plot center.
    const matrix = [tx*scale, ty*scale, nx, ny, cx, cy];
    sources.push({index, matrix, step: festival.buildings[index].step,
                  intensity: venue.includes('house') ? .68 : .96});
  });
  const stamp = (spill ??= windowSpill());
  const layer = document.createElement('canvas');
  layer.width = town.width;
  layer.height = town.height;
  const brush = layer.getContext('2d');
  let lastSales, lastSettled;
  return function draw(ctx, sales, settled, depth, patch) {
    if (!sales || !settled) return;
    if (patch || sales !== lastSales || settled !== lastSettled) {
      if(patch){
        // Include a border for the final bilinear resampling.
        brush.save();brush.beginPath();
        const {x,y,rx,ry}=patch;
        brush.rect(Math.floor(x)-rx-6,Math.floor(y)-ry-6,2*rx+12,2*ry+12);
        brush.clip();
      }
      brush.clearRect(0, 0, layer.width, layer.height);
      for (const source of sources) {
        if (source.index >= settled || source.step >= sales+1) continue;
        if(patch && (Math.abs(source.matrix[4]-patch.x)>patch.rx+90 ||
          Math.abs(source.matrix[5]-patch.y)>patch.ry+50))continue;
        brush.setTransform(...source.matrix);
        brush.globalAlpha = source.intensity * lightLevel(sales,source.step);
        brush.drawImage(stamp, -1.3, -.15, 2.6, 1.8);
      }
      brush.resetTransform();
      brush.globalAlpha = 1;
      brush.globalCompositeOperation = 'destination-in';
      brush.drawImage(pavement, 0, 0);
      brush.globalCompositeOperation = 'source-over';
      if(patch)brush.restore();
      lastSales = patch?undefined:sales;
      lastSettled = settled;
    }
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(layer, 0, 0);
    if (depth) {
      ctx.globalAlpha = .32*depth;
      ctx.drawImage(layer, 0, 0);
    }
    ctx.restore();
  };
}
