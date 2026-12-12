import * as THREE from "three";
import { getTargetPixelRatio, isMobileViewport } from "./viewportPerf";

/**
 * Full-viewport muted emerald/sage (#133a2a) 3D dot matrix background
 * persisting behind all portfolio sections with subtle scroll depth flow
 * and cursor highlight.
 */
export class DotField3D {
  public readonly group = new THREE.Group();
  private readonly materials: THREE.ShaderMaterial[] = [];

  private readonly uniforms = {
    uTime: { value: 0 },
    uScroll: { value: 0 },
    uPointerWorld: { value: new THREE.Vector2(99, 99) },
    uPulseProgress: { value: -1 },
    uPixelRatio: { value: getTargetPixelRatio() },
  };

  constructor() {
    this.createFullScreenMatrix();
    this.createDeepParallaxDots();
  }

  private createFullScreenMatrix(): void {
    // Reduce background dot-matrix density by ~40% on mobile (< 768px) for 60fps mobile fill
    const isMobile = isMobileViewport();
    const cols = isMobile ? 84 : 108;
    const rows = isMobile ? 52 : 68;
    const count = cols * rows;

    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);

    const spanX = 32.0;
    const spanY = 20.5;

    let ptr = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1) - 0.5;
        const v = r / (rows - 1) - 0.5;
        const idx = r * cols + c;

        positions[ptr * 3 + 0] = u * spanX;
        positions[ptr * 3 + 1] = v * spanY;
        positions[ptr * 3 + 2] = -3.4;

        const hash = Math.sin(idx * 12.9898 + 4.1414) * 43758.5453;
        seeds[ptr] = hash - Math.floor(hash);
        ptr++;
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uScroll;
        uniform vec2 uPointerWorld;
        uniform float uPulseProgress;
        uniform float uPixelRatio;

        attribute float aSeed;

        varying float vAlpha;
        varying float vGlow;

        void main() {
          vec3 pos = position;

          // Subtle Z-wave shifts phase smoothly as the user scrolls down
          float wave = sin(pos.x * 0.42 + uTime * 0.52)
            * cos(pos.y * 0.46 + uTime * 0.38 + uScroll * 3.2);
          pos.z += wave * 0.34;

          // Seamless vertical parallax wrap across the dot grid during scroll
          float spanY = 20.5;
          pos.y = mod(pos.y + uScroll * 3.4 + spanY * 0.5, spanY) - spanY * 0.5;

          // Subtle cursor proximity lift and highlight
          float distPtr = length(pos.xy - uPointerWorld);
          float ptrInfluence = exp(-distPtr * distPtr * 0.24);
          pos.z += ptrInfluence * 0.55;

          // Dissolve shockwave pulse radiating out across the dot field
          float shock = 0.0;
          if (uPulseProgress >= 0.0 && uPulseProgress <= 1.25) {
            float radius = uPulseProgress * 13.0;
            float ringDist = abs(length(pos.xy) - radius);
            shock = exp(-ringDist * ringDist * 0.85) * (1.0 - smoothstep(0.55, 1.25, uPulseProgress));
            pos.z += shock * 0.75;
          }

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float depthFade = clamp(1.0 - ((-mvPosition.z - 8.5) * 0.04), 0.55, 1.0);
          float perspective = 12.0 / max(1.0, -mvPosition.z);

          gl_PointSize = (2.35 + aSeed * 0.55 + ptrInfluence * 1.15 + shock * 1.45)
            * uPixelRatio * perspective;

          float twinkle = 0.82 + 0.18 * sin(uTime * 1.05 + aSeed * 21.0);

          vGlow = clamp(ptrInfluence * 0.9 + shock * 1.15, 0.0, 1.0);
          vAlpha = clamp((0.68 + ptrInfluence * 0.28 + shock * 0.32) * depthFade * twinkle, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying float vGlow;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;

          float softEdge = 1.0 - smoothstep(0.28, 0.50, d);

          vec3 emeraldBase = vec3(0.105, 0.295, 0.215);
          vec3 mintAccent  = vec3(0.455, 0.785, 0.640);
          vec3 color = mix(emeraldBase, mintAccent, vGlow * 0.65);

          gl_FragColor = vec4(color, vAlpha * softEdge);
        }
      `,
    });

    this.materials.push(material);
    this.group.add(new THREE.Points(geometry, material));
  }

  private createDeepParallaxDots(): void {
    const count = isMobileViewport() ? 1080 : 1800;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const s1 = this.hash(i * 19.13 + 1.7);
      const s2 = this.hash(i * 41.71 + 9.2);
      const s3 = this.hash(i * 73.17 + 3.4);

      positions[i * 3 + 0] = (s1 - 0.5) * 34.0;
      positions[i * 3 + 1] = (s2 - 0.5) * 22.0;
      positions[i * 3 + 2] = -5.2 - s3 * 10.0;
      seeds[i] = s1;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uScroll;
        uniform float uPixelRatio;

        attribute float aSeed;
        varying float vAlpha;

        void main() {
          vec3 pos = position;
          pos.y += sin(uTime * 0.24 + aSeed * 25.0) * 0.16 + uScroll * 4.8;
          pos.y = mod(pos.y + 11.0, 22.0) - 11.0;
          pos.x += cos(uTime * 0.18 + aSeed * 19.0) * 0.12;

          vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float depthFade = smoothstep(-16.0, -5.0, pos.z);
          float perspective = 11.5 / max(1.0, -mvPosition.z);

          gl_PointSize = (1.7 + aSeed * 1.1) * uPixelRatio * perspective;
          vAlpha = (0.14 + 0.16 * (0.5 + 0.5 * sin(uTime * 0.8 + aSeed * 31.0))) * depthFade;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;

        void main() {
          vec2 uv = gl_PointCoord - vec2(0.5);
          float d = length(uv);
          if (d > 0.5) discard;
          float soft = 1.0 - smoothstep(0.22, 0.50, d);

          gl_FragColor = vec4(vec3(0.09, 0.26, 0.19), vAlpha * soft);
        }
      `,
    });

    this.materials.push(material);
    this.group.add(new THREE.Points(geometry, material));
  }

  private hash(n: number): number {
    const x = Math.sin(n) * 43758.5453123;
    return x - Math.floor(x);
  }

  public update(
    elapsed: number,
    pointerWorld: THREE.Vector2,
    shockProgress: number,
    scrollNormalized = 0
  ): void {
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uScroll.value = scrollNormalized;
    this.uniforms.uPointerWorld.value.copy(pointerWorld);
    this.uniforms.uPulseProgress.value = shockProgress;
  }

  public setPixelRatio(dpr: number): void {
    this.uniforms.uPixelRatio.value = Math.min(dpr, isMobileViewport() ? 1.5 : 2);
  }

  public dispose(): void {
    this.materials.forEach((m) => m.dispose());
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Points) {
        obj.geometry.dispose();
      }
    });
  }
}
