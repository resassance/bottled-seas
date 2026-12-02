import {
  BackSide, BoxGeometry, Color, Group, InstancedMesh, Matrix4, Mesh,
  MeshLambertMaterial, PlaneGeometry, ShaderMaterial, SphereGeometry, Vector3,
} from 'three';

const floor = -2.48;
const heading = 0.38;
const shoreVertex = `
  varying vec2 ground;
  void main() {
    ground = position.xy * vec2(1.0, -1.0) + vec2(0.0, -23.0);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const sea = () => new ShaderMaterial({
  uniforms: { time: { value: 0 } },
  vertexShader: shoreVertex,
  fragmentShader: `
    uniform float time;
    varying vec2 ground;
    float noiseCell(vec2 cell) {
      return fract(sin(dot(cell, vec2(27.61, 719.81))) * 5863.7584);
    }
    void main() {
      vec2 p = floor(ground * 16.0) / 16.0;
      float coast = -5.4 + 1.02 * cos(p.x * 0.52) + 0.48 * sin(p.x * 0.26 + 0.4);
      float tideline = coast - p.y + 0.18 * sin(time * 0.82 + p.x * 0.49);
      float basin = smoothstep(2.0, 27.0, max(0.0, tideline));
      float farWater = smoothstep(24.0, 50.0, -p.y);
      float grain = noiseCell(floor(p * vec2(7.8, 6.3)));
      float tileShade = noiseCell(floor(p * vec2(1.45, 2.5)));
      vec3 sand = mix(vec3(0.72, 0.44, 0.20), vec3(0.97, 0.72, 0.38), 0.61 + 0.19 * grain + 0.14 * tileShade);
      sand = mix(sand * vec3(0.79, 0.84, 0.91), sand, smoothstep(-0.6, 1.2, -tideline));
      vec2 underTable = (p - vec2(0.66, 0.33)) * vec2(0.58, 0.61);
      vec2 underPalm = vec2(p.x + 2.9 + (p.y + 3.0) * 0.29, p.y + 2.55) * 0.55;
      float tableShadow = exp(-dot(underTable, underTable));
      float palmShadow = exp(-dot(underPalm, underPalm));
      sand *= 1.0 - tableShadow * 0.33 - palmShadow * 0.14;
      vec3 shoal = vec3(0.045, 0.60, 0.50);
      vec3 pool = vec3(0.018, 0.45, 0.54);
      vec3 openWater = vec3(0.009, 0.19, 0.39);
      vec3 blue = mix(mix(shoal, pool, smoothstep(0.0, 8.5, tideline)), openWater, basin);
      vec2 bounded = p * vec2(0.9, 2.8);
      float hill = sin(bounded.x * 1.57 + sin(bounded.y * 0.72 + time * 0.6));
      float wake = sin(bounded.y + 0.74 * hill - time * 1.23);
      float wave = smoothstep(0.81, 0.97, wake) * smoothstep(-0.25, 0.52, sin(p.x * 1.4 - p.y * 1.14));
      blue *= 0.94 + 0.060 * wake + 0.07 * hill;
      blue += vec3(0.041, 0.16, 0.19) * wave * (1.0 - 0.76 * farWater);
      float glitterPath = p.x - 4.6 + hill;
      float glare = smoothstep(0.91, 0.99, wake) * exp(-0.09 * glitterPath * glitterPath);
      blue += vec3(0.24, 0.18, 0.082) * glare * (0.45 + 0.55 * smoothstep(5.0, 28.0, -p.y));
      float shallows = 1.0 - smoothstep(0.07, 2.3, tideline);
      float web = sin(p.x * 3.38 + p.y * 2.77 + 1.75 * sin(p.y * 1.12 - time * 0.41));
      float caustic = smoothstep(0.92, 0.99, web) * smoothstep(0.1, 0.67, sin(p.y * 3.97 - p.x * 2.01 + time * 0.54));
      blue = mix(blue, sand * vec3(0.81, 1.04, 1.08), 0.41 * shallows);
      blue += vec3(0.13, 0.21, 0.18) * caustic * shallows;
      float foam = 1.0 - smoothstep(0.06, 0.21 + 0.10 * grain, abs(tideline));
      float wash = 1.0 - smoothstep(0.04, 0.18, abs(tideline - 0.92 - 0.26 * hill));
      wash *= smoothstep(-0.37, 0.50, sin(p.x * 2.85 + 0.56 + time * 0.42));
      vec3 color = mix(sand, blue, smoothstep(-0.07, 0.11, tideline));
      color = mix(color, vec3(0.89, 0.96, 0.87), min(0.94, foam * 0.91 + wash * 0.80));
      color = mix(color, vec3(0.10, 0.37, 0.52), farWater * 0.37);
      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});

const daylight = () => new ShaderMaterial({
  side: BackSide,
  depthWrite: false,
  vertexShader: `
    varying vec3 worldPoint;
    void main() {
      worldPoint = (modelMatrix * vec4(position, 1.0)).xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    varying vec3 worldPoint;
    void main() {
      vec3 ray = normalize(worldPoint - cameraPosition);
      vec3 horizon = vec3(0.22, 0.66, 0.77);
      vec3 zenith = vec3(0.034, 0.27, 0.61);
      vec3 color = mix(horizon, zenith, smoothstep(-0.095, 0.135, ray.y));
      vec3 sun = normalize(vec3(-0.286, 0.081, -1.0));
      vec3 direction = ray - sun;
      color += vec3(0.58, 0.26, 0.065) * exp(-19.0 * length(direction));
      float light = 1.0 - smoothstep(0.019, 0.021, max(abs(direction.x), abs(direction.y)));
      color = mix(color, vec3(1.40, 1.07, 0.66), light);
      gl_FragColor = vec4(color, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
});

type Piece = { x: number; y: number; z: number; w: number; h: number; d: number; color: string; turn: number };

const sand = ['#e7bb71', '#edd08f', '#d0a56f', '#dfb579'];
const stone = ['#aca698', '#c0b3a0', '#b29b83', '#cbb399'];
const moss = ['#78a441', '#91b64a', '#6d9435', '#a6c75a'];
const bark = ['#956542', '#b1794c', '#aa7349', '#be8554'];
const foliage = ['#78ad31', '#93bf45', '#b0cc5b', '#91b648', '#6c9a43'];

class VoxelShore {
  private readonly pieces: Piece[] = [];

  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, turn = 0): void {
    this.pieces.push({ x, y, z, w, h, d, color, turn });
  }

  reef(x: number, z: number, width: number, depth: number, height: number, phase: number): void {
    const tile = 0.55;
    for (let i = -width; i <= width; i++) {
      for (let j = -depth; j <= depth; j++) {
        const contour = (i / width) ** 2 + (j / depth) ** 2;
        if (contour > 1.04 + Math.sin(i * 1.7 + j * 2.1 + phase) * 0.15) continue;
        const groundHeight = 0.11 + (1 - Math.min(1, contour)) * height;
        const top = Math.round(groundHeight / 0.23) * 0.23;
        const step = Math.abs(i * 61 + j * 113 + phase);
        const cx = x + i * tile;
        const cz = z + j * tile;
        this.box(cx, floor + top / 2.0 + 0.075, cz, tile, top + 0.15, tile, (top < 0.67 ? sand : stone)[step % 4]);
        if (top > 0.46 && step % 5 !== 1) {
          this.box(cx, floor + top + 0.21, cz, tile, 0.133, tile, moss[step % 4]);
          if (top > 1 && step % 11 === 2) this.box(cx, floor + top + 0.36, cz, tile * 0.68, 0.24, tile * 0.70, moss[(step + 1) % 4]);
        }
      }
    }
  }

  palm(x: number, y: number, z: number, scale: number, lean: number, bearing: number): void {
    const trunkHeight = 3.94 * scale;
    const segments = 15;
    for (let step = 0; step <= segments; step++) {
      const ratio = step / segments;
      const offset = lean * (0.25 * ratio + 0.75 * ratio * ratio);
      const width = (0.34 - 0.09 * ratio) * scale;
      this.box(x + offset, y + trunkHeight * ratio, z + ratio * 0.18 * scale,
        width, trunkHeight / segments + 0.023, width, bark[step % bark.length], step * 0.07);
    }
    const crown = [x + lean, y + trunkHeight + 0.04, z + 0.17 * scale];
    for (let frond = 0; frond < 7; frond++) {
      const angle = bearing + frond / 7 * Math.PI * 2;
      const length = (1.21 + (frond * 3 % 5) * 0.13) * scale;
      for (let leaf = 0; leaf < 7; leaf++) {
        const ratio = leaf / 6;
        const along = length * ratio;
        const down = (0.49 * Math.sin(ratio * Math.PI * 1.19) - 0.15 * ratio) * scale;
        const px = crown[0] + Math.cos(angle) * along;
        const pz = crown[2] + Math.sin(angle) * along;
        const py = crown[1] + down;
        const width = (0.37 - 0.15 * ratio) * scale;
        const tone = foliage[(frond + Math.floor(leaf / 2) + 1) % foliage.length];
        this.box(px, py, pz, length / 6 + 0.10, width * 0.73 + 0.105, width, tone, -angle);
        if (leaf > 0 && leaf < 6) {
          const span = width * (leaf > 4 ? 0.87 : 0.99);
          for (const sign of [-1, 1]) {
            this.box(px - Math.sin(angle) * span * sign, py - span * 0.23, pz + Math.cos(angle) * span * sign,
              (0.25 - ratio * 0.09) * scale, (0.22 - ratio * 0.025) * scale, span * 1.25,
              foliage[(frond + Math.floor(leaf / 2) + sign + foliage.length) % foliage.length], -angle);
          }
        }
      }
    }
    for (const [ox, oy, oz] of [[-0.15, -0.10, 0.13], [0.06, -0.18, -0.12], [0.16, -0.15, 0.12]]) {
      this.box(crown[0] + ox * scale, crown[1] + oy * scale, crown[2] + oz * scale, 0.22 * scale, 0.24 * scale, 0.23 * scale, '#b97f3c', 0.42);
    }
  }

  cloud(x: number, y: number, z: number, scale: number): void {
    const tiers = [[-1.98, 0.0, 1.48, 0.33, 1.1], [-0.71, 0.0, 1.30, 0.43, 1.40], [0.46, 0.05, 1.59, 0.51, 1.34], [1.67, 0.03, 1.10, 0.27, 1.06],
      [-0.82, 0.41, 1.07, 0.53, 1.07], [0.21, 0.46, 1.26, 0.61, 1.11], [0.50, 0.94, 0.82, 0.62, 0.85], [1.25, 0.34, 0.72, 0.30, 0.82], [-2.54, -0.04, 0.64, 0.15, 0.65]];
    for (const [dx, dy, w, h, d] of tiers) this.box(x + dx * scale, y + dy * scale, z + dy * 0.18, w * scale, h * scale, d * scale, '#f6f5eb');
  }

  beacon(x: number, y: number, z: number): void {
    const cream = '#f6e3b7';
    const red = '#cb523e';
    this.box(x, y + 0.11, z, 0.95, 0.22, 0.95, '#d1c4ac');
    for (const [height, step] of [[0.56, 0.58], [0.45, 0.51], [0.42, 0.48], [0.34, 0.43]]) {
      y += height / 2;
      this.box(x, y + 0.22, z, step, height, step, step === 0.51 || step === 0.43 ? red : cream);
      y += height / 2;
    }
    this.box(x, y + 0.28, z, 0.68, 0.135, 0.68, cream);
    this.box(x, y + 0.45, z, 0.36, 0.22, 0.36, '#ffdd8e');
    for (const dx of [-0.21, 0.21]) {
      for (const dz of [-0.21, 0.21]) this.box(x + dx, y + 0.45, z + dz, 0.046, 0.23, 0.046, '#8d5747');
    }
    this.box(x, y + 0.59, z, 0.61, 0.12, 0.61, red);
    this.box(x, y + 0.70, z, 0.44, 0.12, 0.44, red);
    this.box(x, y + 0.80, z, 0.24, 0.10, 0.24, '#b94736');
    this.box(x, y + 0.91, z, 0.07, 0.14, 0.07, '#be6745');
  }

  build(geometry: BoxGeometry, material: MeshLambertMaterial): InstancedMesh {
    const batch = new InstancedMesh(geometry, material, this.pieces.length);
    const matrix = new Matrix4();
    const scale = new Vector3();
    const color = new Color();
    this.pieces.forEach((piece, index) => {
      matrix.makeRotationY(piece.turn).scale(scale.set(piece.w, piece.h, piece.d)).setPosition(piece.x, piece.y, piece.z);
      batch.setMatrixAt(index, matrix);
      batch.setColorAt(index, color.set(piece.color));
    });
    batch.computeBoundingSphere();
    return batch;
  }
}

export class Shore {
  readonly group = new Group();
  private readonly skyGeometry = new SphereGeometry(83, 28, 16);
  private readonly seaGeometry = new PlaneGeometry(120, 108);
  private readonly geometry = new BoxGeometry();
  private readonly skyMaterial = daylight();
  private readonly seaMaterial = sea();
  private readonly colorMaterial = new MeshLambertMaterial({ color: '#ffffff' });
  private readonly scenery: InstancedMesh;

  constructor() {
    this.group.rotation.y = heading;
    const sky = new Mesh(this.skyGeometry, this.skyMaterial);
    sky.renderOrder = -10;
    this.group.add(sky);
    const beach = new Mesh(this.seaGeometry, this.seaMaterial);
    beach.rotation.x = -Math.PI / 2;
    beach.position.set(0, floor, -23);
    this.group.add(beach);

    const voxels = new VoxelShore();
    voxels.cloud(-5.8, 6.76, -32, 0.87);
    voxels.cloud(6.66, 5.01, -38.2, 0.75);
    voxels.cloud(-3.9, 2.56, -54, 0.61);
    voxels.cloud(13.3, 4.54, -60, 0.68);
    voxels.reef(-5.76, -27.3, 7, 4, 1.65, 3);
    voxels.beacon(-4.25, floor + 1.72, -27.1);
    voxels.palm(-7.42, floor + 0.99, -27.7, 0.37, 0.13, 0.12);
    voxels.palm(-4.40, floor + 1.04, -28.3, 0.27, 0.15, 0.2);
    voxels.reef(5.99, -18.8, 7, 4, 1.08, 16);
    voxels.palm(4.92, floor + 1.17, -18.5, 0.63, 0.43, 0.18);
    voxels.palm(6.36, floor + 1.33, -20.5, 0.81, -0.18, 0.44);
    voxels.reef(-2.74, -33.0, 2, 2, 0.42, 2);
    voxels.reef(2.85, -47.3, 4, 2, 0.68, 9);
    voxels.palm(-3.46, floor + 0.05, -5.0, 1.69, 0.67, 0.46);
    voxels.palm(4.80, floor + 0.03, -5.7, 1.19, -0.31, 0.76);
    for (let rock = 0; rock < 28; rock++) {
      const x = (rock * 73 % 139) / 15 - 4.4;
      const z = (rock * 59 % 133) / 18 - 3.1;
      const height = (3 + rock * 11 % 10) * 0.012;
      voxels.box(x, floor + height / 2, z, height * 2.2, height, height * 1.8, sand[rock % sand.length], rock * 0.7);
    }
    this.scenery = voxels.build(this.geometry, this.colorMaterial);
    this.group.add(this.scenery);
  }

  tick(time: number): void {
    this.seaMaterial.uniforms.time.value = time;
  }

  dispose(): void {
    this.scenery.dispose();
    this.geometry.dispose();
    this.skyGeometry.dispose();
    this.seaGeometry.dispose();
    this.skyMaterial.dispose();
    this.seaMaterial.dispose();
    this.colorMaterial.dispose();
    this.group.clear();
  }
}
