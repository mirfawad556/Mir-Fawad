import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/**
 * Sleek interactive 3D wireframe geometric core / neural RAG cube formed by
 * the coalesced voxel particles in Section 01 and carried down into the
 * floating bottom-right RAG assistant dock across the entire website.
 */
export class NeuralCore3D {
  public readonly group = new THREE.Group();
  public readonly spinGroup = new THREE.Group();
  private readonly innerGroup = new THREE.Group();
  private readonly ringGroup = new THREE.Group();

  private readonly outerWireMat: THREE.ShaderMaterial;
  private readonly innerWireMat: THREE.ShaderMaterial;
  private readonly glassShellMat: THREE.ShaderMaterial;
  private readonly voxelNodesMat: THREE.ShaderMaterial;
  private readonly orbitRingMat: THREE.ShaderMaterial;

  private readonly outerWireLines: THREE.LineSegments;
  private readonly innerWireLines: THREE.LineSegments;
  private readonly synapseLines: THREE.LineSegments;
  private readonly glassShellMesh: THREE.Mesh;
  private readonly voxelNodesMesh: THREE.InstancedMesh;
  private readonly orbitRingPrimary: THREE.Mesh;
  private readonly orbitRingSecondary: THREE.Mesh;

  private readonly uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uActiveBoost: { value: 0 },
    uPointer: { value: new THREE.Vector2(0, 0) },
  };

  constructor() {
    this.group.add(this.spinGroup);
    this.spinGroup.add(this.innerGroup);
    this.group.add(this.ringGroup);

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
        uniform float uActiveBoost;
        varying vec3 vNormalView;
        varying vec3 vViewDir;

        void main() {
          if (uOpacity <= 0.005) discard;
          vec3 N = normalize(vNormalView);
          vec3 V = normalize(vViewDir);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.3);

          vec3 darkCore = vec3(0.03, 0.085, 0.065);
          vec3 mintRim  = vec3(0.655, 0.953, 0.816); // #a7f3d0
          vec3 boostCol = vec3(0.204, 0.827, 0.600); // #34d399
          vec3 col = mix(darkCore, mintRim, fresnel * (0.72 + uActiveBoost * 0.25));
          col = mix(col, boostCol, uActiveBoost * fresnel * 0.22);
          float alpha = (0.16 + fresnel * (0.44 + uActiveBoost * 0.18)) * uOpacity;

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
        uniform float uActiveBoost;
        varying vec3 vPos;

        void main() {
          if (uOpacity <= 0.005) discard;
          float speed = 1.9 + uActiveBoost * 3.4;
          float pulse = 0.5 + 0.5 * sin(uTime * speed + vPos.y * 2.4 + vPos.x * 1.6);
          vec3 emerald = vec3(0.11, 0.38, 0.27);
          vec3 mintRim = vec3(0.655, 0.953, 0.816);
          vec3 col = mix(emerald, mintRim, 0.38 + pulse * 0.45 + uActiveBoost * 0.18);
          float alpha = min(1.0, (0.60 + pulse * 0.25 + uActiveBoost * 0.18)) * uOpacity;
          gl_FragColor = vec4(col, alpha);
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
        uniform float uActiveBoost;
        varying vec3 vPos;

        void main() {
          if (uOpacity <= 0.005) discard;
          float speed = 2.6 + uActiveBoost * 4.2;
          float wave = 0.5 + 0.5 * sin(uTime * speed - length(vPos) * 3.0 + vPos.z * 2.5);
          vec3 emerald = vec3(0.12, 0.42, 0.30);
          vec3 mintRim = vec3(0.655, 0.953, 0.816);
          vec3 col = mix(emerald, mintRim, 0.45 + wave * 0.45 + uActiveBoost * 0.15);
          float alpha = min(1.0, (0.50 + wave * 0.35 + uActiveBoost * 0.2)) * uOpacity;
          gl_FragColor = vec4(col, alpha);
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
    const faceOffset = 1.02;
    nodePositions.push(
      new THREE.Vector3(faceOffset, 0, 0),
      new THREE.Vector3(-faceOffset, 0, 0),
      new THREE.Vector3(0, faceOffset, 0),
      new THREE.Vector3(0, -faceOffset, 0),
      new THREE.Vector3(0, 0, faceOffset),
      new THREE.Vector3(0, 0, -faceOffset)
    );

    const nodeGeom = new RoundedBoxGeometry(0.088, 0.088, 0.088, 2, 0.015);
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
        uniform float uActiveBoost;
        varying vec3 vNormalView;
        varying vec3 vViewDir;

        void main() {
          if (uOpacity <= 0.005) discard;
          vec3 N = normalize(vNormalView);
          vec3 V = normalize(vViewDir);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.0);
          vec3 offWhite = vec3(0.88, 0.93, 0.91);
          vec3 softMint = vec3(0.655, 0.953, 0.816);
          vec3 col = mix(offWhite, softMint, 0.35 + fresnel * 0.65 + uActiveBoost * 0.25);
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

    // 5. Dual Orbital RAG Retrieval Rings encircling the cube
    this.orbitRingMat = new THREE.ShaderMaterial({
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
        uniform float uActiveBoost;
        varying vec3 vPos;

        void main() {
          if (uOpacity <= 0.005) discard;
          float angle = atan(vPos.y, vPos.x);
          float dash = 0.45 + 0.55 * sin(angle * 6.0 - uTime * (2.4 + uActiveBoost * 4.0));
          vec3 emerald = vec3(0.08, 0.44, 0.32);
          vec3 mintRim = vec3(0.655, 0.953, 0.816);
          vec3 col = mix(emerald, mintRim, 0.35 + dash * 0.55);
          float alpha = (0.18 + dash * (0.28 + uActiveBoost * 0.34)) * uOpacity;
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    const ringGeom1 = new THREE.TorusGeometry(1.76, 0.013, 8, 72);
    this.orbitRingPrimary = new THREE.Mesh(ringGeom1, this.orbitRingMat);
    this.orbitRingPrimary.rotation.x = Math.PI * 0.42;
    this.orbitRingPrimary.rotation.y = Math.PI * 0.14;
    this.ringGroup.add(this.orbitRingPrimary);

    const ringGeom2 = new THREE.TorusGeometry(1.92, 0.01, 8, 72);
    this.orbitRingSecondary = new THREE.Mesh(ringGeom2, this.orbitRingMat);
    this.orbitRingSecondary.rotation.x = -Math.PI * 0.34;
    this.orbitRingSecondary.rotation.y = -Math.PI * 0.24;
    this.ringGroup.add(this.orbitRingSecondary);

    this.group.visible = false;
  }

  public update(
    elapsed: number,
    coalesce: number,
    scrollPresence: number,
    scrollAngle: number,
    pointer: THREE.Vector2,
    worldPos: THREE.Vector3,
    scaleMultiplier = 1,
    activeBoost = 0
  ): void {
    const visibility = coalesce * scrollPresence;
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uOpacity.value = visibility;
    this.uniforms.uActiveBoost.value = activeBoost;
    this.uniforms.uPointer.value.copy(pointer);

    this.group.visible = visibility > 0.005;
    if (!this.group.visible) return;

    this.group.position.copy(worldPos);
    const easedScale = (0.35 + 0.65 * coalesce) * (0.72 + 0.28 * scrollPresence) * scaleMultiplier;
    this.group.scale.setScalar(easedScale);

    // Smooth ambient multi-axis revolution + scroll rotation + cursor tilt
    const boostSpin = activeBoost * 0.65;
    this.spinGroup.rotation.y = elapsed * (0.34 + boostSpin) + scrollAngle * 1.65 + pointer.x * 0.52;
    this.spinGroup.rotation.x =
      0.30 + Math.sin(elapsed * 0.42) * 0.14 - pointer.y * 0.38 + scrollAngle * 0.62;
    this.spinGroup.rotation.z = Math.cos(elapsed * 0.31) * 0.08 + scrollAngle * 0.18;

    // Inner core counter-rotates for dynamic neural depth
    this.innerGroup.rotation.y = -elapsed * (0.52 + boostSpin * 1.2) - scrollAngle * 1.9;
    this.innerGroup.rotation.z = elapsed * 0.26;

    // Orbital RAG data rings precess continuously around the cube
    this.ringGroup.rotation.z = elapsed * (0.24 + boostSpin * 0.8) + scrollAngle * 0.45;
    this.ringGroup.rotation.x = Math.sin(elapsed * 0.28) * 0.18;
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
    this.orbitRingPrimary.geometry.dispose();
    this.orbitRingSecondary.geometry.dispose();
    this.orbitRingMat.dispose();
  }
}
