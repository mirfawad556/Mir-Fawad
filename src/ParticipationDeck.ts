/**
 * Section 04 ("04 // EVENTS & HACKATHONS") — Terracotta & Warm Stone Two-Page Spiral Portfolio Book.
 * Features:
 * - Default CLOSED tactile warm-sand linen hardcover with embossed editorial typography,
 *   left-spine brushed-bronze twin-wire spiral loops, and protruding terracotta P.01–P.06 tabs.
 * - Scroll-triggered (and click-to-open) 3D hardcover opening (perspective: 2200px, rotateY 0 -> -180deg).
 * - Real-time pointer grab/drag 3D page turns (0deg <-> -180deg) with 35% commit threshold,
 *   dynamic specular curl sheen, spine-crease shading, underlying page cast shadow,
 *   double-sided ivory ruled paper back faces, and sequential multi-page cascade turns.
 */

import { escapeHtml } from "./security";
import { createRafThrottle, isMobileViewport, observeSectionVisibility } from "./viewportPerf";

export interface ParticipationCertificate {
  id: string;
  indexLabel: string;
  title: string;
  event: string;
  date: string;
  imageSrc: string;
  certNo?: string;
}

/**
 * Modular array driving the Index list, `INDEX // XX CERTIFICATES` heading,
 * `PAGE XX / XX` counter, closed-cover badge count, and stepped `P.XX` right-edge tabs.
 */
export const PARTICIPATION_CERTIFICATES: ParticipationCertificate[] = [
  {
    id: "01",
    indexLabel: "01 // CODE WARS — PECFEST LOCUS",
    title: "Code Wars — Certificate of Participation",
    event: "PECFEST LOCUS 2026 • PEC Chandigarh",
    date: "30 Oct – 1 Nov 2026",
    imageSrc: "/events/code-wars-pecfest.jpeg",
  },
  {
    id: "02",
    indexLabel: "02 // LINE FOLLOWER — PECFEST LOCUS",
    title: "Line Follower — Certificate of Participation",
    event: "PECFEST LOCUS 2026 • PEC Chandigarh",
    date: "30 Oct – 1 Nov 2026",
    imageSrc: "/events/line-follower-pecfest.jpeg",
  },
  {
    id: "03",
    indexLabel: "03 // CODE FLUX 2026 — LPU",
    title: "CODE FLUX 2026 — 36-Hour Hackathon",
    event: "CodingBlocks LPU",
    date: "11 – 13 Sep 2026",
    imageSrc: "/events/code-flux-lpu.jpeg",
  },
  {
    id: "04",
    indexLabel: "04 // CODE HEIST — THRYVE LPU",
    title: "CODE HEIST — Certificate of Participation",
    event: "Student Organization THRYVE, LPU (Cert No. 226463)",
    date: "18 – 19 Sep 2026",
    imageSrc: "/events/code-heist-thryve.jpeg",
    certNo: "CERT NO. 226463",
  },
  {
    id: "05",
    indexLabel: "05 // THE HEIST — PECFEST LOCUS",
    title: "The Heist — Certificate of Participation",
    event: "PECFEST LOCUS 2026 • PEC Chandigarh",
    date: "30 Oct – 1 Nov 2026",
    imageSrc: "/events/the-heist-pecfest.jpeg",
  },
  {
    id: "06",
    indexLabel: "06 // PROMPT-A-THON 2026 — ATLANTA",
    title: "PROMPT-A-THON 2026 — Certificate of Participation",
    event: "GRIFFIN × ATLANTA, LPU (Verify ID: C4A14486-A886-49F4-B4C3-4AECCDEA6IF4)",
    date: "25 – 26 Sep 2026",
    imageSrc: "/events/prompt-a-thon-lpu.jpeg",
    certNo: "VERIFY: C4A14486-A886-49F4-B4C3-4AECCDEA6IF4",
  },
];

const SPINE_RING_COUNT = 10;
const DRAG_ACTIVATION_PX = 8;
const COMMIT_PROGRESS_THRESHOLD = 0.35;
const FLING_VELOCITY_PX_MS = 0.45;
const FULL_TURN_DURATION_MS = 650;
const CASCADE_STEP_DURATION_MS = 235;
const COVER_CLICK_DURATION_MS = 680;

type TurnDirection = "next" | "prev";
type ImageLoadState = "loading" | "ready" | "error";

interface ActiveDragTurn {
  direction: TurnDirection;
  targetIndex: number;
  currentAngle: number;
  lastX: number;
  lastTime: number;
  velocityPxMs: number;
}

function padTwo(n: number): string {
  return String(n).padStart(2, "0");
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function solveCubicBezier(x1: number, y1: number, x2: number, y2: number, t: number): number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  let u = t;
  for (let i = 0; i < 5; i++) {
    const x = ((ax * u + bx) * u + cx) * u - t;
    const dx = (3 * ax * u + 2 * bx) * u + cx;
    if (Math.abs(x) < 1e-4) break;
    if (Math.abs(dx) > 1e-5) u -= x / dx;
  }
  u = clamp(u, 0, 1);
  return ((ay * u + by) * u + cy) * u;
}

// Primary editorial ease: cubic-bezier(0.22, 1, 0.36, 1)
function editorialTurnEase(t: number): number {
  return solveCubicBezier(0.22, 1, 0.36, 1, clamp(t, 0, 1));
}

function buildArchivalFallbackMarkup(cert: ParticipationCertificate, isLarge = false): string {
  return `
    <div class="tw-archival-fallback ${isLarge ? "is-large" : ""}" aria-hidden="true">
      <div class="tw-archival-outer-border">
        <div class="tw-archival-inner-border">
          <span class="tw-archival-org">${escapeHtml(cert.event)}</span>
          <h4 class="tw-archival-heading">CERTIFICATE OF PARTICIPATION</h4>
          <p class="tw-archival-sub">This archival record certifies that</p>
          <p class="tw-archival-recipient">Mir Fawad</p>
          <p class="tw-archival-body">${escapeHtml(cert.title)}</p>
          <div class="tw-archival-footer-row">
            <div class="tw-archival-sign">
              <span class="tw-archival-sign-line"></span>
              <span class="tw-archival-sign-label">${escapeHtml(cert.date)}</span>
            </div>
            <div class="tw-archival-seal" aria-hidden="true">
              <span>${escapeHtml(cert.id)}</span>
            </div>
            <div class="tw-archival-sign">
              <span class="tw-archival-sign-line"></span>
              <span class="tw-archival-sign-label">${escapeHtml(cert.certNo ?? "VERIFIED RECORD")}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

export class ParticipationDeckController {
  private readonly sectionEl: HTMLElement | null;
  private readonly mountEl: HTMLElement | null;
  private readonly lightboxRoot: HTMLElement | null;

  private bookViewportEl: HTMLElement | null = null;
  private bookAssemblyEl: HTMLElement | null = null;
  private leftWingEl: HTMLElement | null = null;
  private leftPageEl: HTMLElement | null = null;
  private rightWingEl: HTMLElement | null = null;
  private rightPageEl: HTMLElement | null = null;
  private bookSpineEl: HTMLElement | null = null;
  private frontCoverLeafEl: HTMLElement | null = null;
  private coverFrontFaceEl: HTMLElement | null = null;
  private frontCoverSheenEl: HTMLElement | null = null;
  private coverUnderShadowEl: HTMLElement | null = null;
  private bookTabsEl: HTMLElement | null = null;
  private bookHintEl: HTMLElement | null = null;

  private indexButtons: HTMLButtonElement[] = [];
  private tabButtons: HTMLButtonElement[] = [];
  private counterEl: HTMLElement | null = null;
  private prevBtn: HTMLButtonElement | null = null;
  private nextBtn: HTMLButtonElement | null = null;
  private rightPerspectiveEl: HTMLElement | null = null;
  private rightBaseEl: HTMLElement | null = null;
  private rightCastShadowEl: HTMLElement | null = null;
  private turnLeafEl: HTMLElement | null = null;
  private turnLeafBackEl: HTMLElement | null = null;
  private leafFrontContentEl: HTMLElement | null = null;
  private frontSheenEl: HTMLElement | null = null;
  private frontCreaseEl: HTMLElement | null = null;
  private backSheenEl: HTMLElement | null = null;
  private backCreaseEl: HTMLElement | null = null;

  // Book Open State (0 = closed single hardcover, 1 = full two-page open spread)
  private scrollCoverProgress = 0;
  private manualCoverProgress = 0;
  private isManualCoverOpen = false;
  private coverTweenRaf = 0;

  // Active Page & Real-Time 3D Turn Engine
  private activeIndex = 0;
  private turnRaf = 0;
  private isTurnAnimating = false;
  private activeDrag: ActiveDragTurn | null = null;
  private queuedSteps: number[] = [];
  private suppressMatClickUntil = 0;
  private imageStates = new Map<string, ImageLoadState>();

  // Pointer tracking for grab/drag on right page
  private pointerDown = false;
  private activePointerId: number | null = null;
  private pointerStartX = 0;
  private pointerStartY = 0;
  private isDraggingTurn = false;

  // Lightbox Zoom Modal
  private lightboxSpec: ParticipationCertificate | null = null;
  private lastFocusEl: HTMLElement | null = null;
  private backdropEl: HTMLElement | null = null;
  private modalEl: HTMLElement | null = null;
  private isDisposed = false;
  private stopSectionObserver: (() => void) | null = null;

  private readonly resizeThrottle = createRafThrottle(() => {
    if (this.frontCoverLeafEl) {
      this.frontCoverLeafEl.style.width = "";
    }
    this.applyEffectiveCoverState();
  });

  private readonly handleResize = (): void => {
    this.resizeThrottle.run();
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (this.isDisposed) return;

    if (e.key === "Escape" && this.lightboxSpec) {
      e.preventDefault();
      this.closeLightbox();
      return;
    }

    if (
      !this.lightboxSpec &&
      this.getEffectiveCoverProgress() >= 0.85 &&
      !document.body.classList.contains("cert-modal-open") &&
      !document.body.classList.contains("intro-locked") &&
      this.isSectionInView()
    ) {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        this.stepPage(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        this.stepPage(-1);
      }
    }
  };

  private readonly handleWindowPointerMove = (e: PointerEvent): void => {
    if (!this.pointerDown || e.pointerId !== this.activePointerId || !this.rightPerspectiveEl) return;

    const dx = e.clientX - this.pointerStartX;
    const dy = e.clientY - this.pointerStartY;

    if (!this.isDraggingTurn) {
      if (Math.abs(dx) < DRAG_ACTIVATION_PX && Math.abs(dy) < DRAG_ACTIVATION_PX) return;
      if (Math.abs(dy) > Math.abs(dx) && e.pointerType === "touch") {
        this.pointerDown = false;
        this.activePointerId = null;
        return;
      }

      this.isDraggingTurn = true;
      this.suppressMatClickUntil = performance.now() + 260;
      this.cancelTurnAnimation();

      const direction: TurnDirection = dx <= 0 ? "next" : "prev";
      const total = PARTICIPATION_CERTIFICATES.length;
      const targetIndex =
        direction === "next"
          ? (this.activeIndex + 1) % total
          : (this.activeIndex - 1 + total) % total;

      const startAngle = direction === "next" ? 0 : -180;
      this.activeDrag = {
        direction,
        targetIndex,
        currentAngle: startAngle,
        lastX: e.clientX,
        lastTime: performance.now(),
        velocityPxMs: 0,
      };

      if (direction === "next") {
        // Reveal target page underneath; hold current page on front face of turning sheet
        this.renderRightSheet(this.rightBaseEl, targetIndex, true);
        this.renderRightSheet(this.leafFrontContentEl, this.activeIndex, false);
      } else {
        // Keep current page underneath; pull previous target sheet in from the spine (-180deg -> 0deg)
        this.renderRightSheet(this.rightBaseEl, this.activeIndex, true);
        this.renderRightSheet(this.leafFrontContentEl, targetIndex, false);
      }
      this.syncTurnLeafBounds();
      this.rightCastShadowEl =
        this.rightBaseEl?.querySelector<HTMLElement>(".tw-sheet-cast-shadow") ?? null;
      this.turnLeafEl?.classList.add("is-turning");
      this.turnLeafBackEl?.classList.add("is-turning");
    }

    if (!this.activeDrag) return;

    const now = performance.now();
    const dt = Math.max(8, now - this.activeDrag.lastTime);
    this.activeDrag.velocityPxMs = (e.clientX - this.activeDrag.lastX) / dt;
    this.activeDrag.lastX = e.clientX;
    this.activeDrag.lastTime = now;

    const spanPx = Math.max(200, (this.rightPerspectiveEl.clientWidth || 360) * 0.92);
    let angleDeg: number;
    if (this.activeDrag.direction === "next") {
      const progress = clamp(-dx / spanPx, 0, 1);
      angleDeg = -180 * progress;
    } else {
      const progress = clamp(dx / spanPx, 0, 1);
      angleDeg = -180 + 180 * progress;
    }

    this.activeDrag.currentAngle = angleDeg;
    this.applyTurnLeafAngle(angleDeg, this.activeDrag.direction);
  };

  private readonly handleWindowPointerUp = (e: PointerEvent): void => {
    if (!this.pointerDown || e.pointerId !== this.activePointerId) return;
    this.pointerDown = false;
    this.activePointerId = null;

    if (!this.isDraggingTurn || !this.activeDrag) {
      this.isDraggingTurn = false;
      this.activeDrag = null;
      return;
    }

    const drag = this.activeDrag;
    this.activeDrag = null;
    this.isDraggingTurn = false;
    this.suppressMatClickUntil = performance.now() + 260;

    let shouldCommit = false;
    if (drag.direction === "next") {
      const progress = Math.abs(drag.currentAngle) / 180;
      const fastFling = -drag.velocityPxMs >= FLING_VELOCITY_PX_MS && progress >= 0.1;
      shouldCommit = progress >= COMMIT_PROGRESS_THRESHOLD || fastFling;
    } else {
      const progress = (180 + drag.currentAngle) / 180;
      const fastFling = drag.velocityPxMs >= FLING_VELOCITY_PX_MS && progress >= 0.1;
      shouldCommit = progress >= COMMIT_PROGRESS_THRESHOLD || fastFling;
    }

    if (shouldCommit) {
      const targetAngle = drag.direction === "next" ? -180 : 0;
      const remainingRatio = Math.max(0.24, Math.abs(targetAngle - drag.currentAngle) / 180);
      this.animateTurnFromAngle(
        drag.currentAngle,
        targetAngle,
        Math.round(FULL_TURN_DURATION_MS * remainingRatio),
        drag.direction,
        drag.targetIndex,
        false
      );
    } else {
      // Released early before 35% -> smoothly spring back to flat rest
      const springTargetAngle = drag.direction === "next" ? 0 : -180;
      const springDuration = Math.max(220, Math.round(360 * (Math.abs(drag.currentAngle - springTargetAngle) / 180)));
      this.animateTurnFromAngle(
        drag.currentAngle,
        springTargetAngle,
        springDuration,
        drag.direction,
        this.activeIndex,
        true
      );
    }
  };

  constructor() {
    this.sectionEl = document.getElementById("events-section");
    this.mountEl = document.getElementById("events-book-mount");
    this.lightboxRoot = document.getElementById("event-lightbox-root");

    this.renderBook();
    this.buildLightboxShell();
    this.syncBookChrome(this.activeIndex);
    this.renderRightSheet(this.rightBaseEl, this.activeIndex, true);
    this.applyEffectiveCoverState();

    if (this.sectionEl) {
      let hasTriggeredPreload = false;
      this.stopSectionObserver = observeSectionVisibility(
        this.sectionEl,
        (visible) => {
          if (visible && !hasTriggeredPreload) {
            hasTriggeredPreload = true;
            this.preloadImages();
          }
          this.bookViewportEl?.classList.toggle("is-sec-paused", !visible);
          if (!visible) {
            if (this.coverTweenRaf) {
              cancelAnimationFrame(this.coverTweenRaf);
              this.coverTweenRaf = 0;
              if (this.isManualCoverOpen) {
                this.manualCoverProgress = 1;
                this.applyEffectiveCoverState();
              }
            }
            if (this.isTurnAnimating) {
              this.cancelTurnAnimation();
            }
          }
        },
        "420px 0px"
      );
    } else {
      this.preloadImages();
    }

    window.addEventListener("resize", this.handleResize, { passive: true });
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("pointermove", this.handleWindowPointerMove, { passive: true });
    window.addEventListener("pointerup", this.handleWindowPointerUp);
    window.addEventListener("pointercancel", this.handleWindowPointerUp);
  }

  private isSectionInView(): boolean {
    if (!this.sectionEl) return false;
    const rect = this.sectionEl.getBoundingClientRect();
    return rect.top < window.innerHeight * 0.85 && rect.bottom > window.innerHeight * 0.15;
  }

  private preloadImages(): void {
    PARTICIPATION_CERTIFICATES.forEach((cert) => {
      if (this.imageStates.has(cert.imageSrc)) return;
      this.imageStates.set(cert.imageSrc, "loading");

      const probe = new Image();
      probe.decoding = "async";
      probe.addEventListener("load", () => {
        const nextState: ImageLoadState = probe.naturalWidth > 0 ? "ready" : "error";
        this.imageStates.set(cert.imageSrc, nextState);
        if (
          PARTICIPATION_CERTIFICATES[this.activeIndex]?.imageSrc === cert.imageSrc &&
          !this.isTurnAnimating &&
          !this.activeDrag
        ) {
          this.renderRightSheet(this.rightBaseEl, this.activeIndex, true);
        }
      });
      probe.addEventListener("error", () => {
        this.imageStates.set(cert.imageSrc, "error");
        if (
          PARTICIPATION_CERTIFICATES[this.activeIndex]?.imageSrc === cert.imageSrc &&
          !this.isTurnAnimating &&
          !this.activeDrag
        ) {
          this.renderRightSheet(this.rightBaseEl, this.activeIndex, true);
        }
      });
      probe.src = cert.imageSrc;
    });
  }

  private renderBook(): void {
    if (!this.mountEl) return;

    const total = PARTICIPATION_CERTIFICATES.length;
    const totalStr = padTwo(total);

    const holePairsHtml = Array.from({ length: SPINE_RING_COUNT })
      .map(() => `<span class="tw-spine-hole"></span>`)
      .join("");

    const ringsHtml = Array.from({ length: SPINE_RING_COUNT })
      .map(
        () => `
          <div class="tw-wire-pair">
            <span class="tw-wire-loop"></span>
            <span class="tw-wire-loop"></span>
          </div>
        `
      )
      .join("");

    const indexRowsHtml = PARTICIPATION_CERTIFICATES.map(
      (cert, idx) => `
        <button
          type="button"
          class="tw-index-row ${idx === 0 ? "is-active" : ""}"
          data-page-index="${idx}"
          aria-pressed="${idx === 0 ? "true" : "false"}"
        >
          <span class="tw-index-dot" aria-hidden="true"></span>
          <span class="tw-index-label">${escapeHtml(cert.indexLabel)}</span>
        </button>
      `
    ).join("");

    const tabsHtml = PARTICIPATION_CERTIFICATES.map(
      (cert, idx) => `
        <button
          type="button"
          class="tw-book-tab ${idx === 0 ? "is-active" : ""}"
          data-tab-index="${idx}"
          role="tab"
          aria-selected="${idx === 0 ? "true" : "false"}"
          title="${escapeHtml(cert.title)}"
        >
          <span class="tw-tab-code">P.${padTwo(idx + 1)}</span>
        </button>
      `
    ).join("");

    this.mountEl.innerHTML = `
      <div class="tw-book-viewport is-book-closed" id="tw-book-viewport">
        <div class="tw-book-stage-3d">
          <div class="tw-book-assembly" id="tw-book-assembly">

            <!-- LEFT WING (Unfolds from spiral spine as front cover swings past -90deg) -->
            <div class="tw-book-wing-left" id="tw-book-wing-left">
              <div class="tw-left-board-shell">
                <div class="tw-linen-surface" aria-hidden="true"></div>
                <div class="tw-book-linen-bevel left-only" aria-hidden="true"></div>
                <div class="tw-paper-stack-left" aria-hidden="true"></div>
              </div>

              <section class="tw-book-page tw-book-page-left" aria-label="Certificate index directory">
                <div class="tw-book-spine-holes left" aria-hidden="true">
                  ${holePairsHtml}
                </div>

                <div class="tw-left-inner">
                  <header class="tw-index-header">
                    <h3 class="tw-index-title">INDEX // ${totalStr} CERTIFICATES</h3>
                  </header>

                  <div class="tw-index-list" role="list">
                    ${indexRowsHtml}
                  </div>

                  <footer class="tw-index-footer">
                    <span class="tw-page-counter" id="tw-page-counter">PAGE 01 / ${totalStr}</span>
                    <div class="tw-page-nav" role="group" aria-label="Page navigation">
                      <button type="button" class="tw-nav-btn" id="tw-prev-btn">&lt; PREV</button>
                      <span class="tw-nav-sep" aria-hidden="true">|</span>
                      <button type="button" class="tw-nav-btn" id="tw-next-btn">NEXT &gt;</button>
                    </div>
                  </footer>
                </div>
              </section>
            </div>

            <!-- CENTER SPINE: 10 Metallic Brushed-Bronze Twin-Wire Spiral Rings (#8C6D46) -->
            <div class="tw-book-spine" aria-hidden="true">
              <div class="tw-spine-gutter"></div>
              <div class="tw-spine-rings">
                ${ringsHtml}
              </div>
            </div>

            <!-- RIGHT WING (Base Hardcover + Interactive Right Page + Real-Time 3D Turn Leaf) -->
            <div class="tw-book-wing-right">
              <div class="tw-right-board-shell">
                <div class="tw-linen-surface" aria-hidden="true"></div>
                <div class="tw-book-linen-bevel right-only" aria-hidden="true"></div>
                <div class="tw-paper-stack-right" aria-hidden="true"></div>
              </div>

              <section class="tw-book-page tw-book-page-right" aria-label="Certificate display page">
                <div class="tw-book-spine-holes right" aria-hidden="true">
                  ${holePairsHtml}
                </div>

                <div class="tw-right-perspective" id="tw-right-perspective">
                  <div class="tw-right-sheet is-base" id="tw-right-base"></div>

                  <!-- Shadow cast across Page 01 as the front hardcover lifts open -->
                  <div class="tw-cover-under-shadow" id="tw-cover-under-shadow" aria-hidden="true"></div>
                </div>
              </section>
            </div>

            <!-- Split-Angle 3D Turning Leaves (0 -> -90deg on Right, +90deg -> 0deg Ruled Folio on Left) -->
            <div class="tw-turn-leaf" id="tw-turn-leaf" aria-hidden="true">
              <div class="tw-leaf-face tw-leaf-front" id="tw-leaf-front">
                <div class="tw-leaf-content" id="tw-leaf-front-content"></div>
                <div class="tw-leaf-crease front" id="tw-front-crease"></div>
                <div class="tw-leaf-sheen front" id="tw-front-sheen"></div>
              </div>
            </div>

            <div class="tw-turn-leaf-back" id="tw-turn-leaf-back" aria-hidden="true">
              <div class="tw-leaf-face tw-leaf-back" id="tw-leaf-back">
                <div class="tw-ruled-paper-back">
                  <span class="tw-ruled-margin" aria-hidden="true"></span>
                  <span class="tw-ruled-header" aria-hidden="true">ARCHIVE FOLIO // NOTES &amp; MEMO</span>
                </div>
                <div class="tw-leaf-crease back" id="tw-back-crease"></div>
                <div class="tw-leaf-sheen back" id="tw-back-sheen"></div>
              </div>
            </div>

            <!-- Right-Edge Stepped Terracotta Index Tabs (Visible both CLOSED and OPEN) -->
            <div class="tw-book-tabs" id="tw-book-tabs" role="tablist" aria-label="Certificate page tabs">
              ${tabsHtml}
            </div>

            <!-- FRONT HARDCOVER LEAF (div wrapper preserves true CSS 3D preserve-3d across browsers) -->
            <div
              role="button"
              tabindex="0"
              class="tw-front-cover-leaf"
              id="tw-front-cover-leaf"
              aria-label="Open Participation and Certifications portfolio book"
            >
              <span class="tw-cover-face tw-cover-front">
                <span class="tw-cover-cloth-texture" aria-hidden="true"></span>
                <span class="tw-cover-stitch-frame" aria-hidden="true"></span>
                <span class="tw-cover-punch-holes" aria-hidden="true">
                  ${holePairsHtml}
                </span>
                <span class="tw-cover-mobile-rings" aria-hidden="true">
                  ${ringsHtml}
                </span>
                <span class="tw-front-cover-sheen" id="tw-front-cover-sheen" aria-hidden="true"></span>

                <span class="tw-cover-editorial">
                  <span class="tw-cover-micro-label">ARCHIVE VOL. 04 // 2026</span>

                  <span class="tw-cover-title-block">
                    <span class="tw-cover-rule-top" aria-hidden="true"></span>
                    <span class="tw-cover-main-title">PARTICIPATION &amp; CERTIFICATIONS</span>
                    <span class="tw-cover-subtitle">Hackathons, Robotics &amp; Technical Events &mdash; Mir Fawad</span>
                    <span class="tw-cover-rule-bottom" aria-hidden="true"></span>
                  </span>

                  <span class="tw-cover-bottom-bar">
                    <span class="tw-cover-stamp">[ ${totalStr} VERIFIED CERTIFICATES ]</span>
                    <span class="tw-cover-cta">SCROLL OR CLICK TO OPEN &rarr;</span>
                  </span>
                </span>
              </span>

              <span class="tw-cover-face tw-cover-inside" aria-hidden="true">
                <span class="tw-cover-cloth-texture"></span>
                <span class="tw-cover-stitch-inside"></span>
                <span class="tw-cover-inside-shadow"></span>
              </span>
            </div>

          </div>
        </div>

        <p class="tw-book-hint" id="tw-book-hint">
          SCROLL DOWN OR CLICK COVER TO OPEN ARCHIVE
        </p>
      </div>
    `;

    this.bookViewportEl = this.mountEl.querySelector<HTMLElement>("#tw-book-viewport");
    this.bookAssemblyEl = this.mountEl.querySelector<HTMLElement>("#tw-book-assembly");
    this.leftWingEl = this.mountEl.querySelector<HTMLElement>("#tw-book-wing-left");
    this.leftPageEl = this.mountEl.querySelector<HTMLElement>(".tw-book-page-left");
    this.rightWingEl = this.mountEl.querySelector<HTMLElement>(".tw-book-wing-right");
    this.rightPageEl = this.mountEl.querySelector<HTMLElement>(".tw-book-page-right");
    this.bookSpineEl = this.mountEl.querySelector<HTMLElement>(".tw-book-spine");
    this.frontCoverLeafEl = this.mountEl.querySelector<HTMLElement>("#tw-front-cover-leaf");
    this.coverFrontFaceEl = this.mountEl.querySelector<HTMLElement>(".tw-cover-front");
    this.frontCoverSheenEl = this.mountEl.querySelector<HTMLElement>("#tw-front-cover-sheen");
    this.coverUnderShadowEl = this.mountEl.querySelector<HTMLElement>("#tw-cover-under-shadow");
    this.bookTabsEl = this.mountEl.querySelector<HTMLElement>("#tw-book-tabs");
    this.bookHintEl = this.mountEl.querySelector<HTMLElement>("#tw-book-hint");

    this.indexButtons = Array.from(this.mountEl.querySelectorAll<HTMLButtonElement>(".tw-index-row"));
    this.tabButtons = Array.from(this.mountEl.querySelectorAll<HTMLButtonElement>(".tw-book-tab"));
    this.counterEl = this.mountEl.querySelector<HTMLElement>("#tw-page-counter");
    this.prevBtn = this.mountEl.querySelector<HTMLButtonElement>("#tw-prev-btn");
    this.nextBtn = this.mountEl.querySelector<HTMLButtonElement>("#tw-next-btn");
    this.rightPerspectiveEl = this.mountEl.querySelector<HTMLElement>("#tw-right-perspective");
    this.rightBaseEl = this.mountEl.querySelector<HTMLElement>("#tw-right-base");
    this.turnLeafEl = this.mountEl.querySelector<HTMLElement>("#tw-turn-leaf");
    this.turnLeafBackEl = this.mountEl.querySelector<HTMLElement>("#tw-turn-leaf-back");
    this.leafFrontContentEl = this.mountEl.querySelector<HTMLElement>("#tw-leaf-front-content");
    this.frontSheenEl = this.mountEl.querySelector<HTMLElement>("#tw-front-sheen");
    this.frontCreaseEl = this.mountEl.querySelector<HTMLElement>("#tw-front-crease");
    this.backSheenEl = this.mountEl.querySelector<HTMLElement>("#tw-back-sheen");
    this.backCreaseEl = this.mountEl.querySelector<HTMLElement>("#tw-back-crease");

    this.bindBookEvents();
  }

  private bindBookEvents(): void {
    this.frontCoverLeafEl?.addEventListener("click", () => {
      if (this.getEffectiveCoverProgress() < 0.72) {
        this.openCoverByClick();
      }
    });
    this.frontCoverLeafEl?.addEventListener("keydown", (e: KeyboardEvent) => {
      if ((e.key === "Enter" || e.key === " ") && this.getEffectiveCoverProgress() < 0.72) {
        e.preventDefault();
        this.openCoverByClick();
      }
    });

    this.indexButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        if (this.getEffectiveCoverProgress() < 0.5) {
          this.openCoverByClick();
        }
        const targetIndex = Number(btn.dataset.pageIndex ?? "0");
        if (!Number.isNaN(targetIndex)) {
          this.goToPage(targetIndex);
        }
      });
    });

    this.tabButtons.forEach((btn) => {
      btn.addEventListener("click", (e: MouseEvent) => {
        e.stopPropagation();
        if (this.getEffectiveCoverProgress() < 0.75) {
          this.openCoverByClick();
        }
        const targetIndex = Number(btn.dataset.tabIndex ?? "0");
        if (!Number.isNaN(targetIndex)) {
          this.goToPage(targetIndex);
        }
      });
    });

    this.prevBtn?.addEventListener("click", () => {
      this.stepPage(-1);
    });

    this.nextBtn?.addEventListener("click", () => {
      this.stepPage(1);
    });

    if (this.rightPerspectiveEl) {
      this.rightPerspectiveEl.addEventListener("pointerdown", (e: PointerEvent) => {
        if (this.getEffectiveCoverProgress() < 0.88) return;
        if (e.button !== 0 && e.pointerType === "mouse") return;
        this.pointerDown = true;
        this.activePointerId = e.pointerId;
        this.pointerStartX = e.clientX;
        this.pointerStartY = e.clientY;
        this.isDraggingTurn = false;
      });
    }
  }

  private getEffectiveCoverProgress(): number {
    return this.isManualCoverOpen
      ? Math.max(this.scrollCoverProgress, this.manualCoverProgress)
      : this.scrollCoverProgress;
  }

  public setCoverScrollProgress(rawProgress: number): void {
    this.scrollCoverProgress = clamp(rawProgress, 0, 1);
    this.applyEffectiveCoverState();
  }

  public clearManualOpen(): void {
    this.isManualCoverOpen = false;
    this.manualCoverProgress = 0;
    if (this.coverTweenRaf) {
      cancelAnimationFrame(this.coverTweenRaf);
      this.coverTweenRaf = 0;
    }
    this.applyEffectiveCoverState();
  }

  public openCoverByClick(): void {
    if (this.isDisposed) return;
    if (this.coverTweenRaf) {
      cancelAnimationFrame(this.coverTweenRaf);
      this.coverTweenRaf = 0;
    }

    const startVal = this.getEffectiveCoverProgress();
    this.isManualCoverOpen = true;
    this.manualCoverProgress = startVal;
    if (startVal >= 0.995) {
      this.manualCoverProgress = 1;
      this.applyEffectiveCoverState();
      return;
    }

    const startTime = performance.now();
    const tick = (now: number) => {
      if (this.isDisposed) return;
      const t = clamp((now - startTime) / COVER_CLICK_DURATION_MS, 0, 1);
      const eased = editorialTurnEase(t);
      this.manualCoverProgress = startVal + (1 - startVal) * eased;
      this.applyEffectiveCoverState();

      if (t < 1) {
        this.coverTweenRaf = requestAnimationFrame(tick);
      } else {
        this.coverTweenRaf = 0;
        this.manualCoverProgress = 1;
        this.applyEffectiveCoverState();
      }
    };

    this.coverTweenRaf = requestAnimationFrame(tick);
  }

  private applyEffectiveCoverState(): void {
    if (!this.bookAssemblyEl || !this.frontCoverLeafEl || !this.leftWingEl) return;

    const p = this.getEffectiveCoverProgress();
    const isMobile = isMobileViewport();
    const bendSin = Math.sin(clamp(p, 0, 1) * Math.PI);
    const isSwinging = p > 0.005 && p < 0.995;
    this.frontCoverLeafEl.style.willChange = isSwinging ? "transform, opacity" : "auto";
    this.leftWingEl.style.willChange = isSwinging ? "transform, opacity" : "auto";

    if (isMobile) {
      // Mobile < 768px: Vertical Top-Bound Pocket Diary — hardcover hinged at top bronze spine, swings UPWARD (0 -> +180deg)
      if (!this.frontCoverLeafEl.style.width) {
        const rwTop = this.rightWingEl?.offsetTop ?? 0;
        const rwLeft = this.rightWingEl?.offsetLeft ?? 0;
        const rwWidth = this.rightWingEl?.offsetWidth ?? 0;
        const rwHeight = this.rightWingEl?.offsetHeight ?? 0;
        if (rwWidth > 0 && rwHeight > 0) {
          this.frontCoverLeafEl.style.top = `${rwTop}px`;
          this.frontCoverLeafEl.style.left = `${rwLeft}px`;
          this.frontCoverLeafEl.style.width = `${rwWidth}px`;
          this.frontCoverLeafEl.style.height = `${rwHeight}px`;
          this.frontCoverLeafEl.style.right = "auto";
          this.frontCoverLeafEl.style.bottom = "auto";
        }
      }
      this.frontCoverLeafEl.style.transformOrigin = "center -6px";

      const leftH = this.leftWingEl.offsetHeight || 220;
      const shiftY = -(leftH * 0.72) * (1 - p);
      this.bookAssemblyEl.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0)`;
      if (this.bookHintEl) {
        this.bookHintEl.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0)`;
      }

      const coverAngle = 180 * p;
      const coverScaleX = 1 - 0.1 * bendSin;
      const coverBackSettleFade = p <= 0.84 ? 1 : clamp(1 - (p - 0.84) / 0.16, 0, 1);
      this.frontCoverLeafEl.style.transform = `translate3d(0, 0, 4px) scaleX(${coverScaleX.toFixed(
        4
      )}) rotateX(${coverAngle.toFixed(2)}deg)`;
      this.frontCoverLeafEl.style.opacity = coverBackSettleFade.toFixed(3);

      // Base sheet & top bronze spiral spine always stay mounted under the top-hinged cover
      if (this.rightWingEl) {
        this.rightWingEl.style.opacity = "1";
      }
      if (this.bookSpineEl) {
        this.bookSpineEl.style.opacity = "1";
      }

      // Top index wing stays folded while closed (0..0.48), then unfolds cleanly upward -> flat as cover crosses +90deg
      if (p < 0.48) {
        this.leftWingEl.style.opacity = "0";
        this.leftWingEl.style.transform = "rotateX(-78deg)";
        this.leftWingEl.style.pointerEvents = "none";
      } else {
        const wingT = clamp((p - 0.48) / 0.52, 0, 1);
        const wingAngle = -78 * (1 - wingT);
        const wingOpacity = clamp((p - 0.48) / 0.24, 0, 1);
        this.leftWingEl.style.opacity = wingOpacity.toFixed(3);
        this.leftWingEl.style.transform = wingT >= 0.99 ? "" : `rotateX(${wingAngle.toFixed(2)}deg)`;
        this.leftWingEl.style.pointerEvents = p >= 0.85 ? "auto" : "none";
      }
    } else {
      // Clear any mobile inline cover geometry when returning to desktop >= 768px
      this.frontCoverLeafEl.style.top = "";
      this.frontCoverLeafEl.style.left = "";
      this.frontCoverLeafEl.style.width = "";
      this.frontCoverLeafEl.style.height = "";
      this.frontCoverLeafEl.style.right = "";
      this.frontCoverLeafEl.style.bottom = "";
      this.frontCoverLeafEl.style.transformOrigin = "";

      const shiftX = -25 * (1 - p);
      this.bookAssemblyEl.style.transform = `translate3d(${shiftX.toFixed(2)}%, 0, 0)`;
      if (this.bookHintEl) {
        this.bookHintEl.style.transform = "";
      }

      const coverScaleY = 1 - 0.12 * bendSin;

      // Desktop 2-page spread: Front hardcover swings 0deg -> -180deg around the center spiral spine
      const coverAngle = -180 * p;
      const coverBackSettleFade = p <= 0.84 ? 1 : clamp(1 - (p - 0.84) / 0.16, 0, 1);
      this.frontCoverLeafEl.style.transform = `translate3d(0, 0, 4px) scaleY(${coverScaleY.toFixed(
        4
      )}) rotateY(${coverAngle.toFixed(2)}deg)`;
      this.frontCoverLeafEl.style.opacity = coverBackSettleFade.toFixed(3);

      if (this.rightWingEl) {
        this.rightWingEl.style.opacity = "1";
      }
      if (this.bookSpineEl) {
        this.bookSpineEl.style.opacity = "1";
      }

      // Left wing stays hidden while closed (0..0.48), then unfolds cleanly +90deg -> 0deg as cover crosses -90deg
      if (p < 0.48) {
        this.leftWingEl.style.opacity = "0";
        this.leftWingEl.style.transform = "rotateY(90deg)";
        this.leftWingEl.style.pointerEvents = "none";
      } else {
        const wingT = clamp((p - 0.48) / 0.52, 0, 1);
        const wingAngle = 90 * (1 - wingT);
        const wingOpacity = clamp((p - 0.48) / 0.24, 0, 1);
        this.leftWingEl.style.opacity = wingOpacity.toFixed(3);
        this.leftWingEl.style.transform = wingT >= 0.99 ? "" : `rotateY(${wingAngle.toFixed(2)}deg)`;
        this.leftWingEl.style.pointerEvents = p >= 0.85 ? "auto" : "none";
      }
    }

    // Specular highlight across the swinging front cover + cast shadow over Page 01 underneath
    if (this.frontCoverSheenEl) {
      this.frontCoverSheenEl.style.opacity = (0.14 + bendSin * 0.48).toFixed(3);
      this.frontCoverSheenEl.style.backgroundPosition = `${(p * 100).toFixed(1)}% 50%`;
    }
    if (this.coverUnderShadowEl) {
      const underAlpha = p < 0.04 ? 0 : p < 0.5 ? 0.44 * (1 - p) : Math.max(0, 0.22 * (1 - (p - 0.5) * 2));
      this.coverUnderShadowEl.style.opacity = underAlpha.toFixed(3);
    }

    const isOpenEnoughForInteraction = p >= 0.88;
    const isVisualClosed = p < 0.04;

    if (this.coverFrontFaceEl) {
      this.coverFrontFaceEl.style.visibility = p >= 0.5 ? "hidden" : "visible";
    }
    this.frontCoverLeafEl.style.pointerEvents = p < 0.72 ? "auto" : "none";
    this.frontCoverLeafEl.setAttribute("tabindex", p < 0.72 ? "0" : "-1");
    this.frontCoverLeafEl.setAttribute("aria-hidden", p >= 0.72 ? "true" : "false");
    this.bookViewportEl?.classList.toggle("is-book-closed", isVisualClosed);
    this.bookViewportEl?.classList.toggle("is-book-open", isOpenEnoughForInteraction);

    if (this.rightPerspectiveEl) {
      this.rightPerspectiveEl.style.pointerEvents = isOpenEnoughForInteraction ? "auto" : "none";
    }
    if (this.bookTabsEl) {
      this.bookTabsEl.style.zIndex = p >= 0.65 ? "14" : "6";
    }
    if (this.bookHintEl) {
      const totalStr = padTwo(PARTICIPATION_CERTIFICATES.length);
      this.bookHintEl.textContent = isOpenEnoughForInteraction
        ? `DRAG PAGE TO TURN OR CLICK INDEX / P.01–P.${totalStr} TABS • CLICK CERTIFICATE TO ZOOM`
        : "SCROLL DOWN OR CLICK COVER TO OPEN ARCHIVE";
    }
  }

  private renderRightSheet(container: HTMLElement | null, pageIndex: number, interactive: boolean): void {
    if (!container) return;
    const cert = PARTICIPATION_CERTIFICATES[pageIndex];
    if (!cert) return;

    const castShadowMarkup = interactive
      ? `<div class="tw-sheet-cast-shadow" aria-hidden="true"></div>`
      : "";

    container.innerHTML = `
      ${castShadowMarkup}
      <div class="tw-sheet-content">
        <button
          type="button"
          class="tw-gallery-mat-btn"
          data-zoom-index="${pageIndex}"
          ${interactive ? "" : 'tabindex="-1"'}
          aria-label="Inspect ${escapeHtml(cert.title)} in full view"
        >
          <span class="tw-gallery-mat">
            <span class="tw-gallery-window">
              <span class="tw-gallery-media-host is-loading"></span>
            </span>
          </span>
        </button>

        <div class="tw-sheet-caption">
          <div class="tw-sheet-caption-top">
            <span class="tw-sheet-title">${escapeHtml(cert.title)}</span>
            <span class="tw-sheet-zoom-cue">ZOOM &nearr;</span>
          </div>
          <p class="tw-sheet-meta">${escapeHtml(cert.event)} &bull; ${escapeHtml(cert.date)}</p>
        </div>
      </div>
    `;

    if (interactive) {
      this.rightCastShadowEl = container.querySelector<HTMLElement>(".tw-sheet-cast-shadow");
    }

    const mediaHost = container.querySelector<HTMLElement>(".tw-gallery-media-host");
    if (mediaHost) {
      this.mountCertificateVisual(mediaHost, cert, false);
    }

    if (interactive) {
      const matBtn = container.querySelector<HTMLButtonElement>(".tw-gallery-mat-btn");
      matBtn?.addEventListener("click", () => {
        if (performance.now() < this.suppressMatClickUntil) return;
        this.openLightbox(cert, matBtn);
      });
    }
  }

  private mountCertificateVisual(host: HTMLElement, cert: ParticipationCertificate, isLarge: boolean): void {
    const knownState = this.imageStates.get(cert.imageSrc);
    if (knownState === "error") {
      host.className = "tw-gallery-media-host is-fallback";
      host.innerHTML = buildArchivalFallbackMarkup(cert, isLarge);
      return;
    }

    host.className = "tw-gallery-media-host is-loading";
    host.innerHTML = buildArchivalFallbackMarkup(cert, isLarge);

    const img = document.createElement("img");
    img.className = "tw-cert-img";
    img.src = cert.imageSrc;
    img.alt = `${cert.title} — ${cert.event}`;
    img.loading = "lazy";
    img.decoding = "async";
    img.draggable = false;

    const showImg = () => {
      host.classList.remove("is-loading", "is-fallback");
      host.classList.add("has-image");
    };

    const showFallback = () => {
      this.imageStates.set(cert.imageSrc, "error");
      host.className = "tw-gallery-media-host is-fallback";
      img.remove();
    };

    img.addEventListener("load", () => {
      if (img.naturalWidth > 0) {
        this.imageStates.set(cert.imageSrc, "ready");
        showImg();
      } else {
        showFallback();
      }
    });
    img.addEventListener("error", showFallback);

    host.prepend(img);

    if (img.complete) {
      if (img.naturalWidth > 0) {
        this.imageStates.set(cert.imageSrc, "ready");
        showImg();
      } else {
        showFallback();
      }
    }
  }

  private syncBookChrome(index: number): void {
    const totalStr = padTwo(PARTICIPATION_CERTIFICATES.length);

    this.indexButtons.forEach((btn, idx) => {
      const active = idx === index;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });

    this.tabButtons.forEach((btn, idx) => {
      const active = idx === index;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    if (this.counterEl) {
      this.counterEl.textContent = `PAGE ${padTwo(index + 1)} / ${totalStr}`;
    }
  }

  private syncTurnLeafBounds(): void {
    if (this.turnLeafEl && this.rightWingEl && this.rightPageEl) {
      const top = this.rightWingEl.offsetTop + this.rightPageEl.offsetTop;
      const left = this.rightWingEl.offsetLeft + this.rightPageEl.offsetLeft;
      const width = this.rightPageEl.offsetWidth;
      const height = this.rightPageEl.offsetHeight;

      if (width > 0 && height > 0) {
        this.turnLeafEl.style.top = `${top}px`;
        this.turnLeafEl.style.left = `${left}px`;
        this.turnLeafEl.style.width = `${width}px`;
        this.turnLeafEl.style.height = `${height}px`;
        this.turnLeafEl.style.right = "auto";
        this.turnLeafEl.style.bottom = "auto";
      }
    }

    if (this.turnLeafBackEl && this.leftWingEl && this.leftPageEl) {
      const lTop = this.leftWingEl.offsetTop + this.leftPageEl.offsetTop;
      const lLeft = this.leftWingEl.offsetLeft + this.leftPageEl.offsetLeft;
      const lWidth = this.leftPageEl.offsetWidth;
      const lHeight = this.leftPageEl.offsetHeight;

      if (lWidth > 0 && lHeight > 0) {
        this.turnLeafBackEl.style.top = `${lTop}px`;
        this.turnLeafBackEl.style.left = `${lLeft}px`;
        this.turnLeafBackEl.style.width = `${lWidth}px`;
        this.turnLeafBackEl.style.height = `${lHeight}px`;
        this.turnLeafBackEl.style.right = "auto";
        this.turnLeafBackEl.style.bottom = "auto";
      }
    }
  }

  private applyTurnLeafAngle(angleDeg: number, direction: TurnDirection): void {
    if (!this.turnLeafEl) return;

    const clampedAngle = clamp(angleDeg, -180, 0);
    const absAngle = Math.abs(clampedAngle);
    const norm = absAngle / 180; // 0 (bottom/right flat) -> 1 (top/left flat)
    const bendSin = Math.sin(norm * Math.PI);

    const isMobile = isMobileViewport();
    const fadeStart = 0.86;
    const leafOpacity = norm <= fadeStart ? 1 : clamp(1 - (norm - fadeStart) / (1 - fadeStart), 0, 1);

    if (isMobile) {
      // Mobile < 768px: Upward rotateX flip (0 -> +90deg bottom leaf, -90deg -> 0deg top ruled leaf)
      this.turnLeafEl.style.transformOrigin = "center -10px";
      if (this.turnLeafBackEl) {
        this.turnLeafBackEl.style.transformOrigin = "center calc(100% + 10px)";
      }
      const curlScaleX = 1 - 0.1 * bendSin;

      if (norm < 0.5) {
        const upAngle = norm * 180;
        this.turnLeafEl.style.visibility = "visible";
        this.turnLeafEl.style.opacity = "1";
        this.turnLeafEl.style.transform = `translate3d(0, 0, 4px) scaleX(${curlScaleX.toFixed(
          4
        )}) rotateX(${upAngle.toFixed(2)}deg)`;
        if (this.turnLeafBackEl) {
          this.turnLeafBackEl.style.visibility = "hidden";
        }
      } else {
        this.turnLeafEl.style.visibility = "hidden";
        if (this.turnLeafBackEl) {
          const backUpAngle = -180 * (1 - norm); // -90deg -> 0deg onto Top Index
          this.turnLeafBackEl.style.visibility = "visible";
          this.turnLeafBackEl.style.opacity = leafOpacity.toFixed(3);
          this.turnLeafBackEl.style.transform = `translate3d(0, 0, 6px) scaleX(${curlScaleX.toFixed(
            4
          )}) rotateX(${backUpAngle.toFixed(2)}deg)`;
        }
      }
    } else {
      this.turnLeafEl.style.transformOrigin = "";
      if (this.turnLeafBackEl) {
        this.turnLeafBackEl.style.transformOrigin = "";
      }
      const curlScaleY = 1 - 0.14 * bendSin;

      if (norm < 0.5) {
        // First half (0deg -> -90deg): Front certificate sheet lifting from right toward center spine
        this.turnLeafEl.style.visibility = "visible";
        this.turnLeafEl.style.opacity = "1";
        this.turnLeafEl.style.transform = `translate3d(0, 0, 4px) scaleY(${curlScaleY.toFixed(
          4
        )}) rotateY(${clampedAngle.toFixed(2)}deg)`;

        if (this.turnLeafBackEl) {
          this.turnLeafBackEl.style.visibility = "hidden";
        }
      } else {
        // Second half (-90deg -> -180deg): Ruled ivory back sheet sweeps +90deg -> 0deg across Left Index
        this.turnLeafEl.style.visibility = "hidden";
        if (this.turnLeafBackEl) {
          const backAngle = 180 + clampedAngle; // +90 -> 0deg, always front-facing
          this.turnLeafBackEl.style.visibility = "visible";
          this.turnLeafBackEl.style.opacity = leafOpacity.toFixed(3);
          this.turnLeafBackEl.style.transform = `translate3d(0, 0, 6px) scaleY(${curlScaleY.toFixed(
            4
          )}) rotateY(${backAngle.toFixed(2)}deg)`;
        }
      }
    }

    // Specular bending sheen across ivory sheet + spine-crease darkening
    if (this.frontSheenEl) {
      const pos = clamp(12 + norm * 165, 0, 100);
      this.frontSheenEl.style.opacity = (0.08 + bendSin * 0.44).toFixed(3);
      this.frontSheenEl.style.backgroundPosition = isMobile ? `50% ${pos.toFixed(1)}%` : `${pos.toFixed(1)}% 50%`;
    }
    if (this.frontCreaseEl) {
      this.frontCreaseEl.style.opacity = (0.14 + bendSin * 0.42).toFixed(3);
    }

    if (this.backSheenEl) {
      const pos = clamp((norm - 0.5) * 195, 0, 100);
      this.backSheenEl.style.opacity = (0.06 + bendSin * 0.36).toFixed(3);
      this.backSheenEl.style.backgroundPosition = isMobile ? `50% ${pos.toFixed(1)}%` : `${pos.toFixed(1)}% 50%`;
    }
    if (this.backCreaseEl) {
      this.backCreaseEl.style.opacity = (0.12 + bendSin * 0.38).toFixed(3);
    }

    // Dynamic shadow cast onto underlying certificate page
    if (this.rightCastShadowEl) {
      let shadowAlpha = 0;
      if (direction === "next") {
        shadowAlpha = norm <= 0.5 ? bendSin * 0.44 : Math.max(0, (1 - (norm - 0.5) * 2) * 0.4);
      } else {
        shadowAlpha = norm <= 0.5 ? bendSin * 0.42 : Math.max(0, (1 - (norm - 0.5) * 2) * 0.34);
      }
      this.rightCastShadowEl.style.opacity = shadowAlpha.toFixed(3);
      const shadowSpread = 30 + (1 - norm) * 44;
      const dirAxis = isMobile ? "to bottom" : "to right";
      this.rightCastShadowEl.style.background = `linear-gradient(${dirAxis}, rgba(28, 25, 23, 0.52) 0%, rgba(28, 25, 23, 0.16) ${shadowSpread.toFixed(
        1
      )}%, transparent 86%)`;
    }
  }

  private cancelTurnAnimation(): void {
    const wasTurning = this.isTurnAnimating;
    if (this.turnRaf) {
      cancelAnimationFrame(this.turnRaf);
      this.turnRaf = 0;
    }
    this.isTurnAnimating = false;
    this.queuedSteps = [];
    this.turnLeafEl?.classList.remove("is-turning");
    this.turnLeafBackEl?.classList.remove("is-turning");
    if (this.rightCastShadowEl) {
      this.rightCastShadowEl.style.opacity = "0";
    }
    if (wasTurning) {
      this.renderRightSheet(this.rightBaseEl, this.activeIndex, true);
    }
  }

  private finishActiveTurnUi(settledIndex: number): void {
    this.activeIndex = settledIndex;
    this.syncBookChrome(settledIndex);
    this.renderRightSheet(this.rightBaseEl, settledIndex, true);
    this.turnLeafEl?.classList.remove("is-turning");
    this.turnLeafBackEl?.classList.remove("is-turning");
    if (this.leafFrontContentEl) this.leafFrontContentEl.innerHTML = "";
    if (this.rightCastShadowEl) this.rightCastShadowEl.style.opacity = "0";
  }

  private animateTurnFromAngle(
    fromAngle: number,
    toAngle: number,
    durationMs: number,
    direction: TurnDirection,
    targetIndex: number,
    isCancelSpring: boolean
  ): void {
    if (!this.turnLeafEl) {
      this.finishActiveTurnUi(targetIndex);
      return;
    }

    if (this.turnRaf) {
      cancelAnimationFrame(this.turnRaf);
      this.turnRaf = 0;
    }

    this.isTurnAnimating = true;
    this.turnLeafEl.classList.add("is-turning");
    this.turnLeafBackEl?.classList.add("is-turning");
    this.applyTurnLeafAngle(fromAngle, direction);

    const startTime = performance.now();
    const tick = (now: number) => {
      if (this.isDisposed) return;

      const t = clamp((now - startTime) / Math.max(120, durationMs), 0, 1);
      const eased = editorialTurnEase(t);
      const currentAngle = fromAngle + (toAngle - fromAngle) * eased;
      this.applyTurnLeafAngle(currentAngle, direction);

      if (t < 1) {
        this.turnRaf = requestAnimationFrame(tick);
      } else {
        this.turnRaf = 0;
        this.isTurnAnimating = false;

        if (!isCancelSpring) {
          this.finishActiveTurnUi(targetIndex);
          if (this.queuedSteps.length > 0) {
            const nextStep = this.queuedSteps.shift()!;
            const isLast = this.queuedSteps.length === 0;
            this.startSinglePageTurn(
              nextStep,
              direction,
              isLast ? FULL_TURN_DURATION_MS : CASCADE_STEP_DURATION_MS
            );
          }
        } else {
          // Released early (< 35%) -> revert cleanly to current base page
          this.finishActiveTurnUi(this.activeIndex);
        }
      }
    };

    this.turnRaf = requestAnimationFrame(tick);
  }

  private startSinglePageTurn(targetIndex: number, direction: TurnDirection, durationMs: number): void {
    const prevIndex = this.activeIndex;
    this.activeIndex = targetIndex;
    this.syncBookChrome(targetIndex);

    if (!this.turnLeafEl || !this.leafFrontContentEl) {
      this.finishActiveTurnUi(targetIndex);
      return;
    }

    this.syncTurnLeafBounds();

    if (direction === "next") {
      // Base shows new page underneath; leaving page turns 0deg -> -180deg over center rings
      this.renderRightSheet(this.rightBaseEl, targetIndex, true);
      this.renderRightSheet(this.leafFrontContentEl, prevIndex, false);
      this.animateTurnFromAngle(0, -180, durationMs, "next", targetIndex, false);
    } else {
      // Base keeps leaving page; incoming previous page swings -180deg -> 0deg from the spine
      this.renderRightSheet(this.rightBaseEl, prevIndex, true);
      this.renderRightSheet(this.leafFrontContentEl, targetIndex, false);
      this.animateTurnFromAngle(-180, 0, durationMs, "prev", targetIndex, false);
    }
  }

  public stepPage(delta: 1 | -1): void {
    const total = PARTICIPATION_CERTIFICATES.length;
    if (total <= 1 || this.isDisposed) return;

    this.cancelTurnAnimation();
    const nextIndex = (this.activeIndex + delta + total) % total;
    const direction: TurnDirection = delta > 0 ? "next" : "prev";
    this.startSinglePageTurn(nextIndex, direction, FULL_TURN_DURATION_MS);
  }

  public goToPage(targetIndex: number): void {
    const total = PARTICIPATION_CERTIFICATES.length;
    if (total === 0 || this.isDisposed) return;

    const clamped = ((targetIndex % total) + total) % total;
    if (clamped === this.activeIndex && !this.isTurnAnimating && !this.activeDrag) return;

    this.cancelTurnAnimation();

    const diff = clamped - this.activeIndex;
    if (diff === 0) return;

    const direction: TurnDirection = diff > 0 ? "next" : "prev";
    const step = diff > 0 ? 1 : -1;
    const steps: number[] = [];

    for (let cursor = this.activeIndex + step; ; cursor += step) {
      steps.push(cursor);
      if (cursor === clamped) break;
    }

    const first = steps.shift()!;
    this.queuedSteps = steps;
    const firstDuration = steps.length === 0 ? FULL_TURN_DURATION_MS : CASCADE_STEP_DURATION_MS;
    this.startSinglePageTurn(first, direction, firstDuration);
  }

  private buildLightboxShell(): void {
    if (!this.lightboxRoot) return;

    const backdrop = document.createElement("div");
    backdrop.id = "event-lightbox-modal";
    backdrop.className = "tw-lightbox-backdrop";
    backdrop.setAttribute("data-lenis-prevent", "");
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-hidden", "true");
    backdrop.setAttribute("aria-labelledby", "tw-lightbox-title");

    backdrop.innerHTML = `
      <div class="tw-lightbox-dialog" data-lenis-prevent>
        <div class="tw-lightbox-header">
          <div class="tw-lightbox-header-meta">
            <span class="tw-lightbox-badge" id="tw-lightbox-badge"></span>
            <span class="tw-lightbox-date" id="tw-lightbox-date"></span>
          </div>
          <button
            type="button"
            class="tw-lightbox-close"
            id="tw-lightbox-close"
            aria-label="Close certificate lightbox"
          >
            [ &times; ]
          </button>
        </div>

        <div class="tw-lightbox-mat">
          <div class="tw-lightbox-frame" id="tw-lightbox-frame"></div>
        </div>

        <div class="tw-lightbox-footer">
          <div class="tw-lightbox-copy">
            <h3 class="tw-lightbox-title" id="tw-lightbox-title"></h3>
            <p class="tw-lightbox-event" id="tw-lightbox-event"></p>
          </div>
          <button type="button" class="tw-lightbox-dismiss-btn" id="tw-lightbox-dismiss">
            CLOSE VIEW
          </button>
        </div>
      </div>
    `;

    backdrop.addEventListener("click", (e: MouseEvent) => {
      if (e.target === backdrop) {
        this.closeLightbox();
      }
    });

    backdrop.querySelector("#tw-lightbox-close")?.addEventListener("click", () => {
      this.closeLightbox();
    });
    backdrop.querySelector("#tw-lightbox-dismiss")?.addEventListener("click", () => {
      this.closeLightbox();
    });

    this.lightboxRoot.innerHTML = "";
    this.lightboxRoot.appendChild(backdrop);

    this.backdropEl = backdrop;
    this.modalEl = backdrop.querySelector<HTMLElement>(".tw-lightbox-dialog");
  }

  public openLightbox(cert: ParticipationCertificate, triggerEl?: HTMLElement | null): void {
    if (this.isDisposed || !this.backdropEl || !this.modalEl) return;

    this.lightboxSpec = cert;
    this.lastFocusEl = triggerEl ?? null;

    const badgeEl = this.modalEl.querySelector<HTMLElement>("#tw-lightbox-badge");
    const dateEl = this.modalEl.querySelector<HTMLElement>("#tw-lightbox-date");
    const frameEl = this.modalEl.querySelector<HTMLElement>("#tw-lightbox-frame");
    const titleEl = this.modalEl.querySelector<HTMLElement>("#tw-lightbox-title");
    const eventEl = this.modalEl.querySelector<HTMLElement>("#tw-lightbox-event");

    if (badgeEl) badgeEl.textContent = cert.indexLabel;
    if (dateEl) dateEl.textContent = cert.date;
    if (titleEl) titleEl.textContent = cert.title;
    if (eventEl) eventEl.textContent = cert.event;

    if (frameEl) {
      frameEl.innerHTML = "";
      const host = document.createElement("div");
      host.className = "tw-gallery-media-host";
      frameEl.appendChild(host);
      this.mountCertificateVisual(host, cert, true);
    }

    this.backdropEl.setAttribute("aria-hidden", "false");
    document.body.classList.add("event-lightbox-open");
    requestAnimationFrame(() => {
      this.backdropEl?.classList.add("is-open");
      const closeBtn = this.modalEl?.querySelector<HTMLButtonElement>("#tw-lightbox-close");
      closeBtn?.focus({ preventScroll: true });
    });
  }

  public closeLightbox(): void {
    if (!this.backdropEl) return;
    this.lightboxSpec = null;
    this.backdropEl.classList.remove("is-open");
    this.backdropEl.setAttribute("aria-hidden", "true");
    document.body.classList.remove("event-lightbox-open");

    if (this.lastFocusEl && document.contains(this.lastFocusEl)) {
      this.lastFocusEl.focus({ preventScroll: true });
    }
    this.lastFocusEl = null;
  }

  public reset(): void {
    this.closeLightbox();
    this.cancelTurnAnimation();
    this.clearManualOpen();
    this.scrollCoverProgress = 0;
    this.activeIndex = 0;
    this.activeDrag = null;
    this.pointerDown = false;
    this.isDraggingTurn = false;
    this.syncBookChrome(0);
    this.renderRightSheet(this.rightBaseEl, 0, true);
    this.applyEffectiveCoverState();
  }

  public dispose(): void {
    this.isDisposed = true;
    this.stopSectionObserver?.();
    this.stopSectionObserver = null;
    this.closeLightbox();
    this.cancelTurnAnimation();
    if (this.coverTweenRaf) {
      cancelAnimationFrame(this.coverTweenRaf);
      this.coverTweenRaf = 0;
    }
    this.resizeThrottle.cancel();
    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("pointermove", this.handleWindowPointerMove);
    window.removeEventListener("pointerup", this.handleWindowPointerUp);
    window.removeEventListener("pointercancel", this.handleWindowPointerUp);
  }
}
