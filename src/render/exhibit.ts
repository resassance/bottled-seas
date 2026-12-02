import {
  AmbientLight, BoxGeometry, CanvasTexture, CatmullRomCurve3, Color, CylinderGeometry, DirectionalLight,
  DoubleSide, ExtrudeGeometry, Group, HemisphereLight, InstancedMesh, LatheGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, ShaderMaterial, Shape, SRGBColorSpace,
  TubeGeometry, Vector2, Vector3, type BufferGeometry, type Material, type Object3D,
} from 'three';
import { ShipAssets } from './assets.ts';
import type { ExhibitBiome } from './biomes.ts';
import type { ShipModel } from './catalog.ts';
import { Shore } from './shore.ts';

function texture(size: number, draw: (context: CanvasRenderingContext2D) => void): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('2D textures are unavailable');
  draw(context);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 2;
  return map;
}

function woodPattern(context: CanvasRenderingContext2D): void {
  const rows = ['#c8985e', '#ba8d53', '#cd9d61', '#bb8b56', '#c99459', '#b58451', '#cda46d', '#bd905a'];
  for (let row = 0; row < rows.length; row++) {
    const y = row * 32;
    context.fillStyle = rows[row];
    context.fillRect(0, y, 256, 32);
    context.fillStyle = '#785433';
    context.fillRect(0, y, 256, 2);
    context.fillStyle = '#e0b677';
    context.fillRect(0, y + 2, 256, 1);
    for (let grain = 0; grain < 20; grain++) {
      const x = ((grain * 67 + row * 13) % 296) - 25;
      const baseline = y + 3 + (grain * 13) % 26;
      context.strokeStyle = grain % 4 === 0 ? '#f5d59d71' : '#7653303f';
      context.beginPath();
      context.moveTo(x, baseline);
      context.quadraticCurveTo(x + 24, baseline + 4 * Math.sin(grain), x + 43 + (grain * 17) % 71, baseline);
      context.stroke();
    }
  }
}

function mapPattern(context: CanvasRenderingContext2D): void {
  context.fillStyle = '#d8ab72';
  context.fillRect(0, 0, 256, 256);
  context.strokeStyle = '#99734d';
  context.lineWidth = 4;
  context.strokeRect(9, 9, 238, 238);
  context.strokeStyle = '#9e79595c';
  context.lineWidth = 1;
  for (let line = 25; line < 241; line += 19) {
    context.beginPath();
    context.moveTo(line, 14);
    context.lineTo(line, 242);
    context.moveTo(14, line);
    context.lineTo(242, line);
    context.stroke();
  }
  const islands = [[70, 103, 16], [88, 129, 9], [132, 96, 22], [151, 55, 9], [188, 131, 10], [190, 183, 31], [153, 201, 12], [53, 190, 6]];
  for (const [x, y, radius] of islands) {
    context.beginPath();
    for (let side = 0; side <= 12; side++) {
      const angle = side / 12 * 2 * Math.PI;
      const distance = radius * (1 + 0.21 * Math.sin(side * 5));
      context.lineTo(x + Math.cos(angle) * distance, y + Math.sin(angle) * distance);
    }
    context.closePath();
    context.fillStyle = '#9d9966';
    context.fill();
    context.lineWidth = 2;
    context.strokeStyle = '#696c55';
    context.stroke();
  }
  context.beginPath();
  context.moveTo(69, 103);
  context.quadraticCurveTo(167, 89, 196, 177);
  context.setLineDash([5, 7]);
  context.strokeStyle = '#a94f3c';
  context.lineWidth = 2;
  context.stroke();
  context.setLineDash([]);
  context.beginPath();
  context.moveTo(188, 170);
  context.lineTo(203, 185);
  context.moveTo(203, 170);
  context.lineTo(188, 185);
  context.stroke();
}

function compassPattern(context: CanvasRenderingContext2D): void {
  context.fillStyle = '#d4b787';
  context.fillRect(0, 0, 256, 256);
  context.strokeStyle = '#635749';
  context.lineWidth = 3;
  context.beginPath();
  context.arc(128, 128, 105, 0, 2 * Math.PI);
  context.stroke();
  for (let index = 0; index < 24; index++) {
    const angle = index / 24 * 2 * Math.PI;
    const inner = index % 6 === 0 ? 82 : 94;
    context.beginPath();
    context.moveTo(128 + Math.cos(angle) * inner, 128 + Math.sin(angle) * inner);
    context.lineTo(128 + Math.cos(angle) * 103, 128 + Math.sin(angle) * 103);
    context.stroke();
  }
  context.save();
  context.translate(128, 128);
  context.rotate(0.38);
  for (const direction of [-1, 1]) {
    context.beginPath();
    context.moveTo(0, direction * 72);
    context.lineTo(-14, 0);
    context.lineTo(14, 0);
    context.closePath();
    context.fillStyle = direction < 0 ? '#a6513e' : '#45646a';
    context.fill();
  }
  context.restore();
  context.beginPath();
  context.fillStyle = '#6c5437';
  context.arc(128, 128, 8, 0, 2 * Math.PI);
  context.fill();
}

const glass = () => new ShaderMaterial({
  transparent: true,
  depthWrite: false,
  vertexShader: `
    varying vec3 surface;
    varying vec3 direction;
    varying vec3 positionLocal;
    void main() {
      vec4 positionView = modelViewMatrix * vec4(position, 1.0);
      positionLocal = position;
      surface = normalize(normalMatrix * normal);
      direction = -positionView.xyz;
      gl_Position = projectionMatrix * positionView;
    }
  `,
  fragmentShader: `
    varying vec3 surface;
    varying vec3 direction;
    varying vec3 positionLocal;
    void main() {
      vec3 n = normalize(surface);
      float facing = clamp(dot(n, normalize(direction)), 0.0, 1.0);
      float silhouette = 1.0 - facing;
      float shoulder = smoothstep(1.02, 1.69, positionLocal.y);
      float lengthMask = smoothstep(-2.30, -1.64, positionLocal.y) * (1.0 - smoothstep(2.50, 2.76, positionLocal.y));
      float delta = n.y - (0.67 - shoulder * 0.11);
      float topLine = exp(-146.0 * delta * delta) * smoothstep(0.12, 0.58, facing) * lengthMask;
      float fill = max(dot(n, normalize(vec3(0.71, -0.48, 0.52))), 0.0);
      float lowerShine = pow(fill, 34.0) * 0.14;
      float darkEdge = smoothstep(0.57, 0.86, silhouette) * (1.0 - smoothstep(0.94, 1.0, silhouette));
      float edgeLight = smoothstep(0.84, 0.99, silhouette);
      float reflectedLight = max(topLine * 0.93, edgeLight * 0.80);
      vec3 color = mix(vec3(0.025, 0.23, 0.27), vec3(0.82, 1.02, 0.98), reflectedLight);
      float opacity = 0.048 + 0.14 * shoulder * silhouette + darkEdge * 0.52 + edgeLight * 0.22;
      opacity += topLine * (0.40 + 0.22 * shoulder) + lowerShine;
      gl_FragColor = vec4(color, min(0.88, opacity));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});

const biomeColors = {
  cove: {
    deep: [0.007, 0.115, 0.16], shallow: [0.026, 0.40, 0.34], edge: '#24585c',
    wall: '#71b0b4', floor: '#a8d0c2', key: '#ffe6bc', rim: '#b5eaf7',
  },
  reef: {
    deep: [0.012, 0.135, 0.20], shallow: [0.033, 0.56, 0.47], edge: '#2d6472',
    wall: '#69abaf', floor: '#e6d3b4', key: '#fff0d3', rim: '#b0eee1',
  },
  polar: {
    deep: [0.012, 0.048, 0.16], shallow: [0.040, 0.26, 0.45], edge: '#304c70',
    wall: '#9fb9de', floor: '#c1deeb', key: '#eef1ff', rim: '#c0ddff',
  },
} as const;

const water = () => new ShaderMaterial({
  uniforms: {
    time: { value: 0 },
    deep: { value: new Vector3(...biomeColors.cove.deep) },
    shallow: { value: new Vector3(...biomeColors.cove.shallow) },
  },
  vertexShader: `
    varying vec2 surface;
    void main() {
      surface = position.xy;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform float time;
    uniform vec3 deep;
    uniform vec3 shallow;
    varying vec2 surface;
    void main() {
      vec2 p = floor(surface * 94.0) / 94.0;
      float bend = sin(p.x * 4.5 + time * 0.42) + 0.5 * sin(p.x * 12.0 - time * 0.35);
      float wave = sin(p.y * 37.0 + bend + time * 1.5);
      float crossing = sin(p.x * 8.5 + p.y * 16.0 - time * 1.2);
      float ripple = smoothstep(0.94, 1.0, wave) * smoothstep(0.05, 0.85, crossing);
      float coast = smoothstep(0.2, 0.72, abs(p.y)) * 0.30;
      vec3 color = mix(deep, shallow, 0.42 + 0.12 * wave + 0.1 * crossing + coast);
      float horizonLight = smoothstep(0.1, 1.1, -p.x) * smoothstep(0.82, 1.0, wave);
      color += vec3(0.12, 0.27, 0.27) * ripple + vec3(0.10, 0.056, 0.014) * horizonLight;
      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});

const bottleProfile = [
  [0, -2.31], [0.49, -2.30], [0.76, -2.27], [0.93, -2.20], [1.04, -2.10],
  [1.10, -1.91], [1.11, -1.64], [1.11, 1.14], [1.09, 1.31], [1.02, 1.47],
  [0.82, 1.70], [0.57, 1.91], [0.36, 2.14], [0.32, 2.22], [0.32, 2.56],
  [0.41, 2.61], [0.42, 2.70], [0.38, 2.76], [0.27, 2.76],
];

function roundedTray(): Shape {
  const shape = new Shape();
  const min = -2.08;
  const max = 1.52;
  const side = 0.73;
  shape.moveTo(min, -0.36);
  shape.quadraticCurveTo(min, -side, -1.78, -side);
  shape.lineTo(1.08, -side);
  shape.quadraticCurveTo(max, -side, max, -0.37);
  shape.lineTo(max, 0.37);
  shape.quadraticCurveTo(max, side, 1.08, side);
  shape.lineTo(-1.78, side);
  shape.quadraticCurveTo(min, side, min, 0.36);
  shape.closePath();
  return shape;
}

export class Exhibit {
  readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(34, 1.7, 0.10, 150);
  private readonly bottle = new Group();
  private readonly stand = new Group();
  private readonly decorations = new Map<ExhibitBiome, Group>();
  private readonly shore?: Shore;
  private readonly geometries = new Set<BufferGeometry>();
  private readonly materials = new Set<Material>();
  private readonly textures = new Set<CanvasTexture>();
  private readonly boxGeometry = new BoxGeometry();
  private readonly boxes = new Map<Object3D, Map<Material, Mesh[]>>();
  private readonly batches: InstancedMesh[] = [];
  private readonly bottleGeometry = new LatheGeometry(bottleProfile.map(([radius, x]) => new Vector2(radius, x)), 52);
  private readonly glassMaterial = glass();
  private readonly waterMaterial = water();
  private readonly trayEdge = this.paint(biomeColors.cove.edge);
  private readonly key = new DirectionalLight(biomeColors.cove.key, 2.26);
  private readonly rim = new DirectionalLight(biomeColors.cove.rim, 0.82);
  private readonly brass = this.paint('#bf8851', 0.42);
  private readonly darkBrass = this.paint('#704934', 0.61);
  private readonly cork = this.paint('#aa7953');
  private readonly walnut = this.paint('#70482f');
  private readonly darkWood = this.paint('#37261d');
  private readonly shipBase = new Vector3();
  private readonly cameraTarget = new Vector3();
  private galleryFloor?: MeshStandardMaterial;
  private galleryWall?: MeshStandardMaterial;
  private ship: Mesh | undefined;
  private model: ShipModel | undefined;
  private biome: ExhibitBiome = 'cove';
  private bottled = true;
  private azimuth = 0.38;
  private pitch = 0.17;
  private magnification = 1;
  private aspect = 1.7;

  constructor(private readonly assets: ShipAssets, private readonly workshop: boolean) {
    this.scene.background = new Color('#a2d8d1');
    this.scene.add(this.bottle, this.stand);
    this.scene.add(new AmbientLight('#bfe6e2', 0.34));
    this.scene.add(new HemisphereLight('#fff1da', '#718f9b', 1.24));
    this.key.position.set(-5, 7, 4);
    this.rim.position.set(2, 3, -4);
    this.scene.add(this.key, this.rim);
    this.populateBottle(this.bottle);
    this.makeStand();
    if (workshop) {
      this.shore = new Shore();
      this.scene.add(this.shore.group);
      this.makeWorkshop();
    } else {
      this.pitch = 0.22;
      this.makeGallery();
    }
    this.batchBoxes();
    this.update('galleon', true);
  }

  private paint(color: string, roughness = 0.87): MeshStandardMaterial {
    return new MeshStandardMaterial({ color, roughness });
  }

  private mesh(parent: Object3D, geometry: BufferGeometry, material: Material | Material[], x = 0, y = 0, z = 0): Mesh {
    const item = new Mesh(geometry, material);
    item.position.set(x, y, z);
    this.geometries.add(geometry);
    for (const entry of Array.isArray(material) ? material : [material]) this.materials.add(entry);
    parent.add(item);
    return item;
  }

  private box(parent: Object3D, material: Material, width: number, height: number, depth: number, x: number, y: number, z: number): Mesh {
    const item = this.mesh(parent, this.boxGeometry, material, x, y, z);
    item.scale.set(width, height, depth);
    let materials = this.boxes.get(parent);
    if (!materials) {
      materials = new Map();
      this.boxes.set(parent, materials);
    }
    const siblings = materials.get(material);
    if (siblings) siblings.push(item);
    else materials.set(material, [item]);
    return item;
  }

  private batchBoxes(): void {
    for (const [parent, materials] of this.boxes) {
      for (const [material, boxes] of materials) {
        if (boxes.length < 2) continue;
        const batch = new InstancedMesh(this.boxGeometry, material, boxes.length);
        boxes.forEach((box, index) => {
          box.updateMatrix();
          batch.setMatrixAt(index, box.matrix);
          box.removeFromParent();
        });
        batch.instanceMatrix.needsUpdate = true;
        parent.add(batch);
        this.batches.push(batch);
      }
    }
    this.boxes.clear();
  }

  private cylinder(parent: Object3D, material: Material, radius: number, height: number, x: number, y: number, z: number, segments = 32): Mesh {
    return this.mesh(parent, new CylinderGeometry(radius, radius, height, segments), material, x, y, z);
  }

  private map(draw: (context: CanvasRenderingContext2D) => void, size = 256): CanvasTexture {
    const map = texture(size, draw);
    this.textures.add(map);
    return map;
  }

  private populateBottle(parent: Group): void {
    const shell = this.mesh(parent, this.bottleGeometry, this.glassMaterial);
    shell.rotation.z = -Math.PI / 2;
    shell.scale.x = 1.11;
    shell.renderOrder = 4;
    this.cork.map = this.map((context) => {
      context.fillStyle = '#c59564';
      context.fillRect(0, 0, 128, 128);
      for (let index = 0; index < 215; index++) {
        const x = index * 29 % 128;
        const y = index * 53 + Math.floor(index / 5) * 23;
        context.fillStyle = index % 2 ? '#9d684458' : '#e5bd8c55';
        context.fillRect(x, y % 128, 1 + index % 4, 1 + index % 3);
      }
    }, 128);
    const corkCap = this.cylinder(parent, this.cork, 0.287, 0.28, 2.758, 0, 0, 22);
    corkCap.rotation.z = -Math.PI / 2;
    const capShoulder = this.cylinder(parent, this.cork, 0.33, 0.10, 2.902, 0, 0, 22);
    capShoulder.rotation.z = -Math.PI / 2;
    const wrap = this.cylinder(parent, this.darkBrass, 0.35, 0.078, 2.49, 0, 0, 32);
    wrap.rotation.z = -Math.PI / 2;
    const band = this.cylinder(parent, this.brass, 0.354, 0.032, 2.45, 0, 0, 32);
    band.rotation.z = -Math.PI / 2;

    const trayGeometry = new ExtrudeGeometry(roundedTray(), { depth: 0.16, bevelEnabled: false, curveSegments: 8 });
    const tray = this.mesh(parent, trayGeometry, [this.waterMaterial, this.trayEdge], 0, -0.77, 0);
    tray.rotation.x = -Math.PI / 2;

    const cove = new Group();
    this.decorations.set('cove', cove);
    parent.add(cove);
    this.makeCove(cove);
  }

  private makeCove(parent: Group): void {
    const shore = this.paint('#756649');
    const foliage = this.paint('#4e7462');
    const point = this.paint('#a08758');
    const limestone = this.paint('#ded0a2');
    const roof = this.paint('#a35741');
    const lighthouse = this.paint('#fae4a0');
    lighthouse.emissive.set('#ffbb65');
    lighthouse.emissiveIntensity = 0.62;
    this.box(parent, shore, 0.69, 0.12, 0.42, -1.61, -0.57, -0.33);
    this.box(parent, foliage, 0.48, 0.11, 0.33, -1.67, -0.52, -0.38);
    this.box(parent, point, 0.26, 0.09, 0.28, -1.40, -0.55, -0.20);
    this.box(parent, limestone, 0.17, 0.33, 0.17, -1.67, -0.32, -0.42);
    this.box(parent, roof, 0.18, 0.07, 0.18, -1.67, -0.30, -0.42);
    this.box(parent, lighthouse, 0.115, 0.08, 0.115, -1.67, -0.12, -0.42);
    this.box(parent, roof, 0.20, 0.075, 0.20, -1.67, -0.058, -0.42);
    this.box(parent, roof, 0.11, 0.04, 0.11, -1.67, -0.005, -0.42);
    this.box(parent, shore, 0.31, 0.09, 0.23, 1.04, -0.59, 0.38);
    this.box(parent, point, 0.22, 0.11, 0.17, 1.10, -0.56, 0.39);
    this.box(parent, foliage, 0.12, 0.10, 0.11, 0.96, -0.54, 0.41);
    this.box(parent, point, 0.11, 0.11, 0.10, 1.32, -0.59, 0.27);
  }

  private makeReef(parent: Group): void {
    const sand = this.paint('#e3ba82');
    const rock = this.paint('#9b8873');
    const coral = this.paint('#d65f65');
    const tip = this.paint('#faa28a');
    const violet = this.paint('#a078aa');
    const grass = this.paint('#529778');
    this.box(parent, rock, 0.67, 0.13, 0.44, -1.65, -0.566, -0.27);
    this.box(parent, sand, 0.43, 0.06, 0.32, -1.57, -0.478, -0.25);
    for (const [x, z, height] of [[-1.79, -0.30, 0.43], [-1.50, -0.42, 0.29], [1.02, 0.32, 0.33], [1.27, 0.19, 0.23]]) {
      const branches = height > 0.3 ? coral : violet;
      this.box(parent, branches, 0.085, height, 0.085, x, -0.54 + height / 2, z);
      this.box(parent, branches, 0.19, 0.045, 0.059, x - 0.013, -0.54 + height * 0.58, z);
      this.box(parent, tip, 0.049, 0.085, 0.05, x - 0.080, -0.50 + height * 0.58, z);
      this.box(parent, branches, 0.052, 0.115, 0.051, x + 0.052, -0.49 + height * 0.58, z);
      this.box(parent, tip, 0.067, 0.04, 0.06, x, -0.525 + height, z);
    }
    this.box(parent, sand, 0.53, 0.072, 0.24, 1.09, -0.572, 0.35);
    for (const [x, z] of [[-1.38, -0.12], [0.95, 0.43], [1.25, 0.31]]) {
      this.box(parent, grass, 0.046, 0.12, 0.044, x, -0.478, z);
      this.box(parent, grass, 0.068, 0.05, 0.044, x - 0.02, -0.427, z);
    }
  }

  private makePolar(parent: Group): void {
    const iceShadow = this.paint('#6890ae');
    const ice = this.paint('#a1d5e3');
    const snow = this.paint('#edf7f5');
    const hut = this.paint('#785551');
    const roof = this.paint('#b85c48');
    const window = this.paint('#ffcf8c');
    window.emissive.set('#e59a5c');
    window.emissiveIntensity = 0.4;
    this.box(parent, iceShadow, 0.71, 0.16, 0.46, -1.59, -0.545, -0.29);
    this.box(parent, ice, 0.58, 0.11, 0.38, -1.64, -0.417, -0.32);
    this.box(parent, ice, 0.19, 0.11, 0.23, -1.31, -0.479, -0.20);
    this.box(parent, snow, 0.53, 0.065, 0.34, -1.66, -0.339, -0.34);
    this.box(parent, hut, 0.17, 0.14, 0.15, -1.63, -0.245, -0.36);
    this.box(parent, roof, 0.21, 0.044, 0.19, -1.63, -0.161, -0.36);
    this.box(parent, roof, 0.15, 0.03, 0.135, -1.63, -0.128, -0.36);
    this.box(parent, window, 0.045, 0.046, 0.013, -1.61, -0.235, -0.28);
    for (const [x, z, size] of [[0.96, 0.34, 0.27], [1.25, -0.22, 0.20], [-1.17, 0.51, 0.16]]) {
      this.box(parent, iceShadow, size, 0.065, 0.7 * size, x, -0.59, z);
      this.box(parent, ice, 0.86 * size, 0.048, 0.62 * size, x - 0.016, -0.544, z);
      this.box(parent, snow, 0.57 * size, 0.027, 0.45 * size, x - 0.026, -0.511, z);
    }
  }

  private setBiome(biome: ExhibitBiome): void {
    if (this.workshop || this.biome === biome) return;
    this.decorations.get(this.biome)!.visible = false;
    let decoration = this.decorations.get(biome);
    if (!decoration) {
      decoration = new Group();
      if (biome === 'reef') this.makeReef(decoration);
      else this.makePolar(decoration);
      this.bottle.add(decoration);
      this.decorations.set(biome, decoration);
      this.batchBoxes();
    }
    decoration.visible = true;
    this.biome = biome;
    const colors = biomeColors[biome];
    this.waterMaterial.uniforms.deep.value.set(...colors.deep);
    this.waterMaterial.uniforms.shallow.value.set(...colors.shallow);
    this.trayEdge.color.set(colors.edge);
    this.galleryFloor?.color.set(colors.floor);
    this.galleryWall?.color.set(colors.wall);
    this.key.color.set(colors.key);
    this.rim.color.set(colors.rim);
  }

  private makeStand(): void {
    const woodTop = this.paint('#aa7453');
    this.cylinder(this.stand, this.darkWood, 1.08, 0.12, 0, -0.80, 0, 52);
    this.cylinder(this.stand, this.brass, 1.04, 0.027, 0, -0.734, 0, 52);
    this.cylinder(this.stand, woodTop, 1.01, 0.075, 0, -0.686, 0, 52);
    this.cylinder(this.stand, this.walnut, 0.82, 0.026, 0, -0.641, 0, 52);
  }

  private cradle(): void {
    this.box(this.bottle, this.darkWood, 3.25, 0.135, 1.48, -0.19, -1.31, 0);
    this.box(this.bottle, this.walnut, 3.18, 0.09, 1.35, -0.19, -1.22, 0);
    for (const x of [-1.35, 1.02]) {
      for (const sign of [-1, 1]) {
        this.box(this.bottle, this.walnut, 0.43, 0.22, 0.30, x, -1.11, 0.55 * sign);
        this.box(this.bottle, this.walnut, 0.38, 0.11, 0.19, x, -0.949, 0.62 * sign);
        this.box(this.bottle, this.brass, 0.395, 0.026, 0.08, x, -0.889, 0.67 * sign);
      }
    }
    this.box(this.bottle, this.darkBrass, 0.75, 0.146, 0.020, -0.19, -1.27, 0.739);
    this.box(this.bottle, this.brass, 0.67, 0.115, 0.021, -0.19, -1.27, 0.754);
    for (const x of [-0.45, 0.07]) this.box(this.bottle, this.darkBrass, 0.028, 0.028, 0.011, x, -1.27, 0.768);
    this.box(this.bottle, this.darkBrass, 0.21, 0.014, 0.011, -0.19, -1.253, 0.768);
    this.box(this.bottle, this.darkBrass, 0.14, 0.011, 0.011, -0.19, -1.284, 0.768);
  }

  private glowShadow(x: number, y: number, z: number, width: number, depth: number): void {
    const map = this.map((context) => {
      const gradient = context.createRadialGradient(64, 64, 6, 64, 64, 62);
      gradient.addColorStop(0, '#1c282789');
      gradient.addColorStop(0.54, '#151f245d');
      gradient.addColorStop(1, '#13192500');
      context.fillStyle = gradient;
      context.fillRect(0, 0, 128, 128);
    }, 128);
    const shadow = this.mesh(this.scene, new PlaneGeometry(width, depth), new MeshBasicMaterial({ map, transparent: true, depthWrite: false }), x, y, z);
    shadow.rotation.x = -Math.PI / 2;
  }

  private makeGallery(): void {
    this.cradle();
    this.galleryFloor = this.paint(biomeColors.cove.floor);
    const floor = this.mesh(this.scene, new PlaneGeometry(36, 36), this.galleryFloor, 0, -1.39, 0);
    floor.rotation.x = -Math.PI / 2;
    const wall = this.paint(biomeColors.cove.wall);
    this.galleryWall = wall;
    wall.map = this.map((context) => {
      const wash = context.createRadialGradient(137, 107, 5, 137, 107, 160);
      wash.addColorStop(0, '#e8efd9');
      wash.addColorStop(0.65, '#becdc8');
      wash.addColorStop(1, '#8eb0ad');
      context.fillStyle = wash;
      context.fillRect(0, 0, 256, 256);
    });
    this.box(this.scene, wall, 23, 10, 0.15, 0, 2.4, -4.8);
    this.glowShadow(0, -1.386, 0, 5.25, 2.77);
  }

  private makeWorkshop(): void {
    this.cradle();
    const timber = this.paint('#f3dabc', 0.79);
    timber.map = this.map(woodPattern);
    this.box(this.scene, timber, 7.45, 0.18, 4.50, 0, -1.48, 0.73);
    this.box(this.scene, this.walnut, 7.47, 0.20, 0.075, 0, -1.54, 3.00);
    this.box(this.scene, this.brass, 7.41, 0.025, 0.033, 0, -1.51, 3.05);
    for (const x of [-3.25, 3.25]) {
      this.box(this.scene, this.darkWood, 0.28, 0.98, 0.26, x, -1.97, 2.59);
      this.box(this.scene, this.walnut, 0.28, 0.98, 0.26, x, -1.97, -1.12);
    }
    this.glowShadow(-0.15, -1.389, 0, 5.6, 2.8);
    this.makeCompass();
    this.makeRope();

    const sheet = this.paint('#dbc19b');
    sheet.map = this.map(mapPattern);
    sheet.side = DoubleSide;
    const chart = this.mesh(this.scene, new PlaneGeometry(2.52, 1.33), sheet, 0.66, -1.378, 1.97);
    chart.rotation.set(-Math.PI / 2, 0, -0.24);
    const pencil = this.cylinder(this.scene, this.darkBrass, 0.025, 0.78, 1.28, -1.342, 2.19, 6);
    pencil.rotation.set(0.98, 0.35, 1.1);
    const paper = this.paint('#d7b585');
    const roll = this.cylinder(this.scene, paper, 0.095, 0.91, -2.04, -1.29, 0.95, 20);
    roll.rotation.set(0.56, -0.32, 1.52);
    const band = this.cylinder(this.scene, this.darkBrass, 0.098, 0.044, -2.04, -1.29, 0.95, 20);
    band.rotation.copy(roll.rotation);
    const coral = this.paint('#c56a51');
    const shell = this.paint('#ead6b9');
    this.box(this.scene, shell, 0.23, 0.13, 0.25, 1.83, -1.33, -0.63).rotation.y = 0.25;
    this.box(this.scene, shell, 0.17, 0.09, 0.14, 1.81, -1.24, -0.62).rotation.y = 0.25;
    this.box(this.scene, coral, 0.10, 0.065, 0.14, 1.80, -1.31, -0.47).rotation.y = 0.25;
  }

  private makeRope(): void {
    const fibers = this.paint('#87705a');
    const path: Vector3[] = [];
    for (let step = 0; step <= 64; step++) {
      const angle = step / 64 * Math.PI * 6.2;
      const radius = 0.16 + step / 64 * 0.28;
      path.push(new Vector3(2.12 + radius * Math.cos(angle), -1.354, 1.38 + radius * Math.sin(angle) * 0.86));
    }
    path.push(new Vector3(2.70, -1.353, 1.60), new Vector3(2.86, -1.352, 1.72), new Vector3(2.93, -1.352, 1.66));
    this.mesh(this.scene, new TubeGeometry(new CatmullRomCurve3(path), 105, 0.025, 5, false), fibers);
  }

  private makeCompass(): void {
    const x = -1.85;
    const z = 1.45;
    this.cylinder(this.scene, this.darkBrass, 0.43, 0.14, x, -1.313, z);
    this.cylinder(this.scene, this.brass, 0.431, 0.04, x, -1.232, z);
    const face = this.paint('#eee0cd');
    face.map = this.map(compassPattern);
    this.cylinder(this.scene, face, 0.375, 0.018, x, -1.21, z);
    const eye = this.cylinder(this.scene, this.brass, 0.071, 0.08, x - 0.43, -1.27, z);
    eye.rotation.z = Math.PI / 2;
  }

  update(model: ShipModel, bottled: boolean, biome: ExhibitBiome = 'cove'): void {
    this.setBiome(biome);
    if (this.model === model && this.bottled === bottled) return;
    const previousMode = this.bottled;
    this.bottled = bottled;
    this.model = model;
    this.ship?.removeFromParent();
    this.ship = this.assets.createShip(model);
    const scale = bottled ? 1.52 : 1.54;
    const keel = this.ship.geometry.boundingBox?.min.y ?? -0.13;
    this.ship.scale.set(bottled ? scale * 1.17 : scale, scale, scale);
    this.shipBase.set(bottled ? -0.29 : 0, bottled ? -0.60 : -0.625 - scale * keel, bottled ? 0.13 : 0);
    this.ship.position.copy(this.shipBase);
    this.ship.rotation.y = bottled ? -0.29 : -0.43;
    this.scene.add(this.ship);
    this.bottle.visible = bottled;
    this.stand.visible = !bottled;
    if (previousMode !== bottled) this.magnification = 1;
    this.frame();
  }

  tick(time: number, motion: boolean): void {
    const elapsed = motion ? time : 0;
    this.waterMaterial.uniforms.time.value = elapsed;
    this.shore?.tick(elapsed);
    if (this.ship && this.bottled) {
      this.ship.position.y = this.shipBase.y + Math.sin(elapsed * 1.65) * 0.021;
      this.ship.rotation.x = Math.sin(elapsed * 1.31) * 0.026;
      this.ship.rotation.z = Math.sin(elapsed * 1.65) * 0.018;
    }
  }

  orbit(dx: number, dy: number): void {
    this.azimuth -= dx * 0.008;
    this.pitch = Math.min(this.workshop ? 0.62 : 1.17, Math.max(0.08, this.pitch + dy * 0.006));
    if (this.workshop) this.azimuth = Math.min(0.86, Math.max(-0.02, this.azimuth));
    this.frame();
  }

  zoom(delta: number): void {
    this.magnification = Math.min(2.2, Math.max(0.76, this.magnification * Math.exp(-delta * 0.0015)));
    this.frame();
  }

  fit(width: number, height: number): PerspectiveCamera {
    const aspect = Math.max(0.2, width / Math.max(1, height));
    if (aspect !== this.aspect) {
      this.aspect = aspect;
      this.frame();
    }
    return this.camera;
  }

  private frame(): void {
    const span = this.bottled ? Math.max(this.workshop ? 4.72 : 3.34, (this.workshop ? 5.66 : 6.1) / this.aspect) : Math.max(2.85, 2.95 / this.aspect);
    this.camera.aspect = this.aspect;
    this.camera.zoom = this.magnification;
    this.camera.updateProjectionMatrix();
    const targetY = this.workshop ? 0.30 + Math.max(0, 0.79 - this.aspect) * 1.18 : this.bottled ? -0.12 : 0.08;
    this.cameraTarget.set(this.bottled ? 0.24 : 0, targetY, 0);
    const distance = span / (2 * Math.tan(this.camera.fov * Math.PI / 360));
    this.camera.position.set(distance * Math.sin(this.azimuth) * Math.cos(this.pitch), distance * Math.sin(this.pitch), distance * Math.cos(this.azimuth) * Math.cos(this.pitch));
    this.camera.position.add(this.cameraTarget);
    this.camera.lookAt(this.cameraTarget);
  }

  dispose(): void {
    this.shore?.dispose();
    for (const batch of this.batches) batch.dispose();
    for (const geometry of this.geometries) geometry.dispose();
    for (const material of this.materials) material.dispose();
    for (const map of this.textures) map.dispose();
    this.scene.clear();
  }
}
