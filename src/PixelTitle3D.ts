import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { buildPixelWordmark, PixelVoxelCell } from "./pixelFont";
import { buildNeuralCoalescePoints } from "./SiteBuilder3D";
import { getTargetPixelRatio, isMobileViewport } from "./viewportPerf";

const MAX_MAGIC_MOTES = 1400;

export class PixelTitle3D {
  public readonly group = new THREE.Group();
  public readonly worldWidth: number;
  public readonly worldHeight: number;

  private readonly voxelMesh: THREE.InstancedMesh;
  private readonly voxelMaterial: THREE.ShaderMaterial;
  private readonly hoverEnergyAttr: THREE.InstancedBufferAttribute;
  private readonly hoverEnergy: Float32Array;
  private readonly prevFadeLevel: Float32Array;

  private readonly subtitleMesh: THREE.Mesh;
  private readonly subtitleMaterial: THREE.MeshBasicMaterial;
  private readonly subtitleCanvas: HTMLCanvasElement;
  private readonly subtitleTexture: THREE.CanvasTexture;

  private readonly burstPoints: THREE.Points;
  private readonly burstMaterial: THREE.ShaderMaterial;

  private readonly magicPoints: THREE.Points;
  private readonly magicMaterial: THREE.ShaderMaterial;
  private readonly magicPosAttr: THREE.BufferAttribute;
  private readonly magicMetaAttr: THREE.BufferAttribute;
  private readonly magicPositions = new Float32Array(MAX_MAGIC_MOTES * 3);
  private readonly magicVelocities = new Float32Array(MAX_MAGIC_MOTES * 3);
  private readonly magicLife = new Float32Array(MAX_MAGIC_MOTES);
  private readonly magicMaxLife = new Float32Array(MAX_MAGIC_MOTES);
  private readonly magicSeeds = new Float32Array(MAX_MAGIC_MOTES);
  private readonly magicMeta = new Float32Array(MAX_MAGIC_MOTES * 3);
  private magicCursor = 0;

  private readonly cells: PixelVoxelCell[];
  private prevCursorLocal: THREE.Vector3 | null = null;

  private readonly uniforms = {
    uTime: { value: 0 },
    uAssemble: { value: 0 },
    uDissolve: { value: 0 },
    uMorphOffset: { value: new THREE.Vector3(2.0, 0, 0) },
    uPixelRatio: { value: getTargetPixelRatio() },
  };

  constructor(maxAnisotropy = 4) {
    const { cells, width, height } = buildPixelWordmark("Mir Fawad", 0.088, 2);
    this.cells = cells;
    this.worldWidth = width + 0.088;
    this.worldHeight = height + 0.088;

    const count = this.cells.length;
    this.hoverEnergy = new Float32Array(count);
    this.prevFadeLevel = new Float32Array(count);

    // 1. True 3D Beveled Voxel Cubes (RoundedBoxGeometry)
    const boxSize = 0.072;
    const cubeDepth = boxSize * 1.48;
    const cubeGeom = new RoundedBoxGeometry(boxSize, boxSize, cubeDepth, 2, boxSize * 0.16);

    const aOrigin = new Float32Array(count * 3);
    const aTarget = new Float32Array(count * 3);
    const aNorm = new Float32Array(count * 2);
    const aSeed = new Float32Array(count);

    const neuralCoalesceTargets = buildNeuralCoalescePoints(count, new THREE.Vector3(0, 0, 0));
    const dummy = new THREE.Object3D();

    this.voxelMaterial = new THREE.ShaderMaterial({
      transparent: true,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uAssemble;
        uniform float uDissolve;
        uniform vec3 uMorphOffset;

        attribute vec3 aOrigin;
        attribute vec3 aTarget;
        attribute vec2 aNorm;
        attribute float aSeed;
        attribute float aHoverEnergy;

        varying vec3 vObjNormal;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying float vHoverFade;
        varying float vHaloEdge;
        varying float vSnapMix;

        float easeOutCubic(float t) {
          float p = 1.0 - t;
          return 1.0 - p * p * p;
        }

        float easeInOutCubic(float t) {
          return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
        }

        mat3 rotateY3(float a) {
          float c = cos(a); float s = sin(a);
          return mat3(c, 0.0, s, 0.0, 1.0, 0.0, -s, 0.0, c);
        }

        mat3 rotateX3(float a) {
          float c = cos(a); float s = sin(a);
          return mat3(1.0, 0.0, 0.0, 0.0, c, -s, 0.0, s, c);
        }

        void main() {
          // 1) Crisp voxel assembly from Z depth
          float assembleDelay = aNorm.x * 0.40 + aSeed * 0.14;
          float tAsm = clamp((uAssemble - assembleDelay) / 0.52, 0.0, 1.0);
          float asmEase = easeOutCubic(tAsm);

          vec3 startOffset = vec3(
            (aSeed - 0.5) * 1.3,
            (fract(aSeed * 7.3) - 0.5) * 1.1,
            (aSeed - 0.45) * 4.5 + 1.6
          ) * (1.0 - asmEase);

          // Gentle floating idle rhythm
          float idleZ = sin(uTime * 1.35 + aNorm.x * 5.0 + aSeed * 6.28) * 0.014;

          // 2) Snappy cursor hover pixel-fade
          float hEnergy = clamp(aHoverEnergy, 0.0, 1.0) * (1.0 - smoothstep(0.0, 0.10, uDissolve));
          float cursorFade = smoothstep(0.16 + aSeed * 0.14, 0.84, hEnergy);
          float haloEdge = sin(hEnergy * 3.14159);

          // 3) Smooth dissolve-to-build: explode into swirling 3D cubes -> coalesce into Neural Core
          float waveTrigger = aNorm.x * 0.22 + aSeed * 0.14;
          float tExplode = clamp((uDissolve - waveTrigger) / 0.36, 0.0, 1.0);
          float tSnap = easeInOutCubic(clamp((uDissolve - (0.34 + aSeed * 0.14)) / 0.52, 0.0, 1.0));

          vec3 explodeVel = vec3(
            (aOrigin.x * 0.42) + (aSeed - 0.5) * 2.1,
            (aOrigin.y * 0.65) + (fract(aSeed * 13.7) - 0.45) * 1.9,
            0.9 + fract(aSeed * 5.1) * 1.8
          );

          vec3 swirl = vec3(
            sin(tExplode * 4.2 + aSeed * 18.0),
            cos(tExplode * 3.6 + aNorm.x * 14.0),
            sin(tExplode * 4.8 + aSeed * 9.0)
          ) * (0.48 * sin(tExplode * 3.14159));

          vec3 explodedPos = aOrigin + explodeVel * (tExplode * 1.15) + swirl;
          vec3 buildPos = mix(explodedPos, aTarget + uMorphOffset, tSnap);

          vec3 hoverLift = vec3(
            (aSeed - 0.5) * 0.08 * hEnergy,
            (fract(aSeed * 9.1) - 0.35) * 0.10 * hEnergy,
            haloEdge * 0.28 + hEnergy * 0.15
          ) * (1.0 - tExplode);

          vec3 centerPos = mix(
            aOrigin + startOffset + vec3(0.0, 0.0, idleZ) + hoverLift,
            buildPos,
            smoothstep(0.0, 0.04, tExplode)
          );

          // Scale cubes smoothly into neural core nodes and hand off cleanly
          float buildScale = mix(1.0, 0.32, tSnap);
          float cubeScale = mix(0.0, 1.0, asmEase) * (1.0 - cursorFade * 0.96) * buildScale;

          float spin = hEnergy * (1.8 + aSeed * 2.4) * (1.0 - tExplode)
            + sin(tExplode * 3.14159) * (3.2 + aSeed * 4.2) * (1.0 - tSnap * 0.9);
          mat3 rotMat = rotateY3(spin) * rotateX3(spin * 0.65);

          vec3 localPos = rotMat * (position * cubeScale);
          vec3 rotatedNormal = rotMat * normal;

          vec4 mvPosition = modelViewMatrix * vec4(centerPos + localPos, 1.0);

          vObjNormal = normal;
          vNormalView = normalize(normalMatrix * rotatedNormal);
          vViewDir = normalize(-mvPosition.xyz);
          vHoverFade = cursorFade;
          vHaloEdge = haloEdge;
          vSnapMix = tSnap;

          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uDissolve;

        varying vec3 vObjNormal;
        varying vec3 vNormalView;
        varying vec3 vViewDir;
        varying float vHoverFade;
        varying float vHaloEdge;
        varying float vSnapMix;

        void main() {
          float fadeAlpha = 1.0 - smoothstep(0.45, 0.96, vHoverFade);
          // Hand off cleanly into NeuralCore3D as uDissolve finishes
          float handoffAlpha = 1.0 - smoothstep(0.76, 0.99, uDissolve);
          float alpha = fadeAlpha * handoffAlpha;
          if (alpha <= 0.01) discard;

          vec3 N = normalize(vNormalView);
          vec3 V = normalize(vViewDir);
          vec3 keyLight = normalize(vec3(0.32, 0.58, 1.0));
          vec3 rimLightDir = normalize(vec3(-0.65, 0.50, -0.35));

          float diffuse = max(dot(N, keyLight), 0.0);
          vec3 halfVec = normalize(keyLight + V);
          float specular = pow(max(dot(N, halfVec), 0.0), 32.0);
          float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.3);
          float backRim = max(dot(N, rimLightDir), 0.0);

          float frontMask = smoothstep(0.62, 0.94, vObjNormal.z);
          float bevelMask = smoothstep(0.10, 0.52, vObjNormal.z) * (1.0 - smoothstep(0.65, 0.95, vObjNormal.z));

          vec3 matteOffWhite = vec3(0.91, 0.935, 0.925) * (0.76 + diffuse * 0.24);
          vec3 darkMetalBase = vec3(0.065, 0.095, 0.085);
          vec3 darkMetal = darkMetalBase * (0.55 + diffuse * 0.65) + vec3(0.24, 0.34, 0.30) * specular * 0.9;

          vec3 baseCol = mix(darkMetal, matteOffWhite, frontMask);

          vec3 softMint = vec3(0.655, 0.953, 0.816);
          float rimStrength = clamp(bevelMask * 0.68 + fresnel * (0.48 + backRim * 0.35), 0.0, 1.0);
          vec3 col = mix(baseCol, softMint, rimStrength * 0.62);

          vec3 wireNodeCol = mix(vec3(0.12, 0.35, 0.25), softMint, 0.55);
          col = mix(col, wireNodeCol, smoothstep(0.45, 1.0, vSnapMix) * 0.85);
          col = mix(col, softMint, clamp(vHaloEdge * 0.82, 0.0, 1.0));

          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.voxelMesh = new THREE.InstancedMesh(cubeGeom, this.voxelMaterial, count);
    this.voxelMesh.frustumCulled = false;

    for (let i = 0; i < count; i++) {
      const cell = this.cells[i];
      const target = neuralCoalesceTargets[i];

      dummy.position.set(0, 0, 0);
      dummy.updateMatrix();
      this.voxelMesh.setMatrixAt(i, dummy.matrix);

      aOrigin[i * 3 + 0] = cell.x;
      aOrigin[i * 3 + 1] = cell.y;
      aOrigin[i * 3 + 2] = 0;

      aTarget[i * 3 + 0] = target.x;
      aTarget[i * 3 + 1] = target.y;
      aTarget[i * 3 + 2] = target.z;

      aNorm[i * 2 + 0] = cell.normX;
      aNorm[i * 2 + 1] = cell.normY;
      aSeed[i] = cell.seed;
    }

    this.hoverEnergyAttr = new THREE.InstancedBufferAttribute(this.hoverEnergy, 1);
    this.hoverEnergyAttr.setUsage(THREE.DynamicDrawUsage);

    cubeGeom.setAttribute("aOrigin", new THREE.InstancedBufferAttribute(aOrigin, 3));
    cubeGeom.setAttribute("aTarget", new THREE.InstancedBufferAttribute(aTarget, 3));
    cubeGeom.setAttribute("aNorm", new THREE.InstancedBufferAttribute(aNorm, 2));
    cubeGeom.setAttribute("aSeed", new THREE.InstancedBufferAttribute(aSeed, 1));
    cubeGeom.setAttribute("aHoverEnergy", this.hoverEnergyAttr);

    this.group.add(this.voxelMesh);

    // 2. Crisp 3D Monospace Role Micro-Tag ("AI & FULL-STACK DEVELOPER")
    this.subtitleCanvas = document.createElement("canvas");
    this.subtitleCanvas.width = 2048;
    this.subtitleCanvas.height = 192;
    this.subtitleTexture = new THREE.CanvasTexture(this.subtitleCanvas);
    this.subtitleTexture.anisotropy = maxAnisotropy;
    this.subtitleTexture.minFilter = THREE.LinearMipmapLinearFilter;
    this.subtitleTexture.magFilter = THREE.LinearFilter;
    this.drawSubtitleTexture();

    if (typeof document !== "undefined" && "fonts" in document) {
      void document.fonts.ready.then(() => {
        this.drawSubtitleTexture();
      });
    }

    const subtitleWidth = Math.min(this.worldWidth * 0.88, 5.2);
    const subtitleHeight = subtitleWidth * (this.subtitleCanvas.height / this.subtitleCanvas.width);
    const subtitleGeom = new THREE.PlaneGeometry(subtitleWidth, subtitleHeight);
    this.subtitleMaterial = new THREE.MeshBasicMaterial({
      map: this.subtitleTexture,
      transparent: true,
      depthWrite: false,
      opacity: 0,
    });

    this.subtitleMesh = new THREE.Mesh(subtitleGeom, this.subtitleMaterial);
    this.subtitleMesh.position.set(0, -this.worldHeight * 0.5 - 0.36, 0.05);
    this.group.add(this.subtitleMesh);

    // 3. Magical Cursor-Fade Micro-Pixel Sparkles
    this.magicPosAttr = new THREE.BufferAttribute(this.magicPositions, 3);
    this.magicPosAttr.setUsage(THREE.DynamicDrawUsage);
    this.magicMetaAttr = new THREE.BufferAttribute(this.magicMeta, 3);
    this.magicMetaAttr.setUsage(THREE.DynamicDrawUsage);

    const magicGeom = new THREE.BufferGeometry();
    magicGeom.setAttribute("position", this.magicPosAttr);
    magicGeom.setAttribute("aMeta", this.magicMetaAttr);

    this.magicMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        uniform float uPixelRatio;
        attribute vec3 aMeta;

        varying float vLife;
        varying float vSeed;

        void main() {
          vLife = aMeta.x;
          vSeed = aMeta.y;

          if (vLife <= 0.001) {
            gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
            gl_PointSize = 0.0;
            return;
          }

          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float perspective = 13.5 / max(1.0, -mvPosition.z);
          float pulse = 0.72 + 0.28 * sin((1.0 - vLife) * 16.0 + vSeed * 25.0);
          gl_PointSize = aMeta.z * uPixelRatio * perspective * (0.45 + vLife * 0.85) * pulse;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vLife;
        varying float vSeed;

        void main() {
          if (vLife <= 0.005) discard;

          vec2 uv = abs(gl_PointCoord - vec2(0.5));
          float sqDist = max(uv.x, uv.y);
          if (sqDist > 0.5) discard;

          float core = 1.0 - smoothstep(0.18, 0.30, sqDist);
          float halo = 1.0 - smoothstep(0.15, 0.50, length(uv));

          vec3 pearlWhite = vec3(0.94, 0.97, 0.96);
          vec3 softMint   = vec3(0.655, 0.953, 0.816);
          vec3 emerald    = vec3(0.14, 0.42, 0.30);

          vec3 col = mix(emerald, softMint, smoothstep(0.0, 0.65, vLife));
          col = mix(col, pearlWhite, core * 0.85);

          float alpha = vLife * (core * 0.85 + halo * 0.45);
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

    this.magicPoints = new THREE.Points(magicGeom, this.magicMaterial);
    this.magicPoints.frustumCulled = false;
    this.group.add(this.magicPoints);

    // 4. Secondary Micro-Pixel Dust Burst trailing into the Neural Cube
    const shardsPerCube = 8;
    const totalShards = count * shardsPerCube;

    const shardOrigin = new Float32Array(totalShards * 3);
    const shardTarget = new Float32Array(totalShards * 3);
    const shardVelocity = new Float32Array(totalShards * 3);
    const shardMeta = new Float32Array(totalShards * 3);

    for (let i = 0; i < count; i++) {
      const cell = this.cells[i];
      const anchor = neuralCoalesceTargets[i];
      for (let s = 0; s < shardsPerCube; s++) {
        const idx = i * shardsPerCube + s;
        const r1 = this.hash(idx * 1.13 + 3.1);
        const r2 = this.hash(idx * 2.71 + 7.7);
        const r3 = this.hash(idx * 5.37 + 11.3);
        const r4 = this.hash(idx * 8.19 + 19.9);

        shardOrigin[idx * 3 + 0] = cell.x + (r1 - 0.5) * 0.068;
        shardOrigin[idx * 3 + 1] = cell.y + (r2 - 0.5) * 0.068;
        shardOrigin[idx * 3 + 2] = (r3 - 0.5) * 0.08;

        const angle = r1 * Math.PI * 2;
        const elev = (r2 - 0.45) * Math.PI;
        const speed = 1.0 + r3 * 2.1;
        shardVelocity[idx * 3 + 0] = Math.cos(angle) * Math.cos(elev) * speed;
        shardVelocity[idx * 3 + 1] = Math.sin(elev) * speed * 0.85;
        shardVelocity[idx * 3 + 2] = (0.5 + Math.sin(angle) * 0.6) * speed;

        shardTarget[idx * 3 + 0] = anchor.x + (r1 - 0.5) * 0.18;
        shardTarget[idx * 3 + 1] = anchor.y + (r2 - 0.5) * 0.18;
        shardTarget[idx * 3 + 2] = anchor.z + (r3 - 0.5) * 0.18;

        shardMeta[idx * 3 + 0] = cell.normX;
        shardMeta[idx * 3 + 1] = r4;
        shardMeta[idx * 3 + 2] = r3;
      }
    }

    const burstGeom = new THREE.BufferGeometry();
    burstGeom.setAttribute("position", new THREE.BufferAttribute(shardOrigin, 3));
    burstGeom.setAttribute("aTarget", new THREE.BufferAttribute(shardTarget, 3));
    burstGeom.setAttribute("aVelocity", new THREE.BufferAttribute(shardVelocity, 3));
    burstGeom.setAttribute("aMeta", new THREE.BufferAttribute(shardMeta, 3));

    this.burstMaterial = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: this.uniforms,
      vertexShader: /* glsl */ `
        uniform float uDissolve;
        uniform float uPixelRatio;
        uniform vec3 uMorphOffset;

        attribute vec3 aTarget;
        attribute vec3 aVelocity;
        attribute vec3 aMeta;

        varying float vAlpha;
        varying float vPhase;

        float easeInOutCubic(float t) {
          return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(-2.0 * t + 2.0, 3.0) / 2.0;
        }

        void main() {
          float normX = aMeta.x;
          float seed  = aMeta.y;

          float trigger = normX * 0.22 + seed * 0.14;
          float tErupt = clamp((uDissolve - trigger) / 0.36, 0.0, 1.0);
          float tSnap  = easeInOutCubic(clamp((uDissolve - (0.34 + seed * 0.14)) / 0.52, 0.0, 1.0));

          vec3 curl = vec3(
            sin(tErupt * 4.2 + seed * 18.0),
            cos(tErupt * 3.8 + normX * 14.0),
            sin(tErupt * 5.1 + seed * 9.0)
          ) * (0.48 * sin(tErupt * 3.14159));

          vec3 burstPos = position + aVelocity * (tErupt * 1.15) + curl;
          vec3 finalPos = mix(burstPos, aTarget + uMorphOffset, tSnap);

          vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
          gl_Position = projectionMatrix * mvPosition;

          float fadeIn = smoothstep(0.02, 0.16, tErupt);
          float settleFade = 1.0 - smoothstep(0.74, 0.98, uDissolve);
          float arrivalFlash = sin(tSnap * 3.14159) * 0.55;

          float sizeBase = mix(3.1, 1.7, tSnap);
          gl_PointSize = (sizeBase + arrivalFlash * 1.2) * uPixelRatio * (13.0 / max(1.0, -mvPosition.z)) * 0.45;

          vAlpha = fadeIn * settleFade * (0.58 + arrivalFlash * 0.35);
          vPhase = tSnap;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        varying float vPhase;

        void main() {
          if (vAlpha <= 0.005) discard;

          vec2 uv = abs(gl_PointCoord - vec2(0.5));
          if (max(uv.x, uv.y) > 0.46) discard;

          vec3 offWhite = vec3(0.93, 0.95, 0.94);
          vec3 mintRim  = vec3(0.655, 0.953, 0.816);
          vec3 col = mix(offWhite, mintRim, smoothstep(0.05, 0.65, vPhase));

          gl_FragColor = vec4(col, vAlpha);
        }
      `,
    });

    this.burstPoints = new THREE.Points(burstGeom, this.burstMaterial);
    this.burstPoints.frustumCulled = false;
    this.group.add(this.burstPoints);
  }

  private drawSubtitleTexture(): void {
    const ctx = this.subtitleCanvas.getContext("2d");
    if (!ctx) return;

    const w = this.subtitleCanvas.width;
    const h = this.subtitleCanvas.height;
    ctx.clearRect(0, 0, w, h);

    const text = "AI & FULL-STACK DEVELOPER";
    ctx.font = "500 50px 'JetBrains Mono', ui-monospace, monospace";
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(161, 212, 194, 0.78)";

    const tracking = 16;
    const widths = Array.from(text).map((ch) => ctx.measureText(ch).width);
    const totalWidth =
      widths.reduce((acc, cw) => acc + cw, 0) + tracking * (text.length - 1);

    let cursorX = (w - totalWidth) * 0.5;
    const centerY = h * 0.5;

    for (let i = 0; i < text.length; i++) {
      ctx.fillText(text[i], cursorX, centerY);
      cursorX += widths[i] + tracking;
    }

    this.subtitleTexture.needsUpdate = true;
  }

  private hash(n: number): number {
    const x = Math.sin(n) * 43758.5453123;
    return x - Math.floor(x);
  }

  private spawnMagicMotes(
    x: number,
    y: number,
    z: number,
    vxBias: number,
    vyBias: number,
    count: number
  ): void {
    for (let k = 0; k < count; k++) {
      const idx = this.magicCursor;
      this.magicCursor = (this.magicCursor + 1) % MAX_MAGIC_MOTES;

      const s1 = Math.random();
      const s2 = Math.random();
      const s3 = Math.random();
      const angle = s1 * Math.PI * 2;

      this.magicPositions[idx * 3 + 0] = x + (s1 - 0.5) * 0.065;
      this.magicPositions[idx * 3 + 1] = y + (s2 - 0.5) * 0.065;
      this.magicPositions[idx * 3 + 2] = z + (s3 - 0.2) * 0.08;

      const radial = 0.22 + s3 * 0.55;
      this.magicVelocities[idx * 3 + 0] = Math.cos(angle) * radial * 0.65 + vxBias * 0.25;
      this.magicVelocities[idx * 3 + 1] = Math.sin(angle) * radial * 0.55 + 0.32 + vyBias * 0.2;
      this.magicVelocities[idx * 3 + 2] = 0.25 + s2 * 0.65;

      const life = 0.48 + s1 * 0.45;
      this.magicLife[idx] = life;
      this.magicMaxLife[idx] = life;
      this.magicSeeds[idx] = s3;
      this.magicMeta[idx * 3 + 0] = 1.0;
      this.magicMeta[idx * 3 + 1] = s3;
      this.magicMeta[idx * 3 + 2] = 2.8 + s2 * 3.6;
    }
  }

  public setMorphTargetOffset(offset: THREE.Vector3): void {
    this.uniforms.uMorphOffset.value.copy(offset);
  }

  public resetHoverAndMagic(): void {
    this.hoverEnergy.fill(0);
    this.prevFadeLevel.fill(0);
    this.hoverEnergyAttr.needsUpdate = true;
    this.magicLife.fill(0);
    for (let i = 0; i < MAX_MAGIC_MOTES; i++) {
      this.magicMeta[i * 3 + 0] = 0;
    }
    this.magicMetaAttr.needsUpdate = true;
    this.prevCursorLocal = null;
  }

  public isHoveringWordmark(cursorLocal: THREE.Vector3 | null): boolean {
    if (!cursorLocal) return false;
    return (
      Math.abs(cursorLocal.x) <= this.worldWidth * 0.54 &&
      Math.abs(cursorLocal.y) <= this.worldHeight * 0.72
    );
  }

  public update(
    elapsed: number,
    dt: number,
    assembleProgress: number,
    dissolveProgress: number,
    cursorLocal: THREE.Vector3 | null
  ): void {
    this.uniforms.uTime.value = elapsed;
    this.uniforms.uAssemble.value = assembleProgress;
    this.uniforms.uDissolve.value = dissolveProgress;

    this.group.visible = dissolveProgress < 0.995;

    const subIn = THREE.MathUtils.smoothstep(assembleProgress, 0.38, 0.96);
    const subOut = 1.0 - THREE.MathUtils.smoothstep(dissolveProgress, 0.0, 0.30);
    this.subtitleMaterial.opacity = subIn * subOut;
    this.subtitleMesh.position.z = 0.05 - dissolveProgress * 0.25;
    this.subtitleMesh.visible = this.subtitleMaterial.opacity > 0.005;

    let vxBias = 0;
    let vyBias = 0;
    let cursorMovedDist = 0;
    if (cursorLocal && this.prevCursorLocal && dt > 0.0001) {
      const dx = cursorLocal.x - this.prevCursorLocal.x;
      const dy = cursorLocal.y - this.prevCursorLocal.y;
      cursorMovedDist = Math.hypot(dx, dy);
      vxBias = THREE.MathUtils.clamp(dx / dt, -3.5, 3.5);
      vyBias = THREE.MathUtils.clamp(dy / dt, -3.5, 3.5);
    }
    if (cursorLocal) {
      if (!this.prevCursorLocal) {
        this.prevCursorLocal = cursorLocal.clone();
      } else {
        this.prevCursorLocal.copy(cursorLocal);
      }
    } else {
      this.prevCursorLocal = null;
    }

    const canHoverFade = dissolveProgress < 0.01 && assembleProgress > 0.45;
    const brushRadius = 0.38;
    const riseRate = 1 - Math.exp(-dt * 42.0);
    const healRate = Math.exp(-dt * 6.5);

    let energyDirty = false;
    for (let i = 0; i < this.cells.length; i++) {
      const cell = this.cells[i];
      let target = 0;

      if (canHoverFade && cursorLocal) {
        const dx = cell.x - cursorLocal.x;
        const dy = cell.y - cursorLocal.y;
        const d = Math.hypot(dx, dy);
        if (d < brushRadius) {
          const u = 1.0 - d / brushRadius;
          target = u * u * (3.0 - 2.0 * u);
        }
      }

      const prev = this.hoverEnergy[i];
      let next = prev;

      if (target > prev) {
        next = prev + (target - prev) * riseRate;
      } else {
        next = prev * healRate;
        if (next < 0.002) next = 0;
      }

      if (next !== prev) {
        this.hoverEnergy[i] = next;
        energyDirty = true;
      }

      const prevLevel = this.prevFadeLevel[i];
      if (canHoverFade && next > 0.28) {
        if (
          next - prevLevel > 0.06 ||
          (cursorMovedDist > 0.012 && next > 0.55 && Math.random() < 0.28)
        ) {
          this.spawnMagicMotes(cell.x, cell.y, 0.05, vxBias, vyBias, next > 0.65 ? 3 : 2);
        }
      }
      this.prevFadeLevel[i] = next;
    }

    if (energyDirty) {
      this.hoverEnergyAttr.needsUpdate = true;
    }

    let motesAlive = false;
    for (let i = 0; i < MAX_MAGIC_MOTES; i++) {
      const life = this.magicLife[i];
      if (life <= 0) continue;

      motesAlive = true;
      const nextLife = life - dt;
      if (nextLife <= 0) {
        this.magicLife[i] = 0;
        this.magicMeta[i * 3 + 0] = 0;
        continue;
      }

      this.magicLife[i] = nextLife;
      const maxL = this.magicMaxLife[i];
      const lifeNorm = nextLife / maxL;
      const seed = this.magicSeeds[i];

      const drag = Math.exp(-dt * 1.9);
      this.magicVelocities[i * 3 + 0] *= drag;
      this.magicVelocities[i * 3 + 1] = this.magicVelocities[i * 3 + 1] * drag + dt * 0.14;
      this.magicVelocities[i * 3 + 2] *= drag;

      const swirlX = Math.sin(elapsed * 3.4 + seed * 19.0) * 0.12;
      const swirlY = Math.cos(elapsed * 2.9 + seed * 14.0) * 0.08;

      this.magicPositions[i * 3 + 0] += (this.magicVelocities[i * 3 + 0] + swirlX) * dt;
      this.magicPositions[i * 3 + 1] += (this.magicVelocities[i * 3 + 1] + swirlY) * dt;
      this.magicPositions[i * 3 + 2] += this.magicVelocities[i * 3 + 2] * dt;

      this.magicMeta[i * 3 + 0] = lifeNorm;
    }

    if (motesAlive) {
      this.magicPosAttr.needsUpdate = true;
      this.magicMetaAttr.needsUpdate = true;
    }
  }

  public setPixelRatio(dpr: number): void {
    this.uniforms.uPixelRatio.value = Math.min(dpr, isMobileViewport() ? 1.5 : 2);
  }

  public dispose(): void {
    this.voxelMesh.geometry.dispose();
    this.voxelMaterial.dispose();
    this.subtitleMesh.geometry.dispose();
    this.subtitleMaterial.dispose();
    this.subtitleTexture.dispose();
    this.magicPoints.geometry.dispose();
    this.magicMaterial.dispose();
    this.burstPoints.geometry.dispose();
    this.burstMaterial.dispose();
  }
}
