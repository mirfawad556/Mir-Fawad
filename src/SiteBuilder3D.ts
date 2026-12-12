import * as THREE from "three";

export const WIREFRAME_LAYOUT = {
  halfW: 5.2,
  halfH: 2.85,
  headerY: 2.08,
  midY: -0.38,
  colX: 1.75,
  z: -0.75,
} as const;

/**
 * Generates structural target points for the dissolved "Mir Fawad" 3D pixel cubes
 * to coalesce directly into the right-column Neural Cube volume.
 */
export function buildNeuralCoalescePoints(
  count: number,
  centerOffset = new THREE.Vector3(2.0, 0, 0)
): THREE.Vector3[] {
  const anchors: THREE.Vector3[] = [];
  const half = 1.02;

  const pushEdge = (a: [number, number, number], b: [number, number, number], steps: number) => {
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      anchors.push(
        new THREE.Vector3(
          a[0] + (b[0] - a[0]) * t + centerOffset.x,
          a[1] + (b[1] - a[1]) * t + centerOffset.y,
          a[2] + (b[2] - a[2]) * t + centerOffset.z
        )
      );
    }
  };

  // 12 edges of outer neural cube
  const corners: [number, number, number][] = [
    [-half, -half, -half],
    [half, -half, -half],
    [half, half, -half],
    [-half, half, -half],
    [-half, -half, half],
    [half, -half, half],
    [half, half, half],
    [-half, half, half],
  ];
  const edgePairs: [number, number][] = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  for (const [i, j] of edgePairs) {
    pushEdge(corners[i], corners[j], 6);
  }

  // Inner octahedral neural core points
  const inner = 0.62;
  const innerPts: [number, number, number][] = [
    [inner, 0, 0], [-inner, 0, 0],
    [0, inner, 0], [0, -inner, 0],
    [0, 0, inner], [0, 0, -inner],
  ];
  for (let a = 0; a < innerPts.length; a++) {
    for (let b = a + 1; b < innerPts.length; b++) {
      pushEdge(innerPts[a], innerPts[b], 3);
    }
  }

  const result: THREE.Vector3[] = [];
  for (let i = 0; i < count; i++) {
    const src = anchors[(i * 7) % anchors.length];
    result.push(src.clone());
  }
  return result;
}

/**
 * Transient sleek dark-mode wireframe scaffold that draws across the stage
 * during the dissolve transition and smoothly hands off to the Hero & Neural Core.
 */
export class SiteBuilder3D {
  public readonly group = new THREE.Group();
  private readonly lineSegments: THREE.LineSegments;
  private readonly material: THREE.ShaderMaterial;

  private readonly uniforms = {
    uProgress: { value: 0 },
  };

  constructor() {
    const { halfW, halfH, headerY, midY, colX, z } = WIREFRAME_LAYOUT;

    const segments: [THREE.Vector3, THREE.Vector3][] = [
      [new THREE.Vector3(0, halfH, z), new THREE.Vector3(-halfW, halfH, z)],
      [new THREE.Vector3(0, halfH, z), new THREE.Vector3(halfW, halfH, z)],
      [new THREE.Vector3(0, -halfH, z), new THREE.Vector3(-halfW, -halfH, z)],
      [new THREE.Vector3(0, -halfH, z), new THREE.Vector3(halfW, -halfH, z)],
      [new THREE.Vector3(-halfW, 0, z), new THREE.Vector3(-halfW, halfH, z)],
      [new THREE.Vector3(-halfW, 0, z), new THREE.Vector3(-halfW, -halfH, z)],
      [new THREE.Vector3(halfW, 0, z), new THREE.Vector3(halfW, halfH, z)],
      [new THREE.Vector3(halfW, 0, z), new THREE.Vector3(halfW, -halfH, z)],
      [new THREE.Vector3(-halfW, headerY, z), new THREE.Vector3(halfW, headerY, z)],
      [new THREE.Vector3(-colX, headerY, z), new THREE.Vector3(-colX, -halfH, z)],
      [new THREE.Vector3(colX, headerY, z), new THREE.Vector3(colX, -halfH, z)],
      [new THREE.Vector3(-halfW, midY, z), new THREE.Vector3(halfW, midY, z)],
    ];

    const positions = new Float32Array(segments.length * 2 * 3);
    const lineProgress = new Float32Array(segments.length * 2);

    segments.forEach(([a, b], i) => {
      positions[i * 6 + 0] = a.x;
      positions[i * 6 + 1] = a.y;
      positions[i * 6 + 2] = a.z;
      positions[i * 6 + 3] = b.x;
      positions[i * 6 + 4] = b.y;
      positions[i * 6 + 5] = b.z;

      lineProgress[i * 2 + 0] = 0;
      lineProgress[i * 2 + 1] = 1;
    });

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute("aLineT", new THREE.BufferAttribute(lineProgress, 1));

    this.material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        attribute float aLineT;
        varying float vLineT;
        void main() {
          vLineT = aLineT;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uProgress;
        varying float vLineT;

        void main() {
          float drawT = clamp((uProgress - 0.30) / 0.46, 0.0, 1.0);
          if (vLineT > drawT || drawT <= 0.001) discard;

          float headGlow = exp(-pow((drawT - vLineT) * 9.0, 2.0));
          float fadeOut = 1.0 - smoothstep(0.74, 0.98, uProgress);

          vec3 emeraldLine = vec3(0.085, 0.255, 0.185);
          vec3 mintRim     = vec3(0.655, 0.953, 0.816);

          vec3 col = mix(emeraldLine, mintRim, headGlow * 0.85);
          float alpha = (0.36 + headGlow * 0.5) * fadeOut;
          if (alpha <= 0.003) discard;

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.lineSegments = new THREE.LineSegments(geometry, this.material);
    this.group.add(this.lineSegments);
  }

  public update(dissolveProgress: number): void {
    this.uniforms.uProgress.value = dissolveProgress;
  }

  public dispose(): void {
    this.lineSegments.geometry.dispose();
    this.material.dispose();
  }
}
