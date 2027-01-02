/**
 * Section 03 ("03 // VERIFIED CREDENTIALS") — Upright Hollow-Center 3D Orbital Ring Carousel.
 * Keeps all cards strictly upright (rotateZ = 0deg) along a dynamic horizontally-scaled
 * circular 3D orbit with calm ambient motion, horizontal cursor/drag Y-spin, gentle vertical
 * cursor Z-depth pitch (rotateX clamped -16deg..+16deg), blurred/dimmed rear cards, prominent
 * mint-emerald index badges, live HUD counter, frosted Pop-Up Modal, and next-card cycling.
 */

import { escapeHtml, sanitizeExternalUrl } from "./security";
import { createRafThrottle, observeSectionVisibility, prefersReducedMotion } from "./viewportPerf";

export interface CredentialSpec {
  id: string;
  shortIssuer: string;
  issuer: string;
  issuerDetail: string;
  status: string;
  title: string;
  meta: string;
  serialCode: string;
  imageSrc: string;
  authUrl: string;
  tags: string[];
  badgeCode: string;
}

export const CREDENTIAL_SPECS: CredentialSpec[] = [
  {
    id: "01",
    shortIssuer: "HARVARD CS50P",
    issuer: "HARVARD // CS50P",
    issuerDetail: "Harvard University // CS50x Python Track",
    status: "• VERIFIED",
    title: "CS50's Introduction to Programming with Python",
    meta: "ID: 6f1aa33d-26a1-4398-8ae0-a2e89d6a3718",
    serialCode: "6f1aa33d-26a1-4398-8ae0-a2e89d6a3718",
    imageSrc: "/certs/harvard-cs50p.png",
    authUrl: "https://cs50.harvard.edu/certificates/6f1aa33d-26a1-4398-8ae0-a2e89d6a3718",
    tags: ["Python", "Harvard CS50", "Algorithms"],
    badgeCode: "CS50P",
  },
  {
    id: "02",
    shortIssuer: "IBM SKILLSBUILD",
    issuer: "IBM SKILLSBUILD",
    issuerDetail: "IBM SkillsBuild // Credly Digital Credential",
    status: "• CREDLY VERIFIED",
    title: "Getting Started with Generative AI",
    meta: "NOV 2026 // ID: Fb99F9U6",
    serialCode: "Fb99F9U6",
    imageSrc: "/certs/ibm-genai.jpg",
    authUrl: "https://www.credly.com/go/Fb99F9U6",
    tags: ["Generative AI", "LLMs", "IBM Granite"],
    badgeCode: "GENAI",
  },
  {
    id: "03",
    shortIssuer: "COGNITIVECLASS",
    issuer: "COGNITIVECLASS.AI",
    issuerDetail: "IBM Cognitive Class // Applied ML Program",
    status: "• IBM VERIFIED",
    title: "Machine Learning with Python",
    meta: "SEP 2026 // ID: 7a9c7a2d8e024fb39b640010bf0d72c2",
    serialCode: "7a9c7a2d8e024fb39b640010bf0d72c2",
    imageSrc: "/certs/cognitiveclass-ml.jpg",
    authUrl: "https://courses.cognitiveclass.ai/certificates/7a9c7a2d8e024fb39b640010bf0d72c2",
    tags: ["Machine Learning", "Python", "Data Science"],
    badgeCode: "ML-PY",
  },
  {
    id: "04",
    shortIssuer: "CODE WITH MOSH",
    issuer: "CODE WITH MOSH",
    issuerDetail: "Code with Mosh // Private Serial Registry",
    status: "• COMPLETED",
    title: "Complete Python Mastery",
    meta: "DEC 2026 // SERIAL: cert_d4flv2sj",
    serialCode: "cert_d4flv2sj",
    imageSrc: "/certs/codewithmosh-python.jpg",
    authUrl: "#inspect-mosh",
    tags: ["Python", "OOP", "Backend"],
    badgeCode: "MOSH",
  },
];

type OrbitMode = "orbit" | "dragging" | "paused" | "advancing";

const BASE_ORBIT_VEL = -2.4; // Slow, calm ambient drift (~150s per revolution)
const MAX_STEER_VEL = 38;
const STEER_DEADZONE = 0.16;
const MAX_PITCH_X_DEG = 16;
const HOVER_SLOW_FACTOR = 0.28;
const ADVANCE_DURATION_MS = 680;

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function easeOutCubic(t: number): number {
  const inv = 1 - clamp(t, 0, 1);
  return 1 - inv * inv * inv;
}

function buildHolographicPreviewMarkup(spec: CredentialSpec, large = false): string {
  const shortSerial =
    spec.serialCode.length > 18 ? `${spec.serialCode.slice(0, 14)}…` : spec.serialCode;

  return `
    <div class="cert-holo-fallback ${large ? "is-large" : ""}" aria-hidden="true">
      <div class="cert-holo-grid"></div>
      <span class="cert-holo-corner tl"></span>
      <span class="cert-holo-corner tr"></span>
      <span class="cert-holo-corner bl"></span>
      <span class="cert-holo-corner br"></span>
      <div class="cert-holo-top">
        <span class="cert-holo-issuer">${escapeHtml(spec.issuer)}</span>
        <span class="cert-holo-seq">CERT // ${escapeHtml(spec.id)}</span>
      </div>
      <div class="cert-holo-center">
        <svg class="cert-holo-seal" viewBox="0 0 88 88" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="44" cy="44" r="37" stroke="#10b981" stroke-opacity="0.32" stroke-width="1" stroke-dasharray="4 3" />
          <circle cx="44" cy="44" r="29" stroke="#a7f3d0" stroke-opacity="0.6" stroke-width="1.2" />
          <polygon points="44,19 63,30 63,58 44,69 25,58 25,30" fill="rgba(16, 185, 129, 0.1)" stroke="#a7f3d0" stroke-width="1.25" />
          <path d="M36 44.5L41.5 50L53 38" stroke="#a7f3d0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <div class="cert-holo-meta-col">
          <span class="cert-holo-holder">RECIPIENT // MIR FAWAD</span>
          <span class="cert-holo-code">${escapeHtml(spec.badgeCode)}</span>
          <span class="cert-holo-serial">${escapeHtml(large ? spec.serialCode : shortSerial)}</span>
        </div>
      </div>
      <div class="cert-holo-bottom">
        <span class="cert-holo-barcode" aria-hidden="true"></span>
        <span class="cert-holo-verified-tag">${escapeHtml(spec.status)}</span>
      </div>
    </div>
  `;
}

function attachPreviewSlotImage(slot: HTMLElement, spec: CredentialSpec): void {
  const img = document.createElement("img");
  img.className = "cert-preview-img";
  img.src = spec.imageSrc;
  img.alt = `${spec.title} — ${spec.issuer}`;
  img.loading = "lazy";
  img.decoding = "async";

  const markLoaded = (): void => {
    slot.classList.add("has-image");
    slot.classList.remove("is-fallback");
  };

  const markFallback = (): void => {
    slot.classList.remove("has-image");
    slot.classList.add("is-fallback");
    img.style.display = "none";
  };

  img.addEventListener("load", () => {
    if (img.naturalWidth > 0) {
      markLoaded();
    } else {
      markFallback();
    }
  });
  img.addEventListener("error", markFallback);

  slot.prepend(img);

  if (img.complete) {
    if (img.naturalWidth > 0) {
      markLoaded();
    } else {
      markFallback();
    }
  }
}

export class CredentialsVaultController {
  private readonly sectionEl: HTMLElement | null;
  private readonly viewportEl: HTMLElement | null;
  private readonly scrollLayerEl: HTMLElement | null;
  private readonly stageEl: HTMLElement | null;
  private readonly hudTextEl: HTMLElement | null;
  private readonly modalRoot: HTMLElement | null;

  private cards: HTMLElement[] = [];
  private orbitRadius = 270;
  private orbitAngleDeg = 0;
  private scrollSpinDeg = 0;
  private pitchTargetXDeg = 0;
  private pitchXDeg = 0;

  private mode: OrbitMode = "orbit";
  private steerTargetVel = 0;
  private steerVelDeg = 0;
  private inertiaVelDeg = 0;
  private hoveredIndex: number | null = null;
  private currentFrontIndex = -1;

  private isPointerDown = false;
  private activePointerId: number | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragLastX = 0;
  private dragLastY = 0;
  private dragLastTime = 0;
  private touchAxis: "pending" | "x" | "y" = "pending";
  private totalDragPx = 0;
  private suppressClickUntil = 0;

  private advanceStartDeg = 0;
  private advanceTargetDeg = 0;
  private advanceStartTime = 0;

  private activeSpec: CredentialSpec | null = null;
  private activeIndex = 0;
  private lastTriggerEl: HTMLElement | null = null;
  private backdropEl: HTMLElement | null = null;
  private modalEl: HTMLElement | null = null;
  private copyTimer: number | null = null;
  private rafId = 0;
  private lastFrameTime = 0;
  private isVisibleInViewport = false;
  private stopVisibilityObserve: (() => void) | null = null;
  private isDisposed = false;

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === "Escape" && this.activeSpec) {
      e.preventDefault();
      this.closeModal(true);
    }
  };

  private readonly handleWindowPointerMove = (e: PointerEvent): void => {
    if (!this.isPointerDown || e.pointerId !== this.activePointerId) return;
    if (this.mode === "paused") return;

    if (e.pointerType === "touch" && this.touchAxis === "pending") {
      const moveX = Math.abs(e.clientX - this.dragStartX);
      const moveY = Math.abs(e.clientY - this.dragStartY);
      if (moveX < 6 && moveY < 6) return;
      if (moveY > moveX * 1.1) {
        // Yield cleanly to vertical page scrolling on mobile
        this.touchAxis = "y";
        this.isPointerDown = false;
        this.activePointerId = null;
        return;
      }
      this.touchAxis = "x";
    }

    const dx = e.clientX - this.dragLastX;
    const dy = e.clientY - this.dragLastY;
    this.totalDragPx += Math.abs(dx);
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;

    if (this.totalDragPx > 6 && this.mode !== "dragging") {
      this.mode = "dragging";
      this.viewportEl?.classList.add("is-dragging");
    }

    if (this.mode === "dragging") {
      const degDelta = dx * 0.36;
      this.orbitAngleDeg += degDelta;

      if (e.pointerType !== "touch") {
        this.pitchTargetXDeg = clamp(
          this.pitchTargetXDeg - dy * 0.14,
          -MAX_PITCH_X_DEG,
          MAX_PITCH_X_DEG
        );
      }

      const now = performance.now();
      const dt = Math.max(0.008, (now - this.dragLastTime) / 1000);
      this.dragLastTime = now;
      const instantVel = clamp(degDelta / dt, -220, 220);
      this.inertiaVelDeg = this.inertiaVelDeg * 0.45 + instantVel * 0.55;
    }
  };

  private readonly handleWindowPointerUp = (e: PointerEvent): void => {
    if (!this.isPointerDown || e.pointerId !== this.activePointerId) return;
    this.isPointerDown = false;
    this.activePointerId = null;
    this.viewportEl?.classList.remove("is-dragging");

    if (this.mode === "dragging") {
      this.suppressClickUntil = performance.now() + 90;
      this.mode = "orbit";
    }
  };

  private readonly resizeThrottle = createRafThrottle(() => {
    this.computeOrbitGeometry();
    this.applyOrbitTransforms();
  });

  private readonly handleResize = (): void => {
    this.resizeThrottle.run();
  };

  constructor() {
    this.sectionEl = document.getElementById("credentials-vault");
    this.viewportEl = document.getElementById("cert-orbit-viewport");
    this.scrollLayerEl = document.getElementById("cert-orbit-scroll-layer");
    this.stageEl = document.getElementById("cert-orbit-stage");
    this.hudTextEl = document.getElementById("cert-orbit-hud-text");
    this.modalRoot = document.getElementById("cert-modal-root");

    this.renderOrbitCards();
    this.computeOrbitGeometry();
    this.applyOrbitTransforms();
    this.bindViewportInteractions();
    this.buildModalShell();

    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("pointermove", this.handleWindowPointerMove, { passive: true });
    window.addEventListener("pointerup", this.handleWindowPointerUp);
    window.addEventListener("pointercancel", this.handleWindowPointerUp);
    window.addEventListener("resize", this.handleResize, { passive: true });

    this.stopVisibilityObserve = observeSectionVisibility(
      this.sectionEl ?? this.viewportEl,
      (visible) => {
        this.isVisibleInViewport = visible;
        this.sectionEl?.classList.toggle("is-sec-paused", !visible);
        if (visible && !this.rafId && !this.isDisposed) {
          this.lastFrameTime = performance.now();
          this.rafId = window.requestAnimationFrame(this.tick);
        } else if (!visible && this.rafId) {
          cancelAnimationFrame(this.rafId);
          this.rafId = 0;
        }
      },
      "120px 0px"
    );
  }

  private renderOrbitCards(): void {
    if (!this.stageEl) return;
    this.stageEl.innerHTML = "";
    this.cards = [];

    CREDENTIAL_SPECS.forEach((spec, index) => {
      const card = document.createElement("article");
      card.className = "cert-orbit-card";
      card.dataset.certId = spec.id;
      card.dataset.index = String(index);
      card.tabIndex = 0;
      card.setAttribute("role", "button");
      card.setAttribute("aria-label", `Inspect ${spec.id} ${spec.title} credential`);

      card.innerHTML = `
        <div class="cert-card-rim" aria-hidden="true"></div>

        <div class="cert-orbit-card-head">
          <span class="cert-orbit-index-badge">
            <span class="cert-orbit-index-num">${escapeHtml(spec.id)}</span>
            <span class="cert-orbit-index-sep">//</span>
            <span class="cert-orbit-index-name">${escapeHtml(spec.shortIssuer)}</span>
          </span>
        </div>

        <div class="cert-preview-slot cert-orbit-preview is-fallback">
          ${buildHolographicPreviewMarkup(spec, false)}
        </div>

        <div class="cert-orbit-card-foot">
          <h3 class="cert-orbit-title">${escapeHtml(spec.title)}</h3>
          <span class="cert-orbit-cta">INSPECT &amp; AUTHENTICATE &nearr;</span>
        </div>
      `;

      const previewSlot = card.querySelector<HTMLElement>(".cert-preview-slot");
      if (previewSlot) {
        attachPreviewSlotImage(previewSlot, spec);
      }

      card.addEventListener("pointerenter", () => {
        this.hoveredIndex = index;
        card.classList.add("is-hovered");
      });

      card.addEventListener("pointerleave", () => {
        if (this.hoveredIndex === index) {
          this.hoveredIndex = null;
        }
        card.classList.remove("is-hovered");
      });

      card.addEventListener("click", (e: MouseEvent) => {
        e.stopPropagation();
        if (performance.now() < this.suppressClickUntil || this.totalDragPx > 8) {
          this.totalDragPx = 0;
          return;
        }
        this.openModal(spec, index, card);
      });

      card.addEventListener("keydown", (e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this.openModal(spec, index, card);
        }
      });

      this.stageEl!.appendChild(card);
      this.cards.push(card);
    });
  }

  private computeOrbitGeometry(): void {
    const viewport = this.viewportEl;
    if (!viewport) return;

    const width = viewport.clientWidth || window.innerWidth;
    const total = Math.max(1, CREDENTIAL_SPECS.length);

    let cardWidth = 210;
    let radius = Math.max(270, (total * 245) / (2 * Math.PI));

    if (width < 640) {
      cardWidth = 165;
      radius = Math.max(
        168,
        Math.min(Math.round(width * 0.45), (total * 190) / (2 * Math.PI))
      );
    } else if (width < 1024) {
      cardWidth = 192;
      radius = Math.max(230, (total * 225) / (2 * Math.PI));
    }

    this.orbitRadius = radius;
    viewport.style.setProperty("--orbit-card-w", `${cardWidth}px`);
  }

  private bindViewportInteractions(): void {
    const viewport = this.viewportEl;
    if (!viewport) return;

    viewport.addEventListener("pointerdown", (e: PointerEvent) => {
      if (this.mode === "paused") return;
      if (e.button !== 0 && e.pointerType === "mouse") return;
      this.isPointerDown = true;
      this.activePointerId = e.pointerId;
      this.dragStartX = e.clientX;
      this.dragStartY = e.clientY;
      this.dragLastX = e.clientX;
      this.dragLastY = e.clientY;
      this.dragLastTime = performance.now();
      this.touchAxis = e.pointerType === "touch" ? "pending" : "x";
      this.totalDragPx = 0;
    });

    viewport.addEventListener(
      "pointermove",
      (e: PointerEvent) => {
        if (e.pointerType === "touch" || this.mode === "paused" || this.mode === "dragging") {
          return;
        }
        const rect = viewport.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;

        const normX = clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
        const normY = clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);

        const absX = Math.abs(normX);
        if (absX <= STEER_DEADZONE) {
          this.steerTargetVel = 0;
        } else {
          const factor = (absX - STEER_DEADZONE) / (1 - STEER_DEADZONE);
          this.steerTargetVel = Math.sign(normX) * Math.pow(factor, 1.35) * MAX_STEER_VEL;
        }

        // Gentle vertical cursor Z-depth pitch strictly clamped to [-16deg, +16deg]
        this.pitchTargetXDeg = clamp(-normY * MAX_PITCH_X_DEG, -MAX_PITCH_X_DEG, MAX_PITCH_X_DEG);
      },
      { passive: true }
    );

    viewport.addEventListener("pointerleave", () => {
      this.steerTargetVel = 0;
      this.pitchTargetXDeg = 0;
    });
  }

  public setScrollTransform(z: number, scale: number, opacity: number, spinDeg: number): void {
    this.scrollSpinDeg = spinDeg;
    if (this.scrollLayerEl) {
      this.scrollLayerEl.style.transform = `translate3d(0, 0, ${z.toFixed(2)}px) scale(${scale.toFixed(4)})`;
      this.scrollLayerEl.style.opacity = opacity >= 0.995 ? "1" : Math.max(0, opacity).toFixed(3);
    }
    this.applyOrbitTransforms();
  }

  private applyOrbitTransforms(): void {
    if (!this.stageEl) return;

    const ringYaw = this.orbitAngleDeg + this.scrollSpinDeg;
    // Strictly upright cards: zero rotateZ, only horizontal Y orbit + gentle X depth pitch
    this.stageEl.style.transform = `translate3d(0, 0, 0) rotateX(${this.pitchXDeg.toFixed(
      3
    )}deg) rotateY(${ringYaw.toFixed(3)}deg)`;

    const total = this.cards.length;
    if (total === 0) return;
    const stepDeg = 360 / total;

    let bestIndex = 0;
    let bestFacing = -2;

    this.cards.forEach((card, index) => {
      const baseAngle = index * stepDeg;
      const cardAngleRad = ((ringYaw + baseAngle) * Math.PI) / 180;
      const facing = Math.cos(cardAngleRad); // +1 directly facing camera, -1 rear facing away

      if (facing > bestFacing) {
        bestFacing = facing;
        bestIndex = index;
      }

      if (facing < 0 && this.hoveredIndex === index) {
        this.hoveredIndex = null;
        card.classList.remove("is-hovered");
      }

      const hoverScale = facing > 0 && card.classList.contains("is-hovered") ? 1.05 : 1;
      const depthScale = facing >= 0.08 ? 1 : 1 - clamp((0.08 - facing) / 0.34, 0, 1) * 0.06;
      const finalScale = hoverScale * depthScale;
      const nextTransform = `translate(-50%, -50%) rotateY(${baseAngle}deg) translateZ(${this.orbitRadius.toFixed(
        2
      )}px) rotateZ(0deg) scale(${finalScale.toFixed(3)})`;
      if (card.style.transform !== nextTransform) {
        card.style.transform = nextTransform;
      }

      const nextOpacity =
        facing >= 0.08
          ? "1"
          : (1 - clamp((0.08 - facing) / 0.34, 0, 1) * 0.76).toFixed(3);
      if (card.style.opacity !== nextOpacity) {
        card.style.opacity = nextOpacity;
      }

      const nextPointerEvents = facing < 0 ? "none" : "auto";
      if (card.style.pointerEvents !== nextPointerEvents) {
        card.style.pointerEvents = nextPointerEvents;
      }

      const nextZ = String(Math.round((facing + 1) * 50) + 10);
      if (card.style.zIndex !== nextZ) {
        card.style.zIndex = nextZ;
      }
    });

    if (bestIndex !== this.currentFrontIndex) {
      this.currentFrontIndex = bestIndex;
      this.cards.forEach((c, idx) => c.classList.toggle("is-front-center", idx === bestIndex));
      if (this.hudTextEl) {
        const active = CREDENTIAL_SPECS[bestIndex];
        const totalStr = String(total).padStart(2, "0");
        this.hudTextEl.textContent = `ACTIVE CREDENTIAL // ${active.id} — ${totalStr}`;
      }
    }
  }

  private readonly tick = (now: number): void => {
    if (this.isDisposed || !this.isVisibleInViewport) {
      this.rafId = 0;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    if (!document.body.classList.contains("intro-locked")) {
      const pitchLerp = 1 - Math.exp(-dt * 5.4);
      this.pitchXDeg += (this.pitchTargetXDeg - this.pitchXDeg) * pitchLerp;

      if (this.mode === "orbit") {
        const steerLerp = 1 - Math.exp(-dt * 5.2);
        this.steerVelDeg += (this.steerTargetVel - this.steerVelDeg) * steerLerp;

        this.inertiaVelDeg *= Math.exp(-dt * 3.2);
        if (Math.abs(this.inertiaVelDeg) < 0.06) {
          this.inertiaVelDeg = 0;
        }

        const slowFactor = this.hoveredIndex !== null ? HOVER_SLOW_FACTOR : 1;
        const baseVel = prefersReducedMotion() ? 0 : BASE_ORBIT_VEL;
        const totalVel = (baseVel + this.steerVelDeg + this.inertiaVelDeg) * slowFactor;
        this.orbitAngleDeg += totalVel * dt;
      } else if (this.mode === "advancing") {
        const elapsed = now - this.advanceStartTime;
        const t = Math.min(1, elapsed / ADVANCE_DURATION_MS);
        const eased = easeOutCubic(t);
        this.orbitAngleDeg =
          this.advanceStartDeg + (this.advanceTargetDeg - this.advanceStartDeg) * eased;

        if (t >= 1) {
          this.orbitAngleDeg = this.advanceTargetDeg;
          this.inertiaVelDeg = 0;
          this.mode = "orbit";
        }
      }

      this.applyOrbitTransforms();
    }

    this.rafId = window.requestAnimationFrame(this.tick);
  };

  private buildModalShell(): void {
    if (!this.modalRoot) return;

    const backdrop = document.createElement("div");
    backdrop.id = "cert-inspector-modal";
    backdrop.className = "cert-modal-backdrop";
    backdrop.setAttribute("data-lenis-prevent", "");
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-hidden", "true");
    backdrop.setAttribute("aria-labelledby", "cert-modal-title");

    backdrop.innerHTML = `
      <div class="cert-modal" data-lenis-prevent>
        <span class="cert-modal-corner tl" aria-hidden="true"></span>
        <span class="cert-modal-corner tr" aria-hidden="true"></span>
        <span class="cert-modal-corner bl" aria-hidden="true"></span>
        <span class="cert-modal-corner br" aria-hidden="true"></span>

        <div class="cert-modal-header">
          <div class="cert-modal-header-left">
            <span class="cert-modal-eyebrow" id="cert-modal-issuer">CREDENTIAL INSPECTOR</span>
            <span class="cert-status-pill" id="cert-modal-status">• VERIFIED</span>
          </div>
          <button type="button" class="cert-modal-close" aria-label="Close certificate inspector">
            [ &times; ]
          </button>
        </div>

        <div class="cert-modal-preview is-fallback" id="cert-modal-preview"></div>

        <div class="cert-modal-content">
          <h3 class="cert-modal-title" id="cert-modal-title"></h3>
          <p class="cert-modal-issuer-detail" id="cert-modal-issuer-detail"></p>

          <div class="cert-modal-serial-box">
            <span class="cert-modal-serial-label">CREDENTIAL SERIAL // REGISTRY ID</span>
            <code class="cert-modal-serial-value" id="cert-modal-serial"></code>
          </div>

          <div class="cert-tags cert-modal-tags" id="cert-modal-tags"></div>

          <div class="cert-modal-footer" id="cert-modal-footer"></div>
        </div>
      </div>
    `;

    backdrop.addEventListener("click", (e: MouseEvent) => {
      if (e.target === backdrop) {
        this.closeModal(true);
      }
    });

    const closeBtn = backdrop.querySelector<HTMLButtonElement>(".cert-modal-close");
    closeBtn?.addEventListener("click", () => {
      this.closeModal(true);
    });

    this.modalRoot.innerHTML = "";
    this.modalRoot.appendChild(backdrop);

    this.backdropEl = backdrop;
    this.modalEl = backdrop.querySelector<HTMLElement>(".cert-modal");
  }

  public openModal(spec: CredentialSpec, index: number, triggerEl?: HTMLElement | null): void {
    if (this.isDisposed || !this.backdropEl || !this.modalEl) return;

    if (this.copyTimer !== null) {
      window.clearTimeout(this.copyTimer);
      this.copyTimer = null;
    }

    this.mode = "paused";
    this.inertiaVelDeg = 0;
    this.steerTargetVel = 0;
    this.steerVelDeg = 0;

    this.activeSpec = spec;
    this.activeIndex = index;
    this.lastTriggerEl = triggerEl ?? null;

    const issuerEl = this.modalEl.querySelector<HTMLElement>("#cert-modal-issuer");
    const statusEl = this.modalEl.querySelector<HTMLElement>("#cert-modal-status");
    const previewEl = this.modalEl.querySelector<HTMLElement>("#cert-modal-preview");
    const titleEl = this.modalEl.querySelector<HTMLElement>("#cert-modal-title");
    const detailEl = this.modalEl.querySelector<HTMLElement>("#cert-modal-issuer-detail");
    const serialEl = this.modalEl.querySelector<HTMLElement>("#cert-modal-serial");
    const tagsEl = this.modalEl.querySelector<HTMLElement>("#cert-modal-tags");
    const footerEl = this.modalEl.querySelector<HTMLElement>("#cert-modal-footer");

    if (issuerEl) issuerEl.textContent = `CREDENTIAL // ${spec.id} · ${spec.issuer}`;
    if (statusEl) statusEl.textContent = spec.status;
    if (titleEl) titleEl.textContent = spec.title;
    if (detailEl) detailEl.textContent = `${spec.issuerDetail} · ${spec.meta}`;
    if (serialEl) serialEl.textContent = spec.serialCode;

    if (previewEl) {
      previewEl.className = "cert-modal-preview is-fallback";
      previewEl.innerHTML = buildHolographicPreviewMarkup(spec, true);
      attachPreviewSlotImage(previewEl, spec);
    }

    if (tagsEl) {
      tagsEl.innerHTML = spec.tags
        .map((tag) => `<span class="cert-tag">${escapeHtml(tag)}</span>`)
        .join("");
    }

    if (footerEl) {
      footerEl.innerHTML = "";

      if (spec.authUrl === "#inspect-mosh") {
        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "cert-modal-verify-btn cert-modal-copy-btn";
        copyBtn.textContent = `COPY PRIVATE SERIAL (${spec.serialCode})`;
        copyBtn.addEventListener("click", () => {
          void this.copySerial(spec.serialCode, copyBtn);
        });
        footerEl.appendChild(copyBtn);

        const note = document.createElement("span");
        note.className = "cert-modal-private-note";
        note.textContent = "Private serial verification · Issued by Code with Mosh";
        footerEl.appendChild(note);
      } else {
        const safeAuthUrl = sanitizeExternalUrl(spec.authUrl);
        if (safeAuthUrl) {
          const verifyLink = document.createElement("a");
          verifyLink.className = "cert-modal-verify-btn";
          verifyLink.href = safeAuthUrl;
          verifyLink.target = "_blank";
          verifyLink.rel = "noopener noreferrer";
          verifyLink.textContent = "AUTHENTICATE CREDENTIAL ↗";
          footerEl.appendChild(verifyLink);
        }
      }

      const dismissBtn = document.createElement("button");
      dismissBtn.type = "button";
      dismissBtn.className = "cert-modal-dismiss-btn";
      dismissBtn.textContent = "CLOSE";
      dismissBtn.addEventListener("click", () => this.closeModal(true));
      footerEl.appendChild(dismissBtn);
    }

    this.backdropEl.setAttribute("aria-hidden", "false");
    document.body.classList.add("cert-modal-open");
    requestAnimationFrame(() => {
      this.backdropEl?.classList.add("is-open");
      const closeBtn = this.modalEl?.querySelector<HTMLButtonElement>(".cert-modal-close");
      closeBtn?.focus({ preventScroll: true });
    });
  }

  private async copySerial(serial: string, btn: HTMLButtonElement): Promise<void> {
    const originalLabel = btn.textContent ?? "";
    try {
      await navigator.clipboard.writeText(serial);
      btn.textContent = `SERIAL COPIED ✓ (${serial})`;
    } catch {
      btn.textContent = `SERIAL // ${serial}`;
    }

    if (this.copyTimer !== null) {
      window.clearTimeout(this.copyTimer);
    }
    this.copyTimer = window.setTimeout(() => {
      if (!this.isDisposed) {
        btn.textContent = originalLabel;
      }
      this.copyTimer = null;
    }, 2200);
  }

  public closeModal(advanceToNext = false): void {
    const wasOpen = this.activeSpec !== null;
    const closedIndex = this.activeIndex;

    if (this.backdropEl) {
      this.activeSpec = null;
      this.backdropEl.classList.remove("is-open");
      this.backdropEl.setAttribute("aria-hidden", "true");
    }
    document.body.classList.remove("cert-modal-open");

    if (this.copyTimer !== null) {
      window.clearTimeout(this.copyTimer);
      this.copyTimer = null;
    }

    if (this.lastTriggerEl && document.contains(this.lastTriggerEl)) {
      this.lastTriggerEl.focus({ preventScroll: true });
    }
    this.lastTriggerEl = null;

    if (advanceToNext && wasOpen && !this.isDisposed && this.cards.length > 0) {
      const total = this.cards.length;
      const stepDeg = 360 / total;
      const nextIndex = (closedIndex + 1) % total;
      const canonicalTarget = -nextIndex * stepDeg - this.scrollSpinDeg;

      let delta = ((canonicalTarget - this.orbitAngleDeg) % 360 + 360) % 360 - 360;
      if (Math.abs(delta) < stepDeg * 0.35) {
        delta -= 360;
      }

      this.advanceStartDeg = this.orbitAngleDeg;
      this.advanceTargetDeg = this.orbitAngleDeg + delta;
      this.advanceStartTime = performance.now();
      this.mode = "advancing";
    } else if (this.mode === "paused") {
      this.mode = "orbit";
    }
  }

  public dispose(): void {
    this.isDisposed = true;
    this.stopVisibilityObserve?.();
    this.stopVisibilityObserve = null;
    this.closeModal(false);
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("pointermove", this.handleWindowPointerMove);
    window.removeEventListener("pointerup", this.handleWindowPointerUp);
    window.removeEventListener("pointercancel", this.handleWindowPointerUp);
    this.resizeThrottle.cancel();
    window.removeEventListener("resize", this.handleResize);
  }
}
