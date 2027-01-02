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
 * Deterministic spatial hash for repeatable discrete matrix cell flicker.
 */
function hashCell(col: number, row: number, tick: number): number {
  const n = Math.sin(col * 12.9898 + row * 78.233 + tick * 0.67) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Drives the 60fps, bidirectional, scroll-scrubbed top-to-bottom pixelated matrix
 * reveal for `#portrait-identity`, auto-adapting row density and DPR across
 * desktop and mobile devices.
 */
export class PortraitMatrixReveal {
  private readonly sectionEl: HTMLElement | null;
  private readonly frameEl: HTMLElement | null;
  private readonly imgEl: HTMLImageElement | null;
  private readonly canvasEl: HTMLCanvasElement | null;
  private readonly ctx: CanvasRenderingContext2D | null;

  private width = 0;
  private height = 0;
  private dpr = 1;
  private scrollProgress = 0;
  private isVisible = false;
  private isDisposed = false;
  private shimmerUntil = 0;
  private lastTickBucket = -1;
  private rafId = 0;
  private resizeObserver: ResizeObserver | null = null;
  private stopVisibilityObserve: (() => void) | null = null;
  private readonly resizeThrottle = createRafThrottle(() => {
    this.measureFrame();
    this.scheduleDraw(false);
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
        if (!visible && this.rafId) {
          cancelAnimationFrame(this.rafId);
          this.rafId = 0;
        } else if (visible) {
          this.scheduleDraw(false);
        }
      },
      "120px 0px"
    );

    this.applyClipAndRedraw(false);
  }

  private isLowDensityMode(): boolean {
    const cores = navigator.hardwareConcurrency ?? 8;
    return isMobileViewport() || cores <= 4;
  }

  private measureFrame(): void {
    if (!this.frameEl || !this.canvasEl) return;
    const rect = this.frameEl.getBoundingClientRect();
    const nextW = Math.max(1, Math.round(rect.width || this.frameEl.clientWidth || 320));
    const nextH = Math.max(1, Math.round(rect.height || (nextW * 1024) / 719));
    const nextDpr = getTargetPixelRatio();

    if (nextW === this.width && nextH === this.height && nextDpr === this.dpr) return;
    this.width = nextW;
    this.height = nextH;
    this.dpr = nextDpr;

    this.canvasEl.width = Math.round(nextW * nextDpr);
    this.canvasEl.height = Math.round(nextH * nextDpr);
  }

  public setScrollProgress(rawProgress: number): void {
    if (prefersReducedMotion()) {
      this.scrollProgress = 1;
      if (this.imgEl) {
        this.imgEl.style.clipPath = "inset(0 0 0% 0)";
        this.imgEl.style.willChange = "auto";
      }
      this.ctx?.clearRect(0, 0, this.width, this.height);
      return;
    }

    const next = clamp(rawProgress, 0, 1);
    if (Math.abs(next - this.scrollProgress) < 0.001 && next !== 0 && next !== 1) return;

    const changed = next !== this.scrollProgress;
    this.scrollProgress = next;
    if (changed && next > 0.004 && next < 0.996) {
      // Trigger brief active leading-edge scatter shimmer whenever user scrubs
      this.shimmerUntil = performance.now() + 220;
    }
    this.scheduleDraw(true);
  }

  private scheduleDraw(fromScroll: boolean): void {
    if (this.isDisposed || this.rafId) return;
    this.rafId = requestAnimationFrame((now) => {
      this.rafId = 0;
      this.renderFrame(now, fromScroll);
    });
  }

  private renderFrame(now: number, fromScroll: boolean): void {
    if (this.isDisposed) return;

    this.applyClipAndRedraw(fromScroll, now);

    // Continue light shimmer while actively scrubbing inside partial reveal & visible
    if (this.isVisible && this.scrollProgress > 0.005 && this.scrollProgress < 0.995 && now < this.shimmerUntil) {
      this.scheduleDraw(false);
    }
  }

  private applyClipAndRedraw(fromScroll: boolean, now = performance.now()): void {
    const p = prefersReducedMotion() ? 1 : this.scrollProgress;
    const lowDensity = this.isLowDensityMode();
    const rowCount = lowDensity ? 26 : 44;

    // Quantize reveal vertically into crisp discrete pixel/dot rows (zero CLS, GPU clip-path)
    const snappedRows = p >= 0.994 ? rowCount : p <= 0.004 ? 0 : Math.floor(p * rowCount);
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

    // Clear completely when locked at 0% or 100% so zero extra pixels obscure crisp portrait
    if (!isActivelyScrubbing) {
      ctx.clearRect(0, 0, this.width, this.height);
      return;
    }

    const tickBucket = Math.floor(now / (lowDensity ? 68 : 48));
    if (!fromScroll && tickBucket === this.lastTickBucket && now >= this.shimmerUntil) {
      return;
    }
    this.lastTickBucket = tickBucket;

    ctx.clearRect(0, 0, this.width, this.height);

    const cellSize = lowDensity ? 13 : 8.5;
    const cols = Math.ceil(this.width / cellSize);
    const rowHeight = this.height / rowCount;
    const frontierY = (snappedRows / rowCount) * this.height;
    const bandRows = lowDensity ? 3 : 4;
    const startRow = Math.max(0, snappedRows - 1);
    const endRow = Math.min(rowCount - 1, snappedRows + bandRows);

    for (let r = startRow; r <= endRow; r++) {
      const y = r * rowHeight;
      const distRows = r - snappedRows; // -1 = locking row, 0 = active edge, 1..3 = leading scatter
      const densityCutoff =
        distRows <= 0 ? 0.56 : distRows === 1 ? 0.42 : distRows === 2 ? 0.24 : 0.12;

      for (let c = 0; c < cols; c++) {
        const rnd = hashCell(c, r, tickBucket);
        if (rnd > densityCutoff) continue;

        const x = c * cellSize;
        // Subtle radial focus so center dots shimmer brighter than far outer corners
        const nx = (x / this.width - 0.5) * 2;
        if (Math.abs(nx) > 0.94 && hashCell(c + 3, r, 1) > 0.35) continue;

        const brightSeed = hashCell(c + 17, r + 31, tickBucket);
        const alpha =
          distRows <= 0
            ? 0.38 + brightSeed * 0.52
            : Math.max(0.12, (0.55 - distRows * 0.14) * (0.5 + brightSeed * 0.5));

        if (brightSeed > 0.82) {
          ctx.fillStyle = `rgba(236, 253, 245, ${alpha.toFixed(2)})`;
        } else if (brightSeed > 0.42) {
          ctx.fillStyle = `rgba(110, 231, 183, ${alpha.toFixed(2)})`;
        } else {
          ctx.fillStyle = `rgba(16, 185, 129, ${alpha.toFixed(2)})`;
        }

        const dotSize = cellSize * (distRows <= 0 ? 0.62 : 0.5);
        const jitterY = (hashCell(r, c, tickBucket) - 0.5) * (rowHeight * 0.22);
        const drawY = clamp(y + jitterY, Math.max(0, frontierY - rowHeight * 1.4), this.height - dotSize);
        ctx.fillRect(x + (cellSize - dotSize) * 0.5, drawY, dotSize, dotSize);
      }
    }

    // Crisp horizontal matrix scan trace on active frontier edge
    ctx.fillStyle = "rgba(167, 243, 208, 0.38)";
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
