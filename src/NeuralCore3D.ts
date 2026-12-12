import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * Sleek interactive 3D wireframe geometric core / neural cube formed by
 * the coalesced voxel particles in Section 01 (Morph Hero).
 */
export class NeuralCore3D {
  public readonly group = new THREE.Group();
  private readonly spinGroup = new THREE.Group();
  private readonly innerGroup = new THREE.Group();

  private readonly outerWireMat: THREE.ShaderMaterial;
  private readonly innerWireMat: THREE.ShaderMaterial;
  private readonly glassShellMat: THREE.ShaderMaterial;
  private readonly voxelNodesMat: THREE.ShaderMaterial;

  private readonly outerWireLines: THREE.LineSegments;
  private readonly innerWireLines: THREE.LineSegments;
  private readonly synapseLines: THREE.LineSegments;
  private readonly glassShellMesh: THREE.Mesh;
  private readonly voxelNodesMesh: THREE.InstancedMesh;

  private readonly uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uPointer: { value: new THREE.Vector2(0, 0) },
  };

  constructor() {
    this.group.add(this.spinGroup);
    this.spinGroup.add(this.innerGroup);

    // 1. Translucent obsidian-emerald glass core volume with mint Fresnel rim
    const shellGeom = new RoundedBoxGeometry(1.88, 1.88, 1.88, 3, 0.14);
    this.glassShellMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vNormalView;
        varying vec3 vViewDir;

        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalView = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec3 vNormalView;
        varying vec3 vViewDir;

        void main() {
          if (uOpacity <= 0.005) discard;
          vec3 N = normalize(vNormalView);
          vec3 V = normalize(vViewDir);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);

          vec3 darkCore = vec3(0.03, 0.08, 0.06);
          vec3 mintRim  = vec3(0.655, 0.953, 0.816); // #a7f3d0
          vec3 col = mix(darkCore, mintRim, fresnel * 0.72);
          float alpha = (0.14 + fresnel * 0.42) * uOpacity;

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });
    this.glassShellMesh = new THREE.Mesh(shellGeom, this.glassShellMat);
    this.spinGroup.add(this.glassShellMesh);

    // 2. Outer Chamfered Wireframe Cube & Diagnostic Lattice
    const outerBoxGeom = new THREE.BoxGeometry(2.04, 2.04, 2.04);
    const outerEdgesGeom = new THREE.EdgesGeometry(outerBoxGeom);
    outerBoxGeom.dispose();

    this.outerWireMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        varying vec3 vPos;

        void main() {
          if (uOpacity <= 0.005) discard;
          float pulse = 0.5 + 0.5 * sin(uTime * 1.9 + vPos.y * 2.4 + vPos.x * 1.6);
          vec3 emerald = vec3(0.11, 0.38, 0.27);
          vec3 mintRim = vec3(0.655, 0.953, 0.816);
          vec3 col = mix(emerald, mintRim, 0.35 + pulse * 0.45);
          gl_FragColor = vec4(col, (0.58 + pulse * 0.25) * uOpacity);
        }
      `,
    });
    this.outerWireLines = new THREE.LineSegments(outerEdgesGeom, this.outerWireMat);
    this.spinGroup.add(this.outerWireLines);

    // 3. Inner Rotating Geometric Neural Core (Icosahedron wireframe + synapse spokes)
    const icoGeom = new THREE.IcosahedronGeometry(0.92, 1);
    const innerEdgesGeom = new THREE.EdgesGeometry(icoGeom);
    icoGeom.dispose();

    this.innerWireMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uOpacity;
        varying vec3 vPos;

        void main() {
          if (uOpacity <= 0.005) discard;
          float wave = 0.5 + 0.5 * sin(uTime * 2.6 - length(vPos) * 3.0 + vPos.z * 2.5);
          vec3 emerald = vec3(0.12, 0.42, 0.30);
          vec3 mintRim = vec3(0.655, 0.953, 0.816);
          vec3 col = mix(emerald, mintRim, 0.45 + wave * 0.45);
          gl_FragColor = vec4(col, (0.48 + wave * 0.35) * uOpacity);
        }
      `,
    });
    this.innerWireLines = new THREE.LineSegments(innerEdgesGeom, this.innerWireMat);
    this.innerGroup.add(this.innerWireLines);

    // Neural synapse spokes connecting cube corners through the center
    const h = 1.02;
    const synapsePts: number[] = [];
    const corners: [number, number, number][] = [
      [-h, -h, -h], [h, -h, -h], [h, h, -h], [-h, h, -h],
      [-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h],
    ];
    for (const c of corners) {
      synapsePts.push(0, 0, 0, c[0], c[1], c[2]);
    }
    const synapseGeom = new THREE.BufferGeometry();
    synapseGeom.setAttribute("position", new THREE.Float32BufferAttribute(synapsePts, 3));
    this.synapseLines = new THREE.LineSegments(synapseGeom, this.innerWireMat);
    this.spinGroup.add(this.synapseLines);

    // 4. Coalesced 3D Beveled Pixel Nodes anchored at corners & edge midpoints
    const nodePositions: THREE.Vector3[] = [];
    for (const c of corners) {
      nodePositions.push(new THREE.Vector3(c[0], c[1], c[2]));
    }
    // 12 edge midpoints
    const edgeMidPairs: [number, number][] = [
      [0, 1], [1, 2], [2, 3], [3, 0],
      [4, 5], [5, 6], [6, 7], [7, 4],
      [0, 4], [1, 5], [2, 6], [3, 7],
    ];
    for (const [a, b] of edgeMidPairs) {
      nodePositions.push(
        new THREE.Vector3(
          (corners[a][0] + corners[b][0]) * 0.5,
          (corners[a][1] + corners[b][1]) * 0.5,
          (corners[a][2] + corners[b][2]) * 0.5
        )
      );
    }
    // 6 face centers
    const faceOffset = 1.02;
    nodePositions.push(
      new THREE.Vector3(faceOffset, 0, 0),
      new THREE.Vector3(-faceOffset, 0, 0),
      new THREE.Vector3(0, faceOffset, 0),
      new THREE.Vector3(0, -faceOffset, 0),
      new THREE.Vector3(0, 0, faceOffset),
      new THREE.Vector3(0, 0, -faceOffset)
    );

    const nodeGeom = new RoundedBoxGeometry(0.085, 0.085, 0.085, 2, 0.015);
    this.voxelNodesMat = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        varying vec3 vNormalView;
        varying vec3 vViewDir;

        void main() {
          vec4 worldInst = instanceMatrix * vec4(position, 1.0);
          vec4 mvPos = modelViewMatrix * worldInst;
          vNormalView = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uOpacity;
        varying vec3 vNormalView;
        varying vec3 vViewDir;

        void main() {
          if (uOpacity <= 0.005) discard;
          vec3 N = normalize(vNormalView);
          vec3 V = normalize(vViewDir);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.0);
          vec3 offWhite = vec3(0.88, 0.93, 0.91);
          vec3 softMint = vec3(0.655, 0.953, 0.816);
          vec3 col = mix(offWhite, softMint, 0.35 + fresnel * 0.65);
          gl_FragColor = vec4(col, uOpacity);
        }
      `,
    });

    this.voxelNodesMesh = new THREE.InstancedMesh(
      nodeGeom,
      this.voxelNodesMat,
      nodePositions.length
    );
    const dummy = new THREE.Object3D();
    nodePositions.forEach((p, idx) => {
      dummy.position.copy(p);
      dummy.updateMatrix();
      this.voxelNodesMesh.setMatrixAt(idx, dummy.matrix);
    });
    this.voxelNodesMesh.instanceMatrix.needsUpdate = true;
    this.spinGroup.add(this.voxelNodesMesh);

    this.group.visible = false;
  }

  public update(
    elapsed: number,
    coalesce: number,
    scrollPresence: number,
    scrollAngle: number,
    pointer: THREE.Vector2,
    worldPos: THREE.Vector3,
    scaleMultiplier = 1
  ): void {
    const visibility = coalesce * scrollPresence;
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uOpacity.value = visibility;
    this.uniforms.uPointer.value.copy(pointer);

    this.group.visible = visibility > 0.005;
    if (!this.group.visible) return;

    this.group.position.copy(worldPos);
    const easedScale = (0.35 + 0.65 * coalesce) * (0.72 + 0.28 * scrollPresence) * scaleMultiplier;
    this.group.scale.setScalar(easedScale);

    // Smooth ambient rotation + scroll rotation + cursor tilt
    this.spinGroup.rotation.y = elapsed * 0.28 + scrollAngle * 1.45 + pointer.x * 0.55;
    this.spinGroup.rotation.x = 0.28 + Math.sin(elapsed * 0.35) * 0.12 - pointer.y * 0.42 + scrollAngle * 0.55;

    // Inner core counter-rotates for dynamic neural depth
    this.innerGroup.rotation.y = -elapsed * 0.45 - scrollAngle * 1.8;
    this.innerGroup.rotation.z = elapsed * 0.22;
  }

  public dispose(): void {
    this.glassShellMesh.geometry.dispose();
    this.glassShellMat.dispose();
    this.outerWireLines.geometry.dispose();
    this.outerWireMat.dispose();
    this.innerWireLines.geometry.dispose();
    this.innerWireMat.dispose();
    this.synapseLines.geometry.dispose();
    this.voxelNodesMesh.geometry.dispose();
    this.voxelNodesMat.dispose();
  }
}
