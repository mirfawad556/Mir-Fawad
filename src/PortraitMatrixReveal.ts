import {
  createRafThrottle,
  getTargetPixelRatio,
  isMobileViewport,
  observeSectionVisibility,
  prefersReducedMotion,
} from "./viewportPerf";

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Deterministic spatial hash used ONLY once when baking the offscreen dot canvas.
 */
function hashCell(col: number, row: number, seed: number): number {
  const n = Math.sin(col * 12.9898 + row * 78.233 + seed * 0.67) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Drives the 60fps, bidirectional, scroll-scrubbed top-to-bottom pixelated matrix
 * reveal for `#portrait-identity`. Bakes the static dot grid to an offscreen
 * canvas once on init/resize and composites only the narrow active frontier slice
 * via `drawImage()` during scroll (zero per-frame math loops or layout reads).
 */
export class PortraitMatrixReveal {
  private readonly sectionEl: HTMLElement | null;
  private readonly frameEl: HTMLElement | null;
  private readonly imgEl: HTMLImageElement | null;
  private readonly canvasEl: HTMLCanvasElement | null;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly dotCacheCanvas: HTMLCanvasElement;
  private readonly dotCacheCtx: CanvasRenderingContext2D | null;

  private width = 0;
  private height = 0;
  private dpr = 1;
  private cachedRowCount = 0;
  private scrollProgress = 0;
  private lastSnappedRow = -1;
  private isVisible = false;
  private isDisposed = false;
  private rafId = 0;
  private resizeObserver: ResizeObserver | null = null;
  private stopVisibilityObserve: (() => void) | null = null;
  private readonly resizeThrottle = createRafThrottle(() => {
    this.measureFrame();
    this.scheduleDraw();
  });

  private readonly handleWindowResize = (): void => {
    this.resizeThrottle.run();
  };

  constructor() {
    this.sectionEl = document.getElementById("portrait-identity");
    this.frameEl = this.sectionEl?.querySelector<HTMLElement>(".portrait-frame") ?? null;
    this.imgEl = this.sectionEl?.querySelector<HTMLImageElement>(".portrait-img") ?? null;
    this.canvasEl =
      this.sectionEl?.querySelector<HTMLCanvasElement>("#portrait-matrix-canvas") ?? null;
    this.ctx = this.canvasEl?.getContext("2d", { alpha: true }) ?? null;

    this.dotCacheCanvas = document.createElement("canvas");
    this.dotCacheCtx = this.dotCacheCanvas.getContext("2d", { alpha: true });

    this.measureFrame();

    if (typeof ResizeObserver !== "undefined" && this.frameEl) {
      this.resizeObserver = new ResizeObserver(() => {
        this.resizeThrottle.run();
      });
      this.resizeObserver.observe(this.frameEl);
    }
    window.addEventListener("resize", this.handleWindowResize, { passive: true });

    this.stopVisibilityObserve = observeSectionVisibility(
      this.sectionEl,
      (visible) => {
        this.isVisible = visible;
        if (!visible) {
          if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = 0;
          }
          if (this.imgEl) {
            this.imgEl.style.willChange = "auto";
          }
        } else {
          this.scheduleDraw();
        }
      },
      "120px 0px"
    );

    this.applyClipAndRedraw();
  }

  private getRowCount(): number {
    return isMobileViewport() ? 24 : 40;
  }

  private measureFrame(): void {
    if (!this.frameEl || !this.canvasEl) return;
    const rect = this.frameEl.getBoundingClientRect();
    const nextW = Math.max(1, Math.round(rect.width || this.frameEl.clientWidth || 320));
    const nextH = Math.max(1, Math.round(rect.height || (nextW * 1024) / 719));
    const nextDpr = getTargetPixelRatio();
    const nextRows = this.getRowCount();

    if (
      nextW === this.width &&
      nextH === this.height &&
      nextDpr === this.dpr &&
      nextRows === this.cachedRowCount
    ) {
      return;
    }

    this.width = nextW;
    this.height = nextH;
    this.dpr = nextDpr;
    this.cachedRowCount = nextRows;
    this.lastSnappedRow = -1;

    const scaledW = Math.round(nextW * nextDpr);
    const scaledH = Math.round(nextH * nextDpr);
    this.canvasEl.width = scaledW;
    this.canvasEl.height = scaledH;

    this.bakeStaticDotCache(nextW, nextH, nextDpr, nextRows);
  }

  /**
   * Pre-renders the emerald dot matrix once into an offscreen canvas so scroll frames
   * only blit a narrow slice with `drawImage()`.
   */
  private bakeStaticDotCache(w: number, h: number, dpr: number, rowCount: number): void {
    const cacheCtx = this.dotCacheCtx;
    if (!cacheCtx) return;

    this.dotCacheCanvas.width = Math.round(w * dpr);
    this.dotCacheCanvas.height = Math.round(h * dpr);
    cacheCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cacheCtx.clearRect(0, 0, w, h);

    const lowDensity = isMobileViewport();
    const cellSize = lowDensity ? 13 : 9;
    const cols = Math.ceil(w / cellSize);
    const rowHeight = h / rowCount;

    for (let r = 0; r < rowCount; r++) {
      const y = r * rowHeight;
      for (let c = 0; c < cols; c++) {
        const rnd = hashCell(c, r, 7);
        if (rnd > 0.56) continue;

        const x = c * cellSize;
        const nx = (x / w - 0.5) * 2;
        if (Math.abs(nx) > 0.94 && hashCell(c + 3, r, 1) > 0.35) continue;

        const brightSeed = hashCell(c + 17, r + 31, 13);
        const alpha = 0.28 + brightSeed * 0.56;
        if (brightSeed > 0.82) {
          cacheCtx.fillStyle = `rgba(236, 253, 245, ${alpha.toFixed(2)})`;
        } else if (brightSeed > 0.42) {
          cacheCtx.fillStyle = `rgba(110, 231, 183, ${alpha.toFixed(2)})`;
        } else {
          cacheCtx.fillStyle = `rgba(16, 185, 129, ${alpha.toFixed(2)})`;
        }

        const dotSize = cellSize * 0.56;
        cacheCtx.fillRect(x + (cellSize - dotSize) * 0.5, y + (rowHeight - dotSize) * 0.5, dotSize, dotSize);
      }
    }
  }

  public setScrollProgress(rawProgress: number): void {
    if (prefersReducedMotion()) {
      this.scrollProgress = 1;
      this.lastSnappedRow = this.cachedRowCount;
      if (this.imgEl) {
        this.imgEl.style.clipPath = "inset(0 0 0% 0)";
        this.imgEl.style.willChange = "auto";
      }
      this.ctx?.clearRect(0, 0, this.width, this.height);
      return;
    }

    const next = clamp(rawProgress, 0, 1);
    const rowCount = this.cachedRowCount || this.getRowCount();
    const snapped = next >= 0.994 ? rowCount : next <= 0.004 ? 0 : Math.floor(next * rowCount);
    if (snapped === this.lastSnappedRow && next === this.scrollProgress) return;

    this.scrollProgress = next;
    if (snapped === this.lastSnappedRow) return;
    this.scheduleDraw();
  }

  private scheduleDraw(): void {
    if (this.isDisposed || !this.isVisible || this.rafId) return;
    this.rafId = requestAnimationFrame(() => {
      this.rafId = 0;
      this.applyClipAndRedraw();
    });
  }

  private applyClipAndRedraw(): void {
    const p = prefersReducedMotion() ? 1 : this.scrollProgress;
    const rowCount = this.cachedRowCount || this.getRowCount();
    const snappedRows = p >= 0.994 ? rowCount : p <= 0.004 ? 0 : Math.floor(p * rowCount);
    this.lastSnappedRow = snappedRows;

    const revealedPct = (snappedRows / rowCount) * 100;
    const bottomInsetPct = Math.max(0, 100 - revealedPct);
    const isActivelyScrubbing = p > 0.004 && p < 0.994;

    if (this.imgEl) {
      this.imgEl.style.willChange = isActivelyScrubbing ? "clip-path" : "auto";
      this.imgEl.style.clipPath =
        snappedRows >= rowCount
          ? "inset(0 0 0% 0)"
          : snappedRows <= 0
            ? "inset(0 0 100% 0)"
            : `inset(0 0 ${bottomInsetPct.toFixed(2)}% 0)`;
    }

    const ctx = this.ctx;
    if (!ctx || this.width <= 0 || this.height <= 0) return;

    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);

    if (!isActivelyScrubbing) {
      return;
    }

    // Blit only the narrow active frontier band from the pre-baked offscreen canvas
    const rowHeight = this.height / rowCount;
    const bandTopCss = Math.max(0, (snappedRows - 1) * rowHeight);
    const bandHeightCss = Math.min(this.height - bandTopCss, rowHeight * (isMobileViewport() ? 4 : 5));
    if (bandHeightCss <= 0) return;

    const srcY = Math.round(bandTopCss * this.dpr);
    const srcH = Math.max(1, Math.round(bandHeightCss * this.dpr));
    ctx.drawImage(
      this.dotCacheCanvas,
      0,
      srcY,
      this.dotCacheCanvas.width,
      srcH,
      0,
      bandTopCss,
      this.width,
      bandHeightCss
    );

    const frontierY = (snappedRows / rowCount) * this.height;
    ctx.fillStyle = "rgba(167, 243, 208, 0.42)";
    ctx.fillRect(this.width * 0.08, Math.max(0, frontierY - 1), this.width * 0.84, 1.5);
  }

  public dispose(): void {
    this.isDisposed = true;
    this.resizeThrottle.cancel();
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.stopVisibilityObserve?.();
    this.stopVisibilityObserve = null;
    window.removeEventListener("resize", this.handleWindowResize);
  }
}
