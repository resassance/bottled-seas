import { BufferGeometry, Color, Float32BufferAttribute, Mesh, MeshLambertMaterial, MeshStandardMaterial } from 'three';

import type { ShipModel } from './catalog.ts';

type Palette = {
  keel: string;
  hull: string;
  shadow: string;
  trim: string;
  deck: string;
  deckShadow: string;
  rig: string;
  canvas: string;
  canvasShade: string;
  flag: string;
  glass: string;
};

type Hull = { rear: number; bow: number; beam: number; depth: number; deck: number };
type SquareSail = { x: number; bottom: number; top: number; half: number; emblem?: 'star' | 'stripe' | 'moon' };
export type ShipDetail = 'full' | 'board';

const voxel = 0.025;
const origin = [-24, -10, -16];
const dimensions = [49, 58, 33];
const volume = dimensions[0] * dimensions[1] * dimensions[2];

const timber: Palette = {
  keel: '#542b2c', hull: '#86402f', shadow: '#67342d', trim: '#dfaa63', deck: '#bc8452',
  deckShadow: '#995a39', rig: '#70432c', canvas: '#f3d5a1', canvasShade: '#e5ba87', flag: '#b95042', glass: '#ffd296',
};

const palettes: Record<ShipModel, Palette> = {
  rowboat: { ...timber, hull: '#a05435', trim: '#e1ad78', deck: '#bd8b57' },
  launch: { ...timber, hull: '#425b56', shadow: '#324b49', trim: '#d78f46', flag: '#ca573b', glass: '#cee9d7' },
  schooner: { ...timber, hull: '#397b72', shadow: '#2b6561', trim: '#b8d4a2', canvas: '#f0ead0', canvasShade: '#b5d0ba', flag: '#439e83' },
  brig: { ...timber, hull: '#345952', shadow: '#1c3f3b', trim: '#dfa36b', canvas: '#b95240', canvasShade: '#933b32', flag: '#f4cf8c' },
  frigate: { ...timber, hull: '#38526c', shadow: '#2b414f', trim: '#d1b584', canvas: '#e6e7d3', canvasShade: '#cbd3cf', flag: '#456381' },
  galleon: { ...timber, hull: '#723d32', shadow: '#4d3437', trim: '#f0bc68', canvas: '#f8deb3', canvasShade: '#dfad79', flag: '#b64d3d' },
  moonrunner: { ...timber, keel: '#342b4b', hull: '#594870', shadow: '#3d335b', trim: '#a99bc8', deck: '#75648c', deckShadow: '#61517a', rig: '#4a3d65', canvas: '#b5acd5', canvasShade: '#8d80b7', flag: '#406f7e', glass: '#91ebd5' },
  'sun-crown': { ...timber, keel: '#3f353a', hull: '#555363', shadow: '#3b3d50', trim: '#e8b44f', deck: '#a57b48', canvas: '#edd690', canvasShade: '#cea867', flag: '#86505f', glass: '#ffe48d' },
  'reef-skipper': { ...timber, keel: '#4c5140', hull: '#36857a', shadow: '#246356', trim: '#e9c185', canvas: '#e88163', canvasShade: '#bc594f', flag: '#ffedb5', glass: '#baedcb' },
  'aurora-cutter': { ...timber, keel: '#233241', hull: '#284d66', shadow: '#223d54', trim: '#d8b774', rig: '#514a52', canvas: '#97dac4', canvasShade: '#438c8c', flag: '#44a592', glass: '#e0f7bf' },
  'tea-junk': { ...timber, keel: '#443b30', hull: '#56634b', shadow: '#3e5247', trim: '#ebbf74', rig: '#754134', canvas: '#d6774f', canvasShade: '#ab4f43', flag: '#f6d396', glass: '#ffba82' },
  'lantern-skiff': { ...timber, keel: '#243b3c', hull: '#236f6b', shadow: '#174c50', trim: '#e7a855', rig: '#704535', canvas: '#f5e0b1', canvasShade: '#d5ab78', flag: '#a95536', glass: '#ffe080' },
  'free-breeze': { ...timber, keel: '#263454', hull: '#40567d', shadow: '#314365', trim: '#e4d4b2', deck: '#eccda0', deckShadow: '#cda77a', rig: '#805b4d', canvas: '#fcf1d2', canvasShade: '#d7e5db', flag: '#389cae' },
  'lagoon-waltz': { ...timber, keel: '#253c40', hull: '#285660', shadow: '#213e46', trim: '#e1a473', deck: '#cb9768', deckShadow: '#a66d51', rig: '#ad6244', canvas: '#f8e7ba', canvasShade: '#d5c59d', flag: '#b85141', glass: '#5a918b' },
};

class VoxelModel {
  private readonly cells = new Uint16Array(volume);
  private readonly colors = [''];
  private readonly colorIndices = new Map<string, number>();

  put(x: number, y: number, z: number, color: string): void {
    const point = [x - origin[0], y - origin[1], z - origin[2]];
    if (point.some((value, axis) => value < 0 || value >= dimensions[axis])) {
      throw new RangeError(`Voxel at ${x}, ${y}, ${z} is out of bounds`);
    }
    let index = this.colorIndices.get(color);
    if (index === undefined) {
      index = this.colors.push(color) - 1;
      this.colorIndices.set(color, index);
    }
    this.cells[this.index(point)] = index;
  }

  box(x: number, y: number, z: number, width: number, height: number, length: number, color: string): void {
    for (let column = x; column < x + width; column++) {
      for (let row = y; row < y + height; row++) {
        for (let depth = z; depth < z + length; depth++) this.put(column, row, depth, color);
      }
    }
  }

  private index(point: number[], size = dimensions): number {
    return point[0] + size[0] * (point[1] + size[1] * point[2]);
  }

  private downsample(step: number, size: number[]): Uint16Array {
    const colors = new Uint8Array(this.colors.length);
    const blocks = new Uint16Array(size[0] * size[1] * size[2]);
    for (let z = 0; z < size[2]; z++) {
      for (let y = 0; y < size[1]; y++) {
        for (let x = 0; x < size[0]; x++) {
          colors.fill(0);
          let dominant = 0;
          for (let sourceZ = z * step; sourceZ < Math.min((z + 1) * step, dimensions[2]); sourceZ++) {
            for (let sourceY = y * step; sourceY < Math.min((y + 1) * step, dimensions[1]); sourceY++) {
              for (let sourceX = x * step; sourceX < Math.min((x + 1) * step, dimensions[0]); sourceX++) {
                const color = this.cells[sourceX + dimensions[0] * (sourceY + dimensions[1] * sourceZ)];
                if (color && ++colors[color] > colors[dominant]) dominant = color;
              }
            }
          }
          blocks[x + size[0] * (y + size[1] * z)] = dominant;
        }
      }
    }
    return blocks;
  }

  geometry(step: number): BufferGeometry {
    const size = dimensions.map((count) => Math.ceil(count / step));
    const cells = step === 1 ? this.cells : this.downsample(step, size);
    const vertices: number[] = [];
    const normals: number[] = [];
    const faces: number[] = [];
    const colors: number[] = [];
    const palette = this.colors.map((color) => new Color(color || '#ffffff'));

    for (let axis = 0; axis < 3; axis++) {
      const u = (axis + 1) % 3;
      const v = (axis + 2) % 3;
      const width = size[u];
      const height = size[v];
      const mask = new Int16Array(width * height);
      const point = [0, 0, 0];
      const normal = [0, 0, 0];

      for (let slice = -1; slice < size[axis]; slice++) {
        for (let row = 0; row < height; row++) {
          for (let column = 0; column < width; column++) {
            point[u] = column;
            point[v] = row;
            point[axis] = slice;
            const before = slice >= 0 ? cells[this.index(point, size)] : 0;
            point[axis]++;
            const after = slice + 1 < size[axis] ? cells[this.index(point, size)] : 0;
            mask[row * width + column] = before && !after ? before : after && !before ? -after : 0;
          }
        }

        for (let row = 0; row < height; row++) {
          for (let column = 0; column < width; column++) {
            const offset = row * width + column;
            const shade = mask[offset];
            if (!shade) continue;
            let span = 1;
            while (column + span < width && mask[offset + span] === shade) span++;
            let rise = 1;
            while (row + rise < height && mask.subarray(offset + rise * width, offset + rise * width + span).every((cell) => cell === shade)) rise++;
            for (let step = 0; step < rise; step++) mask.fill(0, offset + step * width, offset + step * width + span);

            const start = vertices.length / 3;
            const color = palette[Math.abs(shade)];
            const brightness = axis === 1 ? (shade > 0 ? 1.06 : 0.78) : axis === 2 ? 0.95 : 0.88;
            normal[axis] = Math.sign(shade);
            point[axis] = slice + 1;
            for (const [cornerU, cornerV] of [[column, row], [column + span, row], [column + span, row + rise], [column, row + rise]]) {
              point[u] = cornerU;
              point[v] = cornerV;
              vertices.push(...point.map((value, coordinate) => (value * step + origin[coordinate]) * voxel));
              normals.push(...normal);
              colors.push(color.r * brightness, color.g * brightness, color.b * brightness);
            }
            if (shade > 0) faces.push(start, start + 1, start + 2, start, start + 2, start + 3);
            else faces.push(start, start + 2, start + 1, start, start + 3, start + 2);
          }
        }
      }
    }

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normals, 3));
    geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
    geometry.setIndex(faces);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

function halfBeam(x: number, hull: Hull): number {
  const foreTaper = Math.max(0, x - hull.bow + 12) * (hull.beam - 1) / 12;
  const aftTaper = Math.max(0, hull.rear + 5 - x) * (hull.beam - 2) / 9;
  return Math.max(1, hull.beam - Math.floor(foreTaper + aftTaper));
}

function makeHull(model: VoxelModel, hull: Hull, palette: Palette, open = false): void {
  for (let y = -hull.depth; y <= hull.deck; y++) {
    const inset = Math.max(0, -y - 1);
    for (let x = hull.rear + inset; x <= hull.bow - inset; x++) {
      const beam = Math.max(1, halfBeam(x, hull) - inset);
      for (let z = -beam; z <= beam; z++) {
        const side = Math.abs(z) === beam || x === hull.rear + inset || x === hull.bow - inset;
        if (open && y > -2 && !side) continue;
        let color = y < 0 ? palette.keel : (y === 1 ? palette.shadow : palette.hull);
        if (y === hull.deck) color = side ? palette.trim : (z % 3 === 0 ? palette.deckShadow : palette.deck);
        model.put(x, y, z, color);
      }
    }
  }
  for (const sign of [-1, 1]) {
    if (open) continue;
    for (let x = hull.rear; x <= hull.bow; x++) {
      const edge = halfBeam(x, hull) * sign;
      if (x % 3 === 0 || x === hull.rear || x === hull.bow) model.put(x, hull.deck + 1, edge, palette.rig);
      model.put(x, hull.deck + 2, edge, palette.trim);
    }
  }
}

function cabin(model: VoxelModel, x: number, y: number, length: number, half: number, height: number, palette: Palette): void {
  model.box(x, y, -half, length, height, half * 2 + 1, palette.hull);
  model.box(x - 1, y + height, -half - 1, length + 2, 1, half * 2 + 3, palette.trim);
  model.box(x, y + height + 1, -half, length, 1, half * 2 + 1, palette.deckShadow);
  for (let z = -half + 1; z < half; z += 2) model.put(x, y + 1, z, palette.glass);
  for (let side = x + 1; side < x + length - 1; side += 2) {
    model.put(side, y + 1, -half, palette.glass);
    model.put(side, y + 1, half, palette.glass);
  }
}

function guns(model: VoxelModel, hull: Hull, from: number, to: number, palette: Palette): void {
  for (let x = from; x <= to; x += 4) {
    const beam = halfBeam(x, hull);
    const y = hull.deck - 1;
    for (const sign of [-1, 1]) {
      const z = beam * sign;
      model.put(x, y, z, '#302c32');
      model.put(x, y + 1, z, palette.trim);
      model.put(x, y, z + sign, '#555058');
      model.put(x, y + 1, z + sign, '#49434a');
    }
  }
}

function mast(model: VoxelModel, x: number, deck: number, top: number, palette: Palette): void {
  model.box(x, deck + 1, -1, 2, top - deck, 2, palette.rig);
  model.box(x, top - 1, -1, 2, 1, 2, palette.trim);
  model.box(x - 4, top - 3, -1, 4, 2, 1, palette.flag);
  model.put(x - 5, top - 2, -1, palette.flag);
}

function sailMark(emblem: SquareSail['emblem'], center: number, across: number): boolean {
  if (emblem === 'stripe') return center === -2 || center === -3;
  if (emblem === 'star') return across === 0 && Math.abs(center) <= 3
    || center === 0 && Math.abs(across) <= 3
    || Math.abs(across) === 1 && Math.abs(center) === 1;
  if (emblem === 'moon') {
    const outerCircle = across * across + center * center <= 13;
    const innerCircle = (across - 2) * (across - 2) + (center - 1) * (center - 1) < 10;
    return outerCircle && !innerCircle;
  }
  return false;
}

function squareSail(model: VoxelModel, sail: SquareSail, palette: Palette): void {
  model.box(sail.x, sail.top + 1, -sail.half - 1, 1, 1, sail.half * 2 + 3, palette.rig);
  const middle = Math.floor((sail.bottom + sail.top) / 2);
  for (let y = sail.bottom; y <= sail.top; y++) {
    const fullness = 1 - Math.abs(y - middle) / (sail.top - middle + 1);
    const half = sail.half - Number(y === sail.bottom || y === sail.top);
    for (let z = -half; z <= half; z++) {
      const billow = Math.round(3 * fullness * (1 - (Math.abs(z) / (half + 2)) ** 2));
      const canvas = sailMark(sail.emblem, y - middle, z) ? palette.flag : z % 4 === 0 || y === sail.bottom ? palette.canvasShade : palette.canvas;
      model.box(sail.x + billow, y, z, 2, 1, 1, canvas);
    }
  }
}

function foreAftSail(model: VoxelModel, x: number, bottom: number, height: number, length: number, palette: Palette): void {
  for (let row = 0; row < height; row++) {
    const span = length - Math.floor(row * (length - 2) / height);
    for (let offset = 1; offset <= span; offset++) {
      const edge = offset === span || row === 0;
      const z = Math.round(2 * Math.sin(offset * Math.PI / (length + 2)) * Math.sin(row * Math.PI / height));
      model.box(x - offset, bottom + row, z, 1, 1, 2, edge || offset % 4 === 1 ? palette.canvasShade : palette.canvas);
    }
  }
  model.box(x - length - 1, bottom - 1, 0, length + 2, 1, 1, palette.rig);
}

function bowsprit(model: VoxelModel, bow: number, y: number, palette: Palette): void {
  model.box(bow - 2, y, 0, 5, 2, 1, palette.rig);
  model.box(bow + 2, y + 1, 0, 3, 1, 1, palette.trim);
  model.put(bow + 4, y + 2, 0, palette.trim);
}

function lantern(model: VoxelModel, x: number, y: number, z: number, palette: Palette): void {
  model.put(x, y, z, palette.rig);
  model.put(x, y + 1, z, palette.glass);
  model.put(x, y + 2, z, palette.trim);
}

function rowboat(model: VoxelModel, palette: Palette): void {
  makeHull(model, { rear: -15, bow: 18, beam: 7, depth: 3, deck: 2 }, palette, true);
  model.box(-11, -2, -4, 23, 1, 9, palette.deckShadow);
  for (const x of [-8, 0, 8]) model.box(x, 1, -6, 2, 1, 13, palette.deck);
  for (const sign of [-1, 1]) {
    for (let step = 0; step < 9; step++) model.put(4 - Math.floor(step / 2), 4 - Math.floor(step / 4), sign * (3 + step), palette.trim);
    model.box(-2, 2, sign > 0 ? 11 : -13, 3, 1, 3, palette.rig);
  }
  model.box(-13, 2, -2, 3, 2, 5, palette.rig);
  lantern(model, 13, 2, 0, palette);
}

function launch(model: VoxelModel, palette: Palette): void {
  const hull = { rear: -17, bow: 19, beam: 7, depth: 4, deck: 3 };
  makeHull(model, hull, palette);
  cabin(model, -9, 4, 13, 4, 5, palette);
  model.box(-6, 10, -2, 3, 5, 4, palette.shadow);
  model.box(-7, 14, -3, 5, 1, 6, palette.trim);
  model.box(2, 10, 0, 1, 7, 1, palette.rig);
  model.box(-2, 15, 0, 4, 2, 1, palette.flag);
  model.box(7, 4, -2, 4, 2, 5, palette.shadow);
  model.box(8, 6, -1, 2, 1, 3, palette.trim);
  lantern(model, 14, 4, 0, palette);
  lantern(model, -16, 4, 0, palette);
}

function schooner(model: VoxelModel, palette: Palette): void {
  const hull = { rear: -17, bow: 19, beam: 7, depth: 4, deck: 3 };
  makeHull(model, hull, palette);
  mast(model, -3, hull.deck, 35, palette);
  mast(model, 11, hull.deck, 30, palette);
  foreAftSail(model, -3, 9, 22, 13, palette);
  foreAftSail(model, 11, 8, 18, 10, palette);
  bowsprit(model, hull.bow, 5, palette);
  cabin(model, -13, 4, 6, 3, 3, palette);
  lantern(model, -16, 4, -3, palette);
}

function brig(model: VoxelModel, palette: Palette): void {
  const hull = { rear: -18, bow: 19, beam: 8, depth: 5, deck: 4 };
  makeHull(model, hull, palette);
  guns(model, hull, -10, 11, palette);
  bowsprit(model, hull.bow, 5, palette);
  cabin(model, -16, 5, 5, 4, 4, palette);
  mast(model, -5, hull.deck, 39, palette);
  mast(model, 8, hull.deck, 35, palette);
  squareSail(model, { x: -5, bottom: 12, top: 24, half: 9, emblem: 'stripe' }, palette);
  squareSail(model, { x: -5, bottom: 27, top: 34, half: 6 }, palette);
  squareSail(model, { x: 8, bottom: 11, top: 22, half: 7 }, palette);
  squareSail(model, { x: 8, bottom: 25, top: 31, half: 5 }, palette);
}

function frigate(model: VoxelModel, palette: Palette): void {
  const hull = { rear: -19, bow: 19, beam: 7, depth: 4, deck: 4 };
  makeHull(model, hull, palette);
  guns(model, hull, -14, 12, palette);
  bowsprit(model, hull.bow, 4, palette);
  cabin(model, -16, 5, 6, 4, 3, palette);
  mast(model, -12, hull.deck, 31, palette);
  mast(model, -1, hull.deck, 40, palette);
  mast(model, 11, hull.deck, 33, palette);
  foreAftSail(model, -12, 11, 16, 10, palette);
  squareSail(model, { x: -1, bottom: 11, top: 24, half: 8, emblem: 'stripe' }, palette);
  squareSail(model, { x: -1, bottom: 27, top: 35, half: 5 }, palette);
  squareSail(model, { x: 11, bottom: 10, top: 20, half: 7, emblem: 'stripe' }, palette);
  squareSail(model, { x: 11, bottom: 23, top: 29, half: 5 }, palette);
  lantern(model, -18, 6, 0, palette);
}

function galleon(model: VoxelModel, palette: Palette, royal = false): void {
  const hull = { rear: -20, bow: 19, beam: 9, depth: 6, deck: 5 };
  makeHull(model, hull, palette);
  guns(model, hull, -10, 13, palette);
  cabin(model, -19, 6, 10, 6, 5, palette);
  cabin(model, -18, 12, 7, 4, royal ? 5 : 3, palette);
  model.box(-20, 2, -1, 2, 5, 3, palette.shadow);
  model.box(13, 6, -4, 3, 2, 9, palette.deckShadow);
  for (const sign of [-1, 1]) {
    model.box(-19, 7, sign * 7, 9, 1, 1, palette.trim);
    for (const x of [-19, -16, -13]) model.box(x, 8, sign * 7, 1, 3, 1, palette.trim);
    lantern(model, -20, 11, sign * 5, palette);
  }
  mast(model, -14, 12, royal ? 38 : 33, palette);
  mast(model, -4, hull.deck, 44, palette);
  mast(model, 9, hull.deck, 37, palette);
  foreAftSail(model, -14, 19, royal ? 14 : 10, 8, palette);
  squareSail(model, { x: -4, bottom: 13, top: 25, half: 10, emblem: 'star' }, palette);
  squareSail(model, { x: -4, bottom: 28, top: 37, half: 7, emblem: royal ? 'star' : undefined }, palette);
  squareSail(model, { x: 9, bottom: 11, top: 21, half: 8, emblem: royal ? 'stripe' : undefined }, palette);
  squareSail(model, { x: 9, bottom: 24, top: 32, half: 6 }, palette);
  bowsprit(model, hull.bow, 6, palette);
  if (royal) {
    for (const z of [-3, 0, 3]) lantern(model, -19, 18, z, palette);
    model.box(-5, 44, -3, 3, 1, 6, palette.trim);
    for (const z of [-3, -1, 1]) model.box(-5, 45, z, 3, 2, 1, palette.trim);
  }
}

function moonrunner(model: VoxelModel, palette: Palette): void {
  const hull = { rear: -18, bow: 18, beam: 8, depth: 5, deck: 4 };
  makeHull(model, hull, palette);
  bowsprit(model, hull.bow, 6, palette);
  cabin(model, -16, 5, 8, 5, 5, palette);
  for (const sign of [-1, 1]) {
    for (let step = 0; step < 5; step++) model.box(-16 + step * 2, 3 - Math.floor(step / 2), sign > 0 ? 8 : -9, 3, 2, 2, palette.trim);
    lantern(model, -16, 11, sign * 5, palette);
    lantern(model, 12, 5, sign * 5, palette);
  }
  mast(model, -5, hull.deck, 38, palette);
  mast(model, 10, hull.deck, 29, palette);
  for (const y of [12, 24]) {
    squareSail(model, { x: -5, bottom: y, top: y + 10, half: y === 12 ? 10 : 7, emblem: 'moon' }, palette);
  }
  foreAftSail(model, 10, 9, 17, 12, palette);
}

function reefSkipper(model: VoxelModel, palette: Palette): void {
  const hull = { rear: -16, bow: 20, beam: 5, depth: 3, deck: 2 };
  makeHull(model, hull, palette, true);
  model.box(-12, -2, -3, 23, 1, 7, palette.deckShadow);
  for (const x of [-10, -3, 4, 10]) model.box(x, 1, -4, 2, 1, 9, palette.deck);
  model.box(-14, 1, -2, 5, 3, 5, palette.hull);
  model.box(-15, 4, -3, 7, 1, 7, palette.trim);
  lantern(model, 14, 2, 0, palette);

  model.box(-10, -2, 12, 21, 3, 3, palette.hull);
  model.box(-12, -1, 13, 25, 2, 1, palette.shadow);
  model.box(-8, 1, 12, 17, 1, 3, palette.trim);
  for (const x of [-9, 7]) {
    model.box(x, 2, 4, 2, 2, 11, palette.rig);
    model.box(x, 4, 4, 2, 1, 10, palette.deck);
    model.box(x, 1, 12, 2, 2, 3, palette.trim);
  }

  model.box(-2, 2, -1, 2, 25, 2, palette.rig);
  for (let x = -16; x <= 13; x++) {
    const span = x + 16;
    const top = 32 - Math.floor(span * 2 / 3);
    const bottom = 9 + Math.floor(span / 7);
    const stripe = 14 + Math.floor(span / 5);
    for (let y = bottom; y <= top; y++) {
      const billow = Number(span > 3 && span < 25 && y > bottom + 1 && y < top - 1);
      const color = y >= stripe && y < stripe + 3 ? palette.flag
        : y === bottom || x % 5 === 0 ? palette.canvasShade : palette.canvas;
      model.box(x, y, billow, 1, 1, 2, color);
    }
    model.put(x, top + 1, 0, palette.rig);
  }
  model.box(-19, 32, 0, 3, 2, 1, palette.flag);
}

function auroraCutter(model: VoxelModel, palette: Palette): void {
  const hull = { rear: -21, bow: 19, beam: 8, depth: 7, deck: 5 };
  makeHull(model, hull, palette);
  bowsprit(model, hull.bow, 6, palette);
  cabin(model, -20, 6, 10, 5, 4, palette);
  cabin(model, -19, 12, 6, 3, 3, palette);
  model.box(-19, 16, -1, 4, 1, 3, palette.glass);
  model.box(-21, 6, -5, 2, 1, 11, palette.trim);
  for (const sign of [-1, 1]) {
    for (let x = hull.rear + 1; x <= hull.bow - 1; x++) {
      model.put(x, x < -15 || x > 14 ? 3 : 2, sign * halfBeam(x, hull), palette.flag);
    }
    model.box(-20, 11, sign * 6, 7, 1, 1, palette.trim);
    lantern(model, -20, 12, sign * 5, palette);
  }
  model.box(-21, 12, -1, 2, 3, 3, palette.rig);
  model.box(-21, 15, -2, 3, 3, 5, palette.glass);
  model.box(-21, 18, -2, 3, 1, 5, palette.trim);
  model.box(-20, 19, -1, 1, 1, 3, palette.trim);

  mast(model, 1, hull.deck, 46, palette);
  for (let x = -14; x <= 2; x++) {
    const span = x + 14;
    const top = 42 - Math.floor(span / 4);
    const bottom = 13 - Math.floor(span / 6);
    for (let y = bottom; y <= top; y++) {
      const billow = Math.round(3 * Math.sin((span + 1) * Math.PI / 18) * Math.sin((y - bottom) * Math.PI / (top - bottom)));
      const band = y - Math.floor(span * 2 / 3);
      const color = y === bottom || x === -14 || band < 17 ? palette.canvasShade
        : band < 23 ? palette.flag : band < 27 ? palette.glass : x % 4 === 0 ? palette.flag : palette.canvas;
      model.box(x, y, billow, 1, 1, 2, color);
    }
    model.put(x, top + 1, 0, palette.trim);
  }
  model.box(-15, 12, 0, 17, 1, 2, palette.rig);
  for (let x = 4; x <= 19; x++) {
    const top = 35 - Math.floor((x - 4) * 3 / 2);
    for (let y = 10; y <= top; y++) {
      const color = y === top || y < 14 ? palette.canvasShade : y < 17 ? palette.flag : palette.canvas;
      model.box(x, y, Number(x > 6 && x < 16), 1, 1, 2, color);
    }
    model.put(x, top + 1, 0, palette.rig);
  }
  model.box(2, 36, 0, 2, 1, 2, palette.rig);
}

function junkSail(model: VoxelModel, mastX: number, bottom: number, height: number, width: number, palette: Palette): void {
  for (let row = 0; row < height; row++) {
    const span = width - Math.floor((row - height * 0.48) ** 2 / height);
    const luff = mastX - Math.floor(row / 7);
    for (let offset = 0; offset < span; offset++) {
      const billow = Math.round(2 * Math.sin(offset * Math.PI / span));
      const batten = row % 4 === 0;
      const color = batten ? palette.flag : offset === span - 1 || row === height - 1 ? palette.canvasShade : palette.canvas;
      model.box(luff - offset, bottom + row, billow, 1, 1, 2, color);
    }
  }
}

function teaJunk(model: VoxelModel, palette: Palette): void {
  const hull = { rear: -20, bow: 19, beam: 7, depth: 5, deck: 3 };
  makeHull(model, hull, palette);
  bowsprit(model, hull.bow, 4, palette);
  model.box(-20, 4, -6, 9, 3, 13, palette.shadow);
  cabin(model, -19, 7, 7, 4, 4, palette);
  model.box(-20, 12, -4, 8, 1, 9, palette.canvasShade);
  model.box(-19, 13, -2, 7, 1, 5, palette.canvas);
  model.box(-21, 8, -1, 2, 2, 3, palette.trim);
  lantern(model, -21, 10, 0, palette);
  model.box(-22, 0, 0, 3, 8, 1, palette.rig);

  for (const x of [-10, -5, 4]) {
    model.box(x, 4, 2, 4, 3, 3, palette.deckShadow);
    model.box(x + 1, 4, 2, 1, 3, 3, palette.trim);
  }
  mast(model, 1, hull.deck, 40, palette);
  mast(model, 15, hull.deck, 31, palette);
  junkSail(model, 1, 12, 26, 17, palette);
  junkSail(model, 15, 9, 20, 11, palette);
}

function paperLantern(model: VoxelModel, x: number, y: number, z: number, palette: Palette): void {
  model.box(x + 1, y - 2, z + 1, 1, 2, 1, palette.rig);
  model.box(x, y, z, 3, 1, 3, palette.trim);
  model.box(x, y + 1, z, 3, 3, 3, palette.glass);
  model.box(x - 1, y + 2, z + 1, 5, 1, 1, palette.trim);
  model.box(x + 1, y + 2, z - 1, 1, 1, 5, palette.trim);
  model.box(x, y + 4, z, 3, 1, 3, palette.rig);
}

function lanternSkiff(model: VoxelModel, palette: Palette): void {
  const hull = { rear: -20, bow: 20, beam: 8, depth: 4, deck: 3 };
  makeHull(model, hull, palette);
  bowsprit(model, hull.bow, 4, palette);
  cabin(model, -17, 4, 10, 4, 3, palette);
  model.box(-18, 9, -4, 11, 1, 9, palette.shadow);
  model.box(-16, 10, -3, 8, 1, 7, palette.hull);
  for (const z of [-7, 5]) {
    paperLantern(model, -16, 7, z, palette);
    paperLantern(model, -9, 6, z, palette);
  }
  paperLantern(model, 13, 6, -1, palette);

  mast(model, 5, hull.deck, 38, palette);
  for (let x = -14; x <= 14; x++) {
    const top = 27 + Math.floor((x + 14) / 3) - Math.max(0, x - 9) * 2;
    const bottom = 12 - Math.floor((x + 14) / 5) + Math.max(0, x - 7);
    const billow = Number(x > -11 && x < 11) + Number(x > -6 && x < 6);
    for (let y = bottom; y <= top; y++) {
      const diamond = Math.abs(x + 3) * 2 + Math.abs(y - 21);
      const border = y === bottom || y === top || x === -14 || x === 14;
      const color = diamond <= 4 ? palette.glass : diamond <= 8 ? palette.flag
        : border ? palette.trim : x % 7 === 0 ? palette.canvasShade : palette.canvas;
      model.box(x, y, billow, 1, 1, 2, color);
    }
    model.put(x, top + 1, billow, palette.rig);
    model.put(x, bottom - 1, billow, palette.rig);
  }
}

function regattaSail(model: VoxelModel, palette: Palette, sail: {
  left: number; right: number; bottom: number; top: number; peak: number;
}): void {
  for (let y = sail.bottom; y <= sail.top; y++) {
    const rise = (y - sail.bottom) / (sail.top - sail.bottom);
    const left = Math.ceil(sail.left + (sail.peak - sail.left) * rise);
    const right = Math.floor(sail.right + (sail.peak - sail.right) * rise);
    for (let x = left; x <= right; x++) {
      const seam = y - sail.bottom - Math.floor((x - sail.left) * 0.7);
      const stripe = (seam >= 6 && seam <= 9) || (seam >= 12 && seam <= 13);
      const edge = x === left || x === right || y === sail.bottom;
      const fold = Math.round(2 * Math.sin(Math.PI * (x - left) / Math.max(1, right - left)) * (1 - rise));
      model.box(x, y, fold, 1, 1, 2, edge ? palette.canvasShade : stripe ? palette.flag : palette.canvas);
    }
  }
}

function freeBreeze(model: VoxelModel, palette: Palette): void {
  const hull = { rear: -22, bow: 20, beam: 6, depth: 4, deck: 2 };
  makeHull(model, hull, palette);
  bowsprit(model, hull.bow, 3, palette);
  model.box(-15, 3, -3, 8, 1, 7, palette.deckShadow);
  model.box(-14, 3, -2, 6, 1, 5, palette.shadow);
  model.box(-20, 2, 0, 6, 2, 1, palette.rig);
  model.box(-3, 3, -3, 8, 1, 7, palette.deck);
  model.box(-2, 4, -2, 6, 1, 5, palette.trim);
  for (const sign of [-1, 1]) {
    for (let x = -18; x <= 17; x++) model.put(x, 1, sign * halfBeam(x, hull), palette.flag);
  }

  mast(model, 1, hull.deck, 42, palette);
  model.box(-8, 39, -1, 6, 2, 1, '#c16e54');
  model.put(-9, 39, -1, '#c16e54');
  regattaSail(model, palette, { left: -18, right: 0, bottom: 9, top: 40, peak: 0 });
  regattaSail(model, palette, { left: 4, right: 19, bottom: 7, top: 30, peak: 4 });
  model.box(-19, 8, 0, 21, 1, 2, palette.rig);
  for (let x = 4; x <= 20; x++) model.put(x, 30 - Math.floor((x - 4) * 23 / 16), 0, palette.rig);
}

function paddleWheel(model: VoxelModel, z: number, palette: Palette): void {
  for (let row = -4; row <= 4; row++) {
    for (let column = -4; column <= 4; column++) {
      const radius = row * row + column * column;
      const rim = radius >= 12 && radius <= 20;
      const spoke = radius < 12 && (row === 0 || column === 0);
      if (!rim && !spoke) continue;
      const x = column * 2 - 4;
      const y = row * 2 + 4;
      const color = rim ? palette.flag : palette.rig;
      model.box(x, y, z, 2, 2, 2, color);
      model.box(x, y, z + 4, 2, 2, 2, color);
      if (rim && (row === 0 || column === 0 || Math.abs(row) === Math.abs(column))) {
        model.box(x, y, z + 2, 2, 2, 2, palette.trim);
      }
    }
  }
  model.box(-6, 2, z, 6, 6, 6, palette.rig);
  model.box(-4, 4, z, 2, 2, 6, palette.trim);
}

function lagoonWaltz(model: VoxelModel, palette: Palette): void {
  const hull = { rear: -22, bow: 21, beam: 7, depth: 5, deck: 3 };
  makeHull(model, hull, palette);
  cabin(model, -17, 4, 17, 4, 7, { ...palette, hull: palette.canvas, deckShadow: palette.canvasShade });
  for (const z of [-5, 5]) {
    for (const x of [-14, -10, -6, -2]) model.box(x, 6, z, 2, 3, 1, palette.glass);
  }
  model.box(-13, 13, -3, 9, 1, 7, palette.canvas);
  model.box(-22, 4, -3, 4, 2, 7, palette.deckShadow);
  model.box(1, 4, -4, 11, 3, 9, palette.shadow);
  model.box(2, 7, -3, 9, 1, 7, palette.trim);
  model.box(4, 8, -2, 5, 14, 5, palette.rig);
  model.box(3, 11, -3, 7, 2, 7, palette.trim);
  model.box(3, 21, -3, 7, 3, 7, palette.shadow);
  model.box(4, 23, -2, 5, 1, 5, palette.rig);
  model.box(5, 23, -1, 3, 1, 3, palette.keel);
  model.box(14, 4, -3, 4, 2, 7, palette.deckShadow);
  lantern(model, 18, 4, 0, palette);
  model.box(-5, 4, -10, 4, 2, 20, palette.rig);
  paddleWheel(model, -16, palette);
  paddleWheel(model, 10, palette);
}

const builders: Record<ShipModel, (model: VoxelModel, palette: Palette) => void> = {
  rowboat,
  launch,
  schooner,
  brig,
  frigate,
  galleon,
  moonrunner,
  'sun-crown': (model, palette) => galleon(model, palette, true),
  'reef-skipper': reefSkipper,
  'aurora-cutter': auroraCutter,
  'tea-junk': teaJunk,
  'lantern-skiff': lanternSkiff,
  'free-breeze': freeBreeze,
  'lagoon-waltz': lagoonWaltz,
};

export class ShipAssets {
  private readonly geometries = new Map<string, BufferGeometry>();
  private readonly fullMaterial = new MeshStandardMaterial({ vertexColors: true, roughness: 0.79 });
  private readonly boardMaterial = new MeshLambertMaterial({ vertexColors: true });

  createShip(model: ShipModel, detail: ShipDetail = 'full') {
    const key = `${model}:${detail}`;
    let geometry = this.geometries.get(key);
    if (!geometry) {
      const voxels = new VoxelModel();
      builders[model](voxels, palettes[model]);
      geometry = voxels.geometry(detail === 'board' ? 2 : 1);
      this.geometries.set(key, geometry);
    }
    const ship = new Mesh(geometry, detail === 'board' ? this.boardMaterial : this.fullMaterial);
    ship.castShadow = detail === 'full';
    ship.receiveShadow = detail === 'full';
    return ship;
  }

  dispose(): void {
    for (const geometry of this.geometries.values()) geometry.dispose();
    this.geometries.clear();
    this.fullMaterial.dispose();
    this.boardMaterial.dispose();
  }
}
