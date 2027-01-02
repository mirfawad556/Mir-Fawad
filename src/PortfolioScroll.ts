import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { mountCardSchematics } from "./CardSchematics";
import { ProjectDossierController } from "./ProjectDossiers";
import { CredentialsVaultController } from "./CredentialsVault";
import { ParticipationDeckController } from "./ParticipationDeck";
import { PortraitMatrixReveal } from "./PortraitMatrixReveal";
import {
  CardDeckPixelAssembler,
  HeroPixelAssembler,
  SectionHeadingPixelAssembler,
  snappyImpactEase,
} from "./HeroPixelAssembler";
import { isMobileViewport, observeSectionVisibility, prefersReducedMotion } from "./viewportPerf";

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.config({ ignoreMobileResize: true });

export interface ScrollState {
  scrollNormalized: number;
  heroPresence: number;
  scrollAngle: number;
}

interface CardLayoutSlot {
  startX: number;
  startY: number;
  slotWidth: number;
  slotHeight: number;
}

interface SchematicFrame {
  x: number;
  y: number;
  width: number;
  height: number;
}

const FAN_ANGLES = [-4, 2, -2, 4] as const;
const FAN_SHIFT_X = [0, 7, -5, 11] as const;
const FAN_SHIFT_Y = [0, 6, 12, 18] as const;

function getOffsetInAncestor(
  el: HTMLElement,
  ancestor: HTMLElement
): { x: number; y: number } {
  let x = 0;
  let y = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== ancestor && ancestor.contains(cur)) {
    x += cur.offsetLeft;
    y += cur.offsetTop;
    cur = cur.offsetParent as HTMLElement | null;
  }
  return { x, y };
}

function solveEase(x1: number, y1: number, x2: number, y2: number, t: number): number {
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
  u = Math.max(0, Math.min(1, u));
  return ((ay * u + by) * u + cy) * u;
}

// Smooth deceleration curve cubic-bezier(0.22, 1, 0.36, 1)
function smoothDecelEase(t: number): number {
  return solveEase(0.22, 1, 0.36, 1, t);
}

/**
 * Coordinates pure native browser scrolling with GSAP ScrollTrigger timelines
 * (Hero Z-space pixel-binding + 3D depth-eruption, Section 02 word-by-word Z-space
 * heading crystallization), and the purely scroll-scrubbed downward dealing of the
 * top-right portrait deck with GPU-only clip-path & transform morphing.
 */
export class PortfolioScrollController {
  public readonly state: ScrollState = {
    scrollNormalized: 0,
    heroPresence: 1,
    scrollAngle: 0,
  };

  private readonly pixelAssembler: HeroPixelAssembler;
  private readonly secHeadingAssembler: SectionHeadingPixelAssembler;
  private readonly sec03HeadingAssembler: SectionHeadingPixelAssembler;
  private readonly sec04HeadingAssembler: SectionHeadingPixelAssembler;
  private readonly cardPixelAssembler: CardDeckPixelAssembler;
  private readonly dossierController: ProjectDossierController;
  private readonly credentialsVault: CredentialsVaultController;
  private readonly participationDeck: ParticipationDeckController;
  private readonly portraitReveal: PortraitMatrixReveal;
  private readonly portfolioMain: HTMLElement | null;
  private readonly siteHud: HTMLElement | null;
  private readonly portraitSection: HTMLElement | null;
  private readonly bentoSection: HTMLElement | null;
  private readonly bentoArena: HTMLElement | null;
  private readonly bentoGrid: HTMLElement | null;
  private readonly deckDock: HTMLElement | null;
  private readonly bentoRows: HTMLElement[];
  private readonly bentoCards: HTMLElement[];
  private readonly heroBadge: HTMLElement | null;
  private readonly heroButtons: HTMLElement[];
  private readonly heroTelemetry: HTMLElement | null;

  private heroRevealTl: gsap.core.Timeline | null = null;
  private dealTl: gsap.core.Timeline | null = null;
  private sec03OrbitTl: gsap.core.Timeline | null = null;
  private sec04BookTl: gsap.core.Timeline | null = null;
  private sec03OrbitProxy = { z: -480, scale: 0.65, opacity: 0, spinDeg: 0 };
  private sec04BookProxy = { open: 0 };
  private deckScrubTrigger: ScrollTrigger | null = null;
  private mobileCardObserver: IntersectionObserver | null = null;
  private stopPortraitObserve: (() => void) | null = null;
  private stopSec02Observe: (() => void) | null = null;
  private triggers: ScrollTrigger[] = [];
  private shockwaveTimers: number[] = [];
  private cardAssembled: boolean[] = [];
  private cachedCardRects: DOMRect[] = [];
  private cachedCardRectsDirty = true;
  private isPortfolioActive = false;
  private resizeTimer: number | null = null;

  private readonly markCardRectsDirty = (): void => {
    this.cachedCardRectsDirty = true;
  };

  constructor() {
    this.portfolioMain = document.getElementById("portfolio-main");
    this.siteHud = document.getElementById("site-hud");
    this.portraitSection = document.getElementById("portrait-identity");
    this.bentoSection = document.getElementById("projects-bento");
    this.bentoArena = document.getElementById("bento-arena");
    this.bentoGrid = document.getElementById("bento-grid");
    this.deckDock = document.getElementById("deck-dock");
    this.bentoRows = Array.from(document.querySelectorAll<HTMLElement>(".bento-row"));
    this.bentoCards = Array.from(document.querySelectorAll<HTMLElement>(".bento-card"));
    this.cardAssembled = this.bentoCards.map(() => false);
    this.heroBadge = document.querySelector<HTMLElement>(".status-badge");
    this.heroButtons = Array.from(document.querySelectorAll<HTMLElement>(".glass-btn"));
    this.heroTelemetry = document.querySelector<HTMLElement>(".hero-telemetry");

    this.pixelAssembler = new HeroPixelAssembler();
    this.secHeadingAssembler = new SectionHeadingPixelAssembler(
      "sec02-pixel-canvas",
      "#projects-bento .section-title"
    );
    this.sec03HeadingAssembler = new SectionHeadingPixelAssembler(
      "sec03-pixel-canvas",
      "#credentials-title"
    );
    this.sec04HeadingAssembler = new SectionHeadingPixelAssembler(
      "sec04-pixel-canvas",
      "#events-title"
    );
    mountCardSchematics(this.bentoCards);
    this.cardPixelAssembler = new CardDeckPixelAssembler(this.bentoCards);
    this.dossierController = new ProjectDossierController(this.bentoGrid);
    this.credentialsVault = new CredentialsVaultController();
    this.participationDeck = new ParticipationDeckController();
    this.portraitReveal = new PortraitMatrixReveal();
    this.dossierController.setOnStateChange(() => {
      if (isMobileViewport() && this.isPortfolioActive) {
        window.requestAnimationFrame(() => {
          ScrollTrigger.refresh();
        });
      }
    });

    this.stopPortraitObserve = observeSectionVisibility(
      this.portraitSection,
      (visible) => {
        this.portraitSection?.classList.toggle("is-sec-paused", !visible);
      },
      "100px 0px"
    );

    this.stopSec02Observe = observeSectionVisibility(
      this.bentoSection,
      (visible) => {
        this.bentoSection?.classList.toggle("is-sec-paused", !visible);
      },
      "120px 0px"
    );

    window.addEventListener("scroll", this.markCardRectsDirty, { passive: true });
    window.addEventListener("resize", this.markCardRectsDirty, { passive: true });

    this.setupCardInteractions();
    this.setupResponsiveRebuild();
    this.resetInitialStates();
  }

  private setupCardInteractions(): void {
    const grid = this.bentoGrid;
    if (!grid) return;

    let pendingPointerX = 0;
    let pendingPointerY = 0;
    let pointerRafId = 0;

    grid.addEventListener(
      "pointermove",
      (e: PointerEvent) => {
        if (e.pointerType === "touch" || isMobileViewport()) return;
        pendingPointerX = e.clientX;
        pendingPointerY = e.clientY;
        if (pointerRafId) return;
        pointerRafId = requestAnimationFrame(() => {
          pointerRafId = 0;
          if (this.cachedCardRectsDirty || this.cachedCardRects.length !== this.bentoCards.length) {
            this.cachedCardRects = this.bentoCards.map((card) => card.getBoundingClientRect());
            this.cachedCardRectsDirty = false;
          }
          for (let i = 0; i < this.bentoCards.length; i++) {
            const card = this.bentoCards[i];
            const rect = this.cachedCardRects[i];
            card.style.setProperty("--mouse-x", `${(pendingPointerX - rect.left).toFixed(1)}px`);
            card.style.setProperty("--mouse-y", `${(pendingPointerY - rect.top).toFixed(1)}px`);
          }
        });
      },
      { passive: true }
    );

    grid.addEventListener("pointerleave", () => {
      if (pointerRafId) {
        cancelAnimationFrame(pointerRafId);
        pointerRafId = 0;
      }
      for (const card of this.bentoCards) {
        card.style.setProperty("--mouse-x", "-999px");
        card.style.setProperty("--mouse-y", "-999px");
      }
    });

    this.bentoCards.forEach((card) => {
      const cardId = Number(card.dataset.cardId || "0");
      card.addEventListener("click", (e) => {
        e.stopPropagation();
        if (!this.isPortfolioActive || !cardId) return;
        if (!isMobileViewport() && card.clientWidth < 255) return;
        this.dossierController.toggleCard(cardId);
      });
    });
  }

  private setupResponsiveRebuild(): void {
    const refreshLayout = () => {
      if (!this.isPortfolioActive) return;
      this.cachedCardRectsDirty = true;
      this.buildDeckScrollTrigger();
      ScrollTrigger.refresh();
    };

    const mm = gsap.matchMedia();
    mm.add("(max-width: 767px)", refreshLayout);
    mm.add("(min-width: 768px)", refreshLayout);

    const scheduleRefresh = () => {
      if (!this.isPortfolioActive) return;
      if (this.resizeTimer !== null) {
        window.clearTimeout(this.resizeTimer);
      }
      this.resizeTimer = window.setTimeout(refreshLayout, 110);
    };

    window.addEventListener("resize", scheduleRefresh, { passive: true });
    window.addEventListener("orientationchange", scheduleRefresh, { passive: true });
  }

  private computeLayoutGeometry(): {
    deckWidth: number;
    deckHeight: number;
    slots: CardLayoutSlot[];
    coverSchematic: SchematicFrame;
    dealtSchematic: SchematicFrame;
  } {
    const arena = this.bentoArena;
    const arenaWidth = arena?.clientWidth ?? Math.max(320, window.innerWidth - 40);
    const isMobile = window.innerWidth < 768;

    const deckWidth = isMobile ? 224 : 236;
    const deckHeight = isMobile ? 304 : 318;

    const dockPos =
      arena && this.deckDock
        ? getOffsetInAncestor(this.deckDock, arena)
        : {
            x: isMobile
              ? Math.max(0, (arenaWidth - deckWidth) * 0.5)
              : Math.max(0, arenaWidth - deckWidth),
            y: isMobile ? 160 : 28,
          };

    const firstSlotEl = this.bentoCards[0]?.parentElement as HTMLElement | null;
    const fallbackWidth = isMobile
      ? Math.min(460, arenaWidth)
      : Math.max(320, Math.round((arenaWidth - 110) * 0.5));
    const slotWidth = firstSlotEl?.clientWidth || fallbackWidth;
    const slotHeight = isMobile
      ? arenaWidth < 340
        ? 446
        : 426
      : slotWidth < 460
        ? 320
        : 306;

    const slots: CardLayoutSlot[] = this.bentoCards.map((card, i) => {
      const slotEl = card.parentElement as HTMLElement | null;
      if (slotEl) {
        slotEl.style.height = `${slotHeight}px`;
      }
      const slotPos =
        arena && slotEl ? getOffsetInAncestor(slotEl, arena) : { x: 0, y: 360 + i * 400 };

      return {
        startX: dockPos.x + FAN_SHIFT_X[i] - slotPos.x,
        startY: dockPos.y + FAN_SHIFT_Y[i] - slotPos.y,
        slotWidth: slotEl?.clientWidth || slotWidth,
        slotHeight,
      };
    });

    // Stage inner dimensions matching CSS padding & header bar height
    const padX = isMobile ? 40 : 56;
    const padHeaderY = isMobile ? 82 : 92;
    const coverStageW = deckWidth - padX;
    const dealtStageW = slotWidth - padX;
    const dealtStageH = slotHeight - padHeaderY;

    const coverSchematic: SchematicFrame = isMobile
      ? { x: 0, y: 4, width: coverStageW, height: 134 }
      : { x: 0, y: 4, width: coverStageW, height: 146 };

    const desktopSplitX = Math.round(dealtStageW * 0.6);
    const dealtSchematic: SchematicFrame = isMobile
      ? { x: 0, y: 184, width: dealtStageW, height: Math.max(146, dealtStageH - 184) }
      : { x: desktopSplitX, y: 0, width: dealtStageW - desktopSplitX, height: dealtStageH };

    return {
      deckWidth,
      deckHeight,
      slots,
      coverSchematic,
      dealtSchematic,
    };
  }

  private applyStackedDeckPose(): void {
    if (this.bentoCards.length === 0) return;

    if (isMobileViewport()) {
      this.bentoCards.forEach((card) => {
        const slotEl = card.parentElement as HTMLElement | null;
        if (slotEl) {
          slotEl.style.height = "";
        }
        gsap.set(card, { clearProps: "transform,width,height,rotation,scale,zIndex,clipPath,willChange" });
        card.classList.add("is-blueprint-live");

        const coverMeta = card.querySelector<HTMLElement>(".bento-cover-meta");
        if (coverMeta) {
          gsap.set(coverMeta, { clearProps: "all" });
        }
        const schematic = card.querySelector<HTMLElement>(".bento-schematic");
        if (schematic) {
          gsap.set(schematic, { clearProps: "all" });
        }
      });

      this.cardAssembled = this.bentoCards.map(() => true);
      this.cardPixelAssembler.revealAllImmediate();
      return;
    }

    const { deckWidth, slots, coverSchematic, dealtSchematic } =
      this.computeLayoutGeometry();

    const coverScale = Math.min(
      coverSchematic.width / Math.max(1, dealtSchematic.width),
      coverSchematic.height / Math.max(1, dealtSchematic.height)
    );
    const coverOffsetX = Math.max(
      0,
      (coverSchematic.width - dealtSchematic.width * coverScale) * 0.5
    );

    this.bentoCards.forEach((card, i) => {
      const slot = slots[i];
      const rightCropPx = Math.max(0, slot.slotWidth - deckWidth);
      card.classList.remove("is-blueprint-live");
      gsap.set(card, {
        x: slot.startX,
        y: slot.startY,
        rotation: FAN_ANGLES[i],
        scale: 1,
        clipPath: `inset(0px ${rightCropPx.toFixed(1)}px 0px 0px round 18px)`,
        force3D: true,
        zIndex: 20 + (this.bentoCards.length - i),
      });

      const coverMeta = card.querySelector<HTMLElement>(".bento-cover-meta");
      if (coverMeta) {
        gsap.set(coverMeta, { opacity: 1, y: 0, force3D: true });
      }

      const schematic = card.querySelector<HTMLElement>(".bento-schematic");
      if (schematic) {
        gsap.set(schematic, {
          x: coverSchematic.x + coverOffsetX,
          y: coverSchematic.y,
          width: dealtSchematic.width,
          height: dealtSchematic.height,
          scale: coverScale,
          opacity: 0.92,
          force3D: true,
        });
      }
    });

    this.cardAssembled = this.bentoCards.map(() => false);
    this.cardPixelAssembler.prepareAllHidden();
  }

  private setupMobileSection02Reveal(): void {
    this.mobileCardObserver?.disconnect();
    this.mobileCardObserver = null;

    if (typeof IntersectionObserver === "undefined") {
      this.bentoRows.forEach((row) => row.classList.add("is-mobile-card-visible"));
      return;
    }

    this.bentoRows.forEach((row) => {
      const rect = row.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.94 && rect.bottom > 0) {
        row.classList.add("is-mobile-card-visible");
      } else {
        row.classList.remove("is-mobile-card-visible");
      }
    });

    this.mobileCardObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).classList.add("is-mobile-card-visible");
          }
        }
      },
      { rootMargin: "0px 0px -6% 0px", threshold: 0.1 }
    );

    this.bentoRows.forEach((row) => this.mobileCardObserver?.observe(row));
  }

  private buildDeckScrollTrigger(): void {
    if (this.bentoCards.length === 0) return;

    this.deckScrubTrigger?.kill();
    this.deckScrubTrigger = null;
    this.dealTl?.kill();
    this.dealTl = null;
    this.mobileCardObserver?.disconnect();
    this.mobileCardObserver = null;

    this.applyStackedDeckPose();

    if (isMobileViewport()) {
      this.setupMobileSection02Reveal();
      return;
    }

    this.bentoRows.forEach((row) => row.classList.remove("is-mobile-card-visible"));

    const { dealtSchematic } = this.computeLayoutGeometry();
    const duration = 1.0;
    const stagger = 0.16;

    const tl = gsap.timeline({
      onUpdate: () => {
        const t = tl.time();
        for (let i = 0; i < this.bentoCards.length; i++) {
          const card = this.bentoCards[i];
          const cardId = Number(card.dataset.cardId || "0");
          const startAt = i * stagger;
          // Trigger Z-space pixel text assembly early (~60% of travel) right after 55% sharpen
          const settleAt = startAt + duration * 0.58;
          const hideBelow = startAt + duration * 0.46;

          if (t >= settleAt && !this.cardAssembled[i]) {
            this.cardAssembled[i] = true;
            card.classList.add("is-blueprint-live");
            this.cardPixelAssembler.startCardAssembly(i);
          } else if (t < hideBelow && this.cardAssembled[i]) {
            this.cardAssembled[i] = false;
            card.classList.remove("is-blueprint-live");
            this.cardPixelAssembler.prepareCardHidden(i);
            if (cardId && this.dossierController.getActiveCardId() === cardId) {
              this.dossierController.setActiveCardId(null);
            }
          }
        }
      },
    });

    this.bentoCards.forEach((card, i) => {
      const startAt = i * stagger;
      const coverMeta = card.querySelector<HTMLElement>(".bento-cover-meta");
      const schematic = card.querySelector<HTMLElement>(".bento-schematic");

      // GPU-accelerated translate3d trajectory into resting slot (0, 0)
      tl.to(
        card,
        {
          x: 0,
          y: 0,
          rotation: 0,
          force3D: true,
          duration,
          ease: smoothDecelEase,
        },
        startAt
      );

      // Pure GPU clip-path reveal (replaces layout-thrashing width/height animation!)
      tl.to(
        card,
        {
          clipPath: "inset(0px 0px 0px 0px round 18px)",
          duration: duration * 0.52,
          ease: smoothDecelEase,
        },
        startAt
      );

      // Fade cover watermark & scroll hint cleanly as card exits deck
      if (coverMeta) {
        tl.to(
          coverMeta,
          {
            opacity: 0,
            y: 8,
            force3D: true,
            duration: duration * 0.34,
            ease: "power2.out",
          },
          startAt
        );
      }

      // GPU-only transform dock of fixed-size schematic (zero border/bg repaint during scroll)
      if (schematic) {
        tl.to(
          schematic,
          {
            x: dealtSchematic.x,
            y: dealtSchematic.y,
            scale: 1,
            opacity: 1,
            force3D: true,
            duration: duration * 0.54,
            ease: smoothDecelEase,
          },
          startAt + duration * 0.04
        );
      }

      // Pure GPU scale recoil & snap
      tl.to(
        card,
        {
          scale: 0.94,
          force3D: true,
          duration: duration * 0.18,
          ease: "power2.out",
        },
        startAt
      ).to(
        card,
        {
          scale: 1,
          force3D: true,
          duration: duration * 0.37,
          ease: smoothDecelEase,
        },
        startAt + duration * 0.18
      );
    });

    this.dealTl = tl;

    const setCardsWillChange = (active: boolean) => {
      const value = active ? "transform, clip-path" : "auto";
      for (const card of this.bentoCards) {
        card.style.willChange = value;
      }
    };

    this.deckScrubTrigger = ScrollTrigger.create({
      trigger: "#bento-arena",
      start: "top 64%",
      end: "bottom 92%",
      animation: tl,
      scrub: 0.25,
      onToggle: (self) => setCardsWillChange(self.isActive),
      onLeaveBack: () => {
        setCardsWillChange(false);
        this.dossierController.setActiveCardId(null);
        for (let i = 0; i < this.cardAssembled.length; i++) {
          if (this.cardAssembled[i]) {
            this.cardAssembled[i] = false;
            this.bentoCards[i]?.classList.remove("is-blueprint-live");
            this.cardPixelAssembler.prepareCardHidden(i);
          }
        }
      },
    });
  }

  private getEruptionContainers(): HTMLElement[] {
    const items: HTMLElement[] = [];
    if (this.heroBadge) items.push(this.heroBadge);
    items.push(...this.heroButtons);
    return items;
  }

  private clearShockwaves(): void {
    for (const id of this.shockwaveTimers) {
      window.clearTimeout(id);
    }
    this.shockwaveTimers = [];
    for (const el of this.getEruptionContainers()) {
      el.classList.remove("is-shockwave");
    }
  }

  private triggerShockwave(el: HTMLElement, delayMs: number): void {
    const timer = window.setTimeout(() => {
      el.classList.remove("is-shockwave");
      void el.offsetWidth;
      el.classList.add("is-shockwave");
    }, delayMs);
    this.shockwaveTimers.push(timer);
  }

  private resetInitialStates(): void {
    this.dealTl?.kill();
    this.dealTl = null;
    this.clearShockwaves();
    this.pixelAssembler.prepareHidden();
    this.secHeadingAssembler.prepareHidden();
    this.sec03HeadingAssembler.prepareHidden();
    this.sec04HeadingAssembler.prepareHidden();
    this.sec03OrbitProxy = { z: -480, scale: 0.65, opacity: 0, spinDeg: -90 };
    this.credentialsVault.setScrollTransform(-480, 0.65, 0, -90);
    this.sec04BookProxy = { open: 0 };
    this.participationDeck.setCoverScrollProgress(0);
    this.portraitReveal.setScrollProgress(0);

    const containers = this.getEruptionContainers();
    gsap.set(containers, {
      z: -400,
      y: 90,
      rotationX: 40,
      scale: 0.7,
      opacity: 0,
      transformPerspective: 1000,
      transformOrigin: "center bottom",
    });

    if (this.heroTelemetry) {
      gsap.set(this.heroTelemetry, {
        z: -240,
        y: 36,
        rotationX: 24,
        scale: 0.88,
        opacity: 0,
        transformPerspective: 1000,
      });
    }

    this.applyStackedDeckPose();
    this.bentoRows.forEach((row) => row.classList.remove("is-mobile-card-visible"));
    this.portraitSection?.classList.remove("is-portrait-visible");
  }

  public activatePortfolio(): void {
    this.isPortfolioActive = true;
    document.documentElement.classList.remove("intro-locked");
    document.body.classList.remove("intro-locked");

    this.portfolioMain?.classList.add("is-active");
    this.portfolioMain?.setAttribute("aria-hidden", "false");
    this.siteHud?.classList.add("is-active");
    this.siteHud?.setAttribute("aria-hidden", "false");

    this.cachedCardRectsDirty = true;

    this.cleanupTriggers();
    this.resetInitialStates();

    // 1. Z-Space Pixel-Binding Text Crystallization for Section 01 (~1.05s)
    this.pixelAssembler.startAssembly();

    // 2. 3D Depth-Eruption for Badge, Glassmorphic Buttons & Telemetry
    const tl = gsap.timeline();
    if (this.heroBadge) {
      tl.to(
        this.heroBadge,
        {
          z: 0,
          y: 0,
          rotationX: 0,
          scale: 1,
          opacity: 1,
          duration: 0.68,
          ease: snappyImpactEase,
          clearProps: "transform",
        },
        0.04
      );
      this.triggerShockwave(this.heroBadge, 360);
    }

    this.heroButtons.forEach((btn, idx) => {
      const startOffset = 0.24 + idx * 0.11;
      tl.to(
        btn,
        {
          z: 0,
          y: 0,
          rotationX: 0,
          scale: 1,
          opacity: 1,
          duration: 0.68,
          ease: snappyImpactEase,
          clearProps: "transform",
        },
        startOffset
      );
      this.triggerShockwave(btn, Math.round((startOffset + 0.34) * 1000));
    });

    if (this.heroTelemetry) {
      tl.to(
        this.heroTelemetry,
        {
          z: 0,
          y: 0,
          rotationX: 0,
          scale: 1,
          opacity: 1,
          duration: 0.56,
          ease: snappyImpactEase,
          clearProps: "transform",
        },
        0.44
      );
    }

    this.heroRevealTl = tl;

    // 3. Scroll-driven depth for persistent 3D dot background
    const docTrigger = ScrollTrigger.create({
      trigger: document.body,
      start: "top top",
      end: "bottom bottom",
      scrub: true,
      onUpdate: (self) => {
        this.state.scrollNormalized = self.progress;
      },
    });
    this.triggers.push(docTrigger);

    // 4. Scroll-linked rotation & Z recession of Section 01 Neural Core
    const heroTrigger = ScrollTrigger.create({
      trigger: "#hero-section",
      start: "top top",
      end: "bottom top",
      scrub: true,
      onUpdate: (self) => {
        this.state.scrollAngle = self.progress * Math.PI * 1.35;
        this.state.heroPresence = Math.max(0, 1 - self.progress * 1.45);
      },
    });
    this.triggers.push(heroTrigger);

    // 4b. Post-Hero Portrait Section GPU Reveal + Scroll-Scrubbed Pixel Matrix Scan
    const portraitTrigger = ScrollTrigger.create({
      trigger: "#portrait-identity",
      start: "top 94%",
      onEnter: () => {
        this.portraitSection?.classList.add("is-portrait-visible");
      },
      onLeaveBack: () => {
        this.portraitSection?.classList.remove("is-portrait-visible");
      },
    });
    this.triggers.push(portraitTrigger);

    const portraitMatrixTrigger = ScrollTrigger.create({
      trigger: ".portrait-media",
      start: "top 90%",
      end: "bottom 98%",
      scrub: true,
      onUpdate: (self) => {
        this.portraitReveal.setScrollProgress(self.progress);
      },
    });
    this.triggers.push(portraitMatrixTrigger);

    // 5. Section 02 Heading Z-space word-by-word pixel crystallization trigger
    const secHeadingTrigger = ScrollTrigger.create({
      trigger: "#projects-bento",
      start: "top 80%",
      onEnter: () => {
        this.secHeadingAssembler.startAssembly();
      },
      onLeaveBack: () => {
        this.secHeadingAssembler.prepareHidden();
      },
    });
    this.triggers.push(secHeadingTrigger);

    // 6. Scroll-scrubbed card dealing from top-right portrait deck into staggered zig-zag
    this.buildDeckScrollTrigger();

    // 7. Section 03 Heading Z-space word-by-word pixel crystallization trigger
    const sec03HeadingTrigger = ScrollTrigger.create({
      trigger: "#credentials-vault",
      start: "top 82%",
      onEnter: () => {
        this.sec03HeadingAssembler.startAssembly();
      },
      onLeaveBack: () => {
        this.sec03HeadingAssembler.prepareHidden();
      },
    });
    this.triggers.push(sec03HeadingTrigger);

    // 8. Section 03 Compact Upright 3D Orbital Ring Z-space emergence, rest & exit
    this.sec03OrbitProxy = { z: -480, scale: 0.65, opacity: 0, spinDeg: -90 };
    const applySec03Orbit = () => {
      this.credentialsVault.setScrollTransform(
        this.sec03OrbitProxy.z,
        this.sec03OrbitProxy.scale,
        this.sec03OrbitProxy.opacity,
        this.sec03OrbitProxy.spinDeg
      );
    };
    applySec03Orbit();

    const sec03OrbitTl = gsap.timeline({ paused: true });
    sec03OrbitTl
      .to(
        this.sec03OrbitProxy,
        {
          z: 0,
          scale: 1,
          opacity: 1,
          spinDeg: 0,
          duration: 0.25,
          ease: "power2.out",
          onUpdate: applySec03Orbit,
        },
        0
      )
      .to(
        this.sec03OrbitProxy,
        {
          spinDeg: 0,
          duration: 0.47,
          ease: "none",
          onUpdate: applySec03Orbit,
        },
        0.25
      )
      .to(
        this.sec03OrbitProxy,
        {
          z: -320,
          scale: 0.8,
          opacity: 0.72,
          spinDeg: 90,
          duration: 0.28,
          ease: "power2.inOut",
          onUpdate: applySec03Orbit,
        },
        0.72
      );

    const sec03OrbitTrigger = ScrollTrigger.create({
      trigger: "#credentials-vault",
      start: "top 92%",
      end: "bottom top",
      scrub: 0.8,
      animation: sec03OrbitTl,
    });
    this.sec03OrbitTl = sec03OrbitTl;
    this.triggers.push(sec03OrbitTrigger);

    // 9. Section 04 Heading Z-space word-by-word pixel crystallization trigger
    const sec04HeadingTrigger = ScrollTrigger.create({
      trigger: "#events-section",
      start: "top 82%",
      onEnter: () => {
        this.sec04HeadingAssembler.startAssembly();
      },
      onLeaveBack: () => {
        this.sec04HeadingAssembler.prepareHidden();
      },
    });
    this.triggers.push(sec04HeadingTrigger);

    // 10. Section 04 Closed-to-Open 3D Hardcover ScrollTrigger
    this.sec04BookProxy = { open: 0 };
    const applySec04Cover = () => {
      this.participationDeck.setCoverScrollProgress(this.sec04BookProxy.open);
    };
    applySec04Cover();

    const sec04BookTl = gsap.timeline({ paused: true });
    sec04BookTl
      .to(
        this.sec04BookProxy,
        {
          open: 1,
          duration: 0.36,
          ease: "power2.inOut",
          onUpdate: applySec04Cover,
        },
        0
      )
      .to(
        this.sec04BookProxy,
        {
          open: 1,
          duration: 0.52,
          ease: "none",
          onUpdate: applySec04Cover,
        },
        0.36
      )
      .to(
        this.sec04BookProxy,
        {
          open: 0,
          duration: 0.12,
          ease: "power2.inOut",
          onUpdate: applySec04Cover,
        },
        0.88
      );

    const sec04BookTrigger = ScrollTrigger.create({
      trigger: "#events-book-mount",
      start: isMobileViewport() ? "top 34%" : "top 64%",
      end: "bottom 4%",
      scrub: 0.6,
      animation: sec04BookTl,
      onLeaveBack: () => {
        this.participationDeck.clearManualOpen();
      },
      onLeave: () => {
        this.participationDeck.clearManualOpen();
      },
    });
    this.sec04BookTl = sec04BookTl;
    this.triggers.push(sec04BookTrigger);

    ScrollTrigger.refresh();
  }

  public freezeForDetonate(): void {
    this.isPortfolioActive = false;
    this.dossierController.setActiveCardId(null);
    this.credentialsVault.closeModal();
    this.participationDeck.closeLightbox();
  }

  public lockForIntro(): void {
    this.isPortfolioActive = false;
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });

    document.documentElement.classList.add("intro-locked");
    document.body.classList.add("intro-locked");

    this.portfolioMain?.classList.remove("is-active");
    this.portfolioMain?.setAttribute("aria-hidden", "true");
    this.siteHud?.classList.remove("is-active");
    this.siteHud?.setAttribute("aria-hidden", "true");

    this.state.scrollNormalized = 0;
    this.state.heroPresence = 1;
    this.state.scrollAngle = 0;

    this.dossierController.setActiveCardId(null);
    this.credentialsVault.closeModal();
    this.participationDeck.reset();
    this.cleanupTriggers();
    this.resetInitialStates();
  }

  public scrollToSection(selector: string): void {
    this.pixelAssembler.revealAllImmediate();
    const target = document.querySelector<HTMLElement>(selector);
    if (!target) return;
    target.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "start",
    });
  }

  public scrollToTop(): void {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? "auto" : "smooth",
    });
  }

  private cleanupTriggers(): void {
    this.heroRevealTl?.kill();
    this.heroRevealTl = null;
    this.deckScrubTrigger?.kill();
    this.deckScrubTrigger = null;
    this.mobileCardObserver?.disconnect();
    this.mobileCardObserver = null;
    this.dealTl?.kill();
    this.dealTl = null;
    this.sec03OrbitTl?.kill();
    this.sec03OrbitTl = null;
    this.sec04BookTl?.kill();
    this.sec04BookTl = null;
    for (const t of this.triggers) {
      t.kill();
    }
    this.triggers = [];
  }

  public dispose(): void {
    if (this.resizeTimer !== null) {
      window.clearTimeout(this.resizeTimer);
    }
    window.removeEventListener("scroll", this.markCardRectsDirty);
    window.removeEventListener("resize", this.markCardRectsDirty);
    this.clearShockwaves();
    this.stopPortraitObserve?.();
    this.stopPortraitObserve = null;
    this.stopSec02Observe?.();
    this.stopSec02Observe = null;
    this.mobileCardObserver?.disconnect();
    this.mobileCardObserver = null;
    this.pixelAssembler.stop();
    this.secHeadingAssembler.stop();
    this.sec03HeadingAssembler.stop();
    this.sec04HeadingAssembler.stop();
    this.cardPixelAssembler.stopAll();
    this.dossierController.dispose();
    this.credentialsVault.dispose();
    this.participationDeck.dispose();
    this.portraitReveal.dispose();
    this.cleanupTriggers();
  }
}
