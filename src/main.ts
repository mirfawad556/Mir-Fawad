import * as THREE from "three";
import "./style.css";
import { DotField3D } from "./DotField3D";
import { PixelTitle3D } from "./PixelTitle3D";
import { SiteBuilder3D } from "./SiteBuilder3D";
import { NeuralCore3D } from "./NeuralCore3D";
import { PortfolioScrollController } from "./PortfolioScroll";
import { WelcomeScrambleController } from "./WelcomeScramble";
import { FooterController } from "./FooterController";
import { getTargetPixelRatio, observeSectionVisibility } from "./viewportPerf";

type ScenePhase = "ASSEMBLING" | "HERO" | "DISSOLVING" | "PORTFOLIO";

const ASSEMBLE_DURATION = 0.95;
const DISSOLVE_DURATION = 2.85;

function main(): void {
  const canvas = document.getElementById("scene-canvas") as HTMLCanvasElement | null;
  const introHud = document.getElementById("intro-hud") as HTMLDivElement | null;
  const enterPill = document.getElementById("enter-pill") as HTMLButtonElement | null;
  const replayBtn = document.getElementById("replay-btn") as HTMLButtonElement | null;
  const brandHomeBtn = document.getElementById("brand-home-btn") as HTMLButtonElement | null;
  const exploreBtn = document.getElementById("explore-btn") as HTMLButtonElement | null;
  const neuralSlot = document.getElementById("neural-stage-slot") as HTMLDivElement | null;

  if (!canvas) {
    throw new Error("Missing #scene-canvas element");
  }

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(getTargetPixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setClearColor(0x050807, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x050807, 0.015);

  const camera = new THREE.PerspectiveCamera(
    44,
    window.innerWidth / window.innerHeight,
    0.1,
    60
  );

  const dotField = new DotField3D();
  const pixelTitle = new PixelTitle3D(renderer.capabilities.getMaxAnisotropy());
  const siteBuilder = new SiteBuilder3D();
  const neuralCore = new NeuralCore3D();
  const scrollCtrl = new PortfolioScrollController();
  const welcomeScramble = new WelcomeScrambleController();

  const computeBaseCameraZ = (): number => {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    const vFovRad = (camera.fov * Math.PI) / 180;
    const targetFill = aspect < 1.15 ? 0.8 : 0.7;
    const requiredHalfW = (pixelTitle.worldWidth * 0.5) / targetFill;
    const fitWidthZ = requiredHalfW / (aspect * Math.tan(vFovRad * 0.5));
    return Math.max(6.4, fitWidthZ);
  };

  let baseCamZ = computeBaseCameraZ();
  camera.position.set(0, 0, baseCamZ);

  scene.add(dotField.group);
  scene.add(pixelTitle.group);
  scene.add(siteBuilder.group);
  scene.add(neuralCore.group);

  const targetPointer = new THREE.Vector2(0, 0);
  const smoothPointer = new THREE.Vector2(0, 0);
  let hasActivePointer = false;

  const raycaster = new THREE.Raycaster();
  const titlePlane = new THREE.Plane();
  const titleNormal = new THREE.Vector3();
  const backdropPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 3.4);
  const cursorWorldHit = new THREE.Vector3();
  const cursorLocalHit = new THREE.Vector3();
  const backdropHit = new THREE.Vector3();
  const pointerBackdrop2D = new THREE.Vector2(99, 99);
  const neuralSlotWorld = new THREE.Vector3(2.0, 0, 0);
  const slotDir = new THREE.Vector3();

  let phase: ScenePhase = "ASSEMBLING";
  let phaseElapsed = 0;
  let totalElapsed = 0;
  let touchStartY: number | null = null;
  let portfolioRevealed = false;

  const computeNeuralSlotWorldPos = (targetOut: THREE.Vector3): { scale: number } => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const vFovRad = (camera.fov * Math.PI) / 180;
    const halfH = baseCamZ * Math.tan(vFovRad * 0.5);
    const halfW = halfH * (w / h);

    if (neuralSlot) {
      const rect = neuralSlot.getBoundingClientRect();
      // Anchor relative to viewport; when scrolling down, heroPresence & scroll shift handle depth
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const ndcX = (cx / w) * 2 - 1;
      const ndcY = -((cy / h) * 2 - 1);

      slotDir.set(ndcX, ndcY, 0.5).unproject(camera).sub(camera.position).normalize();
      const t = -camera.position.z / slotDir.z;
      targetOut.copy(camera.position).addScaledVector(slotDir, t);

      const scale = Math.min(1.05, Math.max(0.58, (rect.width / w) * (halfW / 2.2)));
      return { scale };
    }

    targetOut.set(halfW * 0.44, 0, 0);
    return { scale: 0.92 };
  };

  const setPhase = (next: ScenePhase): void => {
    phase = next;
    phaseElapsed = 0;

    if (next === "ASSEMBLING" || next === "HERO") {
      portfolioRevealed = false;
      scrollCtrl.lockForIntro();
      introHud?.classList.remove("is-hidden");
      if (next === "ASSEMBLING") {
        welcomeScramble.play();
      }
    } else if (next === "DISSOLVING") {
      portfolioRevealed = false;
      introHud?.classList.add("is-hidden");
      welcomeScramble.stop();
      canvas.style.cursor = "default";
    } else if (next === "PORTFOLIO") {
      introHud?.classList.add("is-hidden");
      welcomeScramble.stop();
      canvas.style.cursor = "default";
      if (!portfolioRevealed) {
        portfolioRevealed = true;
        scrollCtrl.activatePortfolio();
      }
    }
  };

  const triggerDissolve = (): void => {
    if (phase === "HERO" || phase === "ASSEMBLING") {
      setPhase("DISSOLVING");
    }
  };

  const replayIntro = (): void => {
    pixelTitle.resetHoverAndMagic();
    setPhase("ASSEMBLING");
  };

  const footerCtrl = new FooterController({
    onPrepareDetonate: () => {
      scrollCtrl.freezeForDetonate();
    },
    onReplayIntro: replayIntro,
  });

  welcomeScramble.play();

  const updatePointerFromClient = (clientX: number, clientY: number): void => {
    const nx = (clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    const ny = -((clientY / Math.max(1, window.innerHeight)) * 2 - 1);
    targetPointer.set(nx, ny);
    hasActivePointer = true;
  };

  const handlePointerMove = (e: PointerEvent): void => {
    updatePointerFromClient(e.clientX, e.clientY);
  };

  const handlePointerLeave = (): void => {
    hasActivePointer = false;
  };

  const handleWheel = (): void => {
    if (phase === "HERO" || phase === "ASSEMBLING") {
      triggerDissolve();
    }
  };

  const handleTouchStart = (e: TouchEvent): void => {
    if (e.touches.length > 0) {
      touchStartY = e.touches[0].clientY;
      updatePointerFromClient(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  const handleTouchMove = (e: TouchEvent): void => {
    if (e.touches.length > 0) {
      updatePointerFromClient(e.touches[0].clientX, e.touches[0].clientY);
      if (
        (phase === "HERO" || phase === "ASSEMBLING") &&
        touchStartY !== null &&
        Math.abs(e.touches[0].clientY - touchStartY) > 18
      ) {
        triggerDissolve();
      }
    }
  };

  const handleCanvasClick = (): void => {
    if (phase === "HERO" || phase === "ASSEMBLING") {
      triggerDissolve();
    }
  };

  const handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key.toLowerCase() === "r" && !footerCtrl.isDetonationActive()) {
      replayIntro();
    }
  };

  const handleResize = (): void => {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    baseCamZ = computeBaseCameraZ();

    const dpr = getTargetPixelRatio();
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h);
    dotField.setPixelRatio(dpr);
    pixelTitle.setPixelRatio(dpr);
  };

  window.addEventListener("pointermove", handlePointerMove, { passive: true });
  window.addEventListener("pointerleave", handlePointerLeave);
  window.addEventListener("wheel", handleWheel, { passive: true });
  window.addEventListener("touchstart", handleTouchStart, { passive: true });
  window.addEventListener("touchmove", handleTouchMove, { passive: true });
  window.addEventListener("keydown", handleKeyDown);
  window.addEventListener("resize", handleResize);
  canvas.addEventListener("click", handleCanvasClick);
  enterPill?.addEventListener("click", (e) => {
    e.stopPropagation();
    triggerDissolve();
  });
  replayBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    replayIntro();
  });
  brandHomeBtn?.addEventListener("click", () => {
    scrollCtrl.scrollToTop();
  });
  exploreBtn?.addEventListener("click", () => {
    scrollCtrl.scrollToSection("#projects-bento");
  });

  // Expose light state hooks for automated verification
  (window as unknown as Record<string, unknown>).__MIR_FAWAD_STAGE__ = {
    getPhase: () => phase,
    triggerDissolve,
    replayIntro,
  };

  const heroSectionEl = document.getElementById("hero-section");
  const clock = new THREE.Clock();
  let rafId = 0;
  let isCanvasActive = true;
  let isHeroInView = true;

  const animate = (): void => {
    if (!isCanvasActive) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    totalElapsed += dt;
    phaseElapsed += dt;

    // High-stiffness mouse tracking preserved for crisp cursor responsiveness
    smoothPointer.lerp(targetPointer, 1 - Math.exp(-dt * 18.0));

    let assembleProgress = 1;
    let dissolveProgress = 0;
    let shockProgress = -1;
    let neuralCoalesce = 0;

    if (phase === "ASSEMBLING") {
      assembleProgress = Math.min(1, phaseElapsed / ASSEMBLE_DURATION);
      if (assembleProgress >= 1) {
        setPhase("HERO");
      }
    } else if (phase === "HERO") {
      assembleProgress = 1;
      dissolveProgress = 0;
    } else if (phase === "DISSOLVING") {
      assembleProgress = 1;
      dissolveProgress = Math.min(1, phaseElapsed / DISSOLVE_DURATION);
      shockProgress = Math.max(-1, (dissolveProgress - 0.12) * 1.35);
      neuralCoalesce = THREE.MathUtils.smoothstep(dissolveProgress, 0.48, 0.96);

      // Begin revealing Section 01 Hero as cubes finish coalescing into the Neural Cube
      if (dissolveProgress >= 0.84 && !portfolioRevealed) {
        portfolioRevealed = true;
        scrollCtrl.activatePortfolio();
      }

      if (dissolveProgress >= 1) {
        setPhase("PORTFOLIO");
      }
    } else {
      assembleProgress = 1;
      dissolveProgress = 1;
      shockProgress = -1;
      neuralCoalesce = 1;
    }

    const { scrollNormalized, heroPresence, scrollAngle } = scrollCtrl.state;

    // Subtle 3D camera parallax & scroll depth drift
    const dollyZ =
      phase === "DISSOLVING"
        ? Math.sin(dissolveProgress * Math.PI) * 0.45
        : phase === "PORTFOLIO"
          ? -0.18 + scrollNormalized * 0.95
          : 0;

    camera.position.x = smoothPointer.x * (phase === "PORTFOLIO" ? 0.42 : 0.72);
    camera.position.y = smoothPointer.y * (phase === "PORTFOLIO" ? 0.25 : 0.42);
    camera.position.z = baseCamZ + dollyZ;
    camera.lookAt(0, -0.06, -0.8);
    camera.updateMatrixWorld();

    // Sync morph target & live Neural Cube position to right-column DOM slot
    const { scale: neuralScale } = computeNeuralSlotWorldPos(neuralSlotWorld);
    pixelTitle.setMorphTargetOffset(neuralSlotWorld);

    // Tilt hero 3D cubes & subtitle smoothly on hover, then level out on dissolve
    const tiltFactor =
      phase === "HERO" || phase === "ASSEMBLING"
        ? 1
        : phase === "DISSOLVING"
          ? 1 - THREE.MathUtils.smoothstep(dissolveProgress, 0.0, 0.45)
          : 0;

    pixelTitle.group.rotation.y = smoothPointer.x * 0.14 * tiltFactor;
    pixelTitle.group.rotation.x = -smoothPointer.y * 0.10 * tiltFactor;
    pixelTitle.group.updateMatrixWorld();

    dotField.group.rotation.y = smoothPointer.x * 0.03;
    dotField.group.rotation.x = -smoothPointer.y * 0.02;

    let cursorLocal: THREE.Vector3 | null = null;
    if (hasActivePointer) {
      raycaster.setFromCamera(targetPointer, camera);

      if (raycaster.ray.intersectPlane(backdropPlane, backdropHit)) {
        pointerBackdrop2D.set(backdropHit.x, backdropHit.y);
      }

      if (phase === "HERO" || phase === "ASSEMBLING") {
        titleNormal.set(0, 0, 1).applyQuaternion(pixelTitle.group.quaternion);
        titlePlane.setFromNormalAndCoplanarPoint(titleNormal, pixelTitle.group.position);
        if (raycaster.ray.intersectPlane(titlePlane, cursorWorldHit)) {
          cursorLocalHit.copy(cursorWorldHit);
          pixelTitle.group.worldToLocal(cursorLocalHit);
          cursorLocal = cursorLocalHit;
        }
      }
    } else {
      pointerBackdrop2D.set(99, 99);
    }

    if (phase === "HERO" || phase === "ASSEMBLING") {
      canvas.style.cursor = pixelTitle.isHoveringWordmark(cursorLocal) ? "pointer" : "crosshair";
    }

    // Shift Neural Cube smoothly back in Z when scrolling past Hero into Bento Grid
    neuralSlotWorld.z = -(1 - heroPresence) * 2.8;

    dotField.update(totalElapsed, pointerBackdrop2D, shockProgress, scrollNormalized);
    if (phase !== "PORTFOLIO") {
      pixelTitle.update(totalElapsed, dt, assembleProgress, dissolveProgress, cursorLocal);
      siteBuilder.update(dissolveProgress);
    }

    // Pause Hero 3D Neural Core shader & geometry updates whenever Section 01 is outside the viewport
    const shouldRenderNeural = phase !== "PORTFOLIO" || (isHeroInView && heroPresence > 0.01);
    neuralCore.group.visible = shouldRenderNeural;
    if (shouldRenderNeural) {
      neuralCore.update(
        totalElapsed,
        neuralCoalesce,
        heroPresence,
        scrollAngle,
        smoothPointer,
        neuralSlotWorld,
        neuralScale
      );
    }

    renderer.render(scene, camera);
  };

  const stopCanvasObserve = observeSectionVisibility(
    canvas,
    (visible) => {
      isCanvasActive = visible;
      if (visible && !rafId) {
        clock.getDelta();
        rafId = requestAnimationFrame(animate);
      } else if (!visible && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
    "0px"
  );

  const stopHeroObserve = observeSectionVisibility(
    heroSectionEl,
    (visible) => {
      isHeroInView = visible;
    },
    "120px 0px"
  );

  animate();

  window.addEventListener("beforeunload", () => {
    stopCanvasObserve();
    stopHeroObserve();
    cancelAnimationFrame(rafId);
    scrollCtrl.dispose();
    dotField.dispose();
    pixelTitle.dispose();
    siteBuilder.dispose();
    neuralCore.dispose();
    renderer.dispose();
  });
}

main();
