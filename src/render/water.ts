import { Color, PlaneGeometry, Mesh, ShaderMaterial } from 'three';

export function createWater(size: number, deep = '#18688e', light = '#36c9c0') {
  const material = new ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      detail: { value: 1 },
      deep: { value: new Color(deep) },
      light: { value: new Color(light) },
      foam: { value: new Color('#cbffee') },
    },
    vertexShader: `
      varying vec2 point;
      void main() {
        point = position.xy;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 point;
      uniform float time;
      uniform float detail;
      uniform vec3 deep;
      uniform vec3 light;
      uniform vec3 foam;
      void main() {
        vec2 p = floor(point * 25.0) / 25.0;
        float drift = time * 0.41;
        float swell = sin(p.y * 1.8 + p.x * 0.39 + drift);
        float crossSwell = sin(p.x * 1.16 - p.y * 0.91 - drift * 0.72);
        float bank = smoothstep(-4.0, 4.2, point.y + point.x * 0.32);
        vec3 color = mix(deep, light, 0.27 + bank * 0.45 + swell * 0.073 + crossSwell * 0.053);
        float wave = sin(p.y * 8.6 + p.x * 0.53 + crossSwell * 0.73 + drift * 1.8);
        vec2 tile = floor(p * vec2(1.3, 1.7));
        float spread = fract(dot(tile, vec2(0.7549, 0.5698)));
        float breakers = sin(p.x * 4.8 + p.y * 1.7 + crossSwell * 1.9 + drift);
        float crest = smoothstep(0.90, 0.997, wave) * smoothstep(0.60, 0.96, breakers) * smoothstep(0.08, 0.85, spread);
        color = mix(color, foam, crest * (0.21 + bank * 0.10));
        if (detail > 0.0) {
          float ripple = sin(p.y * 15.6 - p.x * 0.72 + swell * 0.72 + drift * 2.2);
          float fleck = smoothstep(0.91, 1.0, ripple) * smoothstep(0.78, 0.98, sin(p.x * 9.7 - p.y * 2.4 - drift));
          color = mix(color, foam, fleck * (0.08 + detail * 0.03));
        }
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const water = new Mesh(new PlaneGeometry(size, size), material);
  water.rotation.x = -Math.PI / 2;
  return water;
}
