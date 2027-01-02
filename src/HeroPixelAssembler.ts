import { getTargetPixelRatio, isMobileViewport, prefersReducedMotion } from "./viewportPerf";

export interface CharParticle {
  charIndex: number;
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  size: number;
  isEmerald: boolean;
  delay: number;
  duration: number;
}

interface CharRecord {
  el: HTMLElement;
  delay: number;
  crystallizeAt: number;
  revealed: boolean;
}

interface WordPixelParticle {
  wordIndex: number;
  offsetX: number;
  offsetY: number;
  targetOffsetX: number;
  targetOffsetY: number;
  startZ: number;
  size: number;
  isEmerald: boolean;
  delay: number;
  duration: number;
}

interface WordRecord {
  el: HTMLElement;
  delay: number;
  crystallizeAt: number;
  revealed: boolean;
}

function seededUnit(a: number, b: number, c: number, freq: number, scale: number): number {
  const s = Math.sin((a * 53 + b * 19 + c) * freq) * scale;
  return s - Math.floor(s);
}

function splitElementIntoWords(container: HTMLElement, tokenClass: string): HTMLElement[] {
  const text = container.textContent?.trim() ?? "";
  container.textContent = "";
  const list: HTMLElement[] = [];
  const tokens = text.split(/(\s+)/);

  for (const token of tokens) {
    if (!token) continue;
    if (/^\s+$/.test(token)) {
      container.appendChild(document.createTextNode(token));
      continue;
    }
    const span = document.createElement("span");
    span.className = tokenClass;
    span.textContent = token;
    container.appendChild(span);
    list.push(span);
  }

  return list;
}

function drawProjectedSquarePixel(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  perspective: number,
  curX: number,
  curY: number,
  curZ: number,
  baseSize: number,
  localT: number,
  isEmerald: boolean,
  brightThreshold = 0.6
): void {
  const fadeIn = Math.min(1, localT / 0.16);
  const snapFadeOut = localT > 0.7 ? 1 - (localT - 0.7) / 0.3 : 1;
  const alpha = fadeIn * snapFadeOut;
  if (alpha <= 0.01) return;

  const projScale = perspective / Math.max(80, perspective - curZ);
  const screenX = centerX + (curX - centerX) * projScale;
  const screenY = centerY + (curY - centerY) * projScale;
  const drawSize = baseSize * projScale;
  const half = drawSize * 0.5;

  ctx.globalAlpha = alpha;
  ctx.fillStyle = isEmerald
    ? localT > brightThreshold
      ? "#a7f3d0"
      : "#34d399"
    : "#f8fafc";
  ctx.fillRect(screenX - half, screenY - half, drawSize, drawSize);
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
  u = Math.max(0, Math.min(1, u));
  return ((ay * u + by) * u + cy) * u;
}

export function snappyImpactEase(t: number): number {
  return solveCubicBezier(0.16, 1, 0.3, 1, t);
}

/**
 * Splits Hero eyebrow ("// MIR FAWAD"), headline, and bio into per-character DOM tokens
 * and drives a 60fps Z-space (-500px) micro-pixel coalescing animation in sequence.
 */
export class HeroPixelAssembler {
  private readonly canvas: HTMLCanvasElement | null;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly eyebrowEl: HTMLElement | null;
  private readonly headlineEl: HTMLElement | null;
  private readonly bioEl: HTMLElement | null;

  private readonly eyebrowText: string;
  private readonly headlineText: string;
  private readonly bioText: string;

  private eyebrowChars: HTMLElement[] = [];
  private headlineChars: HTMLElement[] = [];
  private bioChars: HTMLElement[] = [];
  private records: CharRecord[] = [];
  private particles: CharParticle[] = [];

  private rafId = 0;
  private startTime = 0;
  private isRunning = false;

  constructor() {
    this.canvas = document.getElementById("hero-pixel-canvas") as HTMLCanvasElement | null;
    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
    this.eyebrowEl = document.querySelector<HTMLElement>(".hero-eyebrow");
    this.headlineEl = document.querySelector<HTMLElement>(".hero-headline");
    this.bioEl = document.querySelector<HTMLElement>(".hero-bio");

    this.eyebrowText = this.eyebrowEl?.textContent?.trim() ?? "";
    this.headlineText = this.headlineEl?.textContent?.trim() ?? "";
    this.bioText = this.bioEl?.textContent?.trim() ?? "";

    if (this.eyebrowEl) {
      this.eyebrowChars = this.splitIntoCharSpans(this.eyebrowEl, this.eyebrowText, true);
    }
    if (this.headlineEl) {
      this.headlineChars = this.splitIntoCharSpans(this.headlineEl, this.headlineText, false);
    }
    if (this.bioEl) {
      this.bioChars = this.splitIntoCharSpans(this.bioEl, this.bioText, false);
    }
  }

  private splitIntoCharSpans(
    container: HTMLElement,
    text: string,
    highlightLeadingSlashes: boolean
  ): HTMLElement[] {
    container.textContent = "";
    const chars: HTMLElement[] = [];
    const tokens = text.split(/(\s+)/);

    for (let tIdx = 0; tIdx < tokens.length; tIdx++) {
      const token = tokens[tIdx];
      if (!token) continue;
      if (/^\s+$/.test(token)) {
        container.appendChild(document.createTextNode(token));
        continue;
      }

      const wordWrap = document.createElement("span");
      wordWrap.className = "word-wrap";

      for (const ch of token) {
        const charSpan = document.createElement("span");
        charSpan.className =
          highlightLeadingSlashes && tIdx === 0 && ch === "/"
            ? "char-token char-token--slash"
            : "char-token";
        charSpan.textContent = ch;
        wordWrap.appendChild(charSpan);
        chars.push(charSpan);
      }
      container.appendChild(wordWrap);
    }

    return chars;
  }

  private allCharElements(): HTMLElement[] {
    return [...this.eyebrowChars, ...this.headlineChars, ...this.bioChars];
  }

  public prepareHidden(): void {
    this.stop();
    if (this.canvas) {
      this.canvas.style.display = "none";
    }
    for (const el of this.allCharElements()) {
      el.classList.remove("is-crystallized", "is-flash");
      el.style.opacity = "0";
    }
  }

  public startAssembly(): void {
    this.stop();
    if (!this.canvas || !this.ctx || prefersReducedMotion()) {
      this.revealAllImmediate();
      return;
    }

    const isMobile = isMobileViewport();
    const dpr = getTargetPixelRatio();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    this.canvas.width = Math.floor(vw * dpr);
    this.canvas.height = Math.floor(vh * dpr);
    this.canvas.style.width = `${vw}px`;
    this.canvas.style.height = `${vh}px`;
    this.canvas.style.display = "block";
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.records = [];
    this.particles = [];

    const buildGroup = (
      charEls: HTMLElement[],
      groupStartDelay: number,
      totalStaggerSpan: number,
      flightDuration: number,
      pixelsPerChar: number,
      baseSize: number
    ) => {
      const n = Math.max(1, charEls.length);
      charEls.forEach((el, idx) => {
        el.classList.remove("is-crystallized", "is-flash");
        el.style.opacity = "0";

        const rect = el.getBoundingClientRect();
        const tx = rect.left + rect.width * 0.5;
        const ty = rect.top + rect.height * 0.5;

        const delay = groupStartDelay + (idx / n) * totalStaggerSpan;
        const crystallizeAt = delay + flightDuration * 0.72;

        this.records.push({
          el,
          delay,
          crystallizeAt,
          revealed: false,
        });

        for (let p = 0; p < pixelsPerChar; p++) {
          const seed1 = Math.sin((idx * 31 + p * 17 + 1) * 12.9898) * 43758.5453;
          const r1 = seed1 - Math.floor(seed1);
          const seed2 = Math.sin((idx * 47 + p * 23 + 3) * 78.233) * 24634.6345;
          const r2 = seed2 - Math.floor(seed2);
          const seed3 = Math.sin((idx * 59 + p * 13 + 7) * 45.164) * 19283.4712;
          const r3 = seed3 - Math.floor(seed3);

          const angle = r1 * Math.PI * 2;
          const spreadRadius = 48 + r2 * 185;

          this.particles.push({
            charIndex: this.records.length - 1,
            startX: tx + Math.cos(angle) * spreadRadius,
            startY: ty + Math.sin(angle) * spreadRadius * 0.68,
            startZ: -500 - r3 * 120,
            targetX: tx + (r1 - 0.5) * Math.max(4, rect.width * 0.65),
            targetY: ty + (r2 - 0.5) * Math.max(6, rect.height * 0.45),
            size: baseSize + r3 * 2.1,
            isEmerald: (p + idx) % 3 !== 0,
            delay: delay + r3 * 0.045,
            duration: flightDuration,
          });
        }
      });
    };

    buildGroup(this.eyebrowChars, 0.01, 0.22, 0.38, isMobile ? 6 : 12, 2.5);
    buildGroup(this.headlineChars, 0.08, 0.40, 0.42, isMobile ? 6 : 12, 2.7);
    buildGroup(this.bioChars, 0.20, 0.44, 0.40, isMobile ? 5 : 10, 2.0);

    this.startTime = performance.now();
    this.isRunning = true;
    this.tick();
  }

  private tick = (): void => {
    if (!this.isRunning || !this.ctx || !this.canvas) return;

    const elapsed = (performance.now() - this.startTime) / 1000;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const perspective = 1000;
    const centerX = vw * 0.5;
    const centerY = vh * 0.5;

    this.ctx.clearRect(0, 0, vw, vh);

    for (const rec of this.records) {
      if (!rec.revealed && elapsed >= rec.crystallizeAt) {
        rec.revealed = true;
        rec.el.style.opacity = "";
        rec.el.classList.add("is-crystallized", "is-flash");
      }
    }

    let anyActive = false;
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      const localT = (elapsed - pt.delay) / pt.duration;
      if (localT < 0) {
        anyActive = true;
        continue;
      }
      if (localT >= 1) continue;

      anyActive = true;
      const eased = snappyImpactEase(localT);

      const curZ = pt.startZ * (1 - eased);
      const curX = pt.startX + (pt.targetX - pt.startX) * eased;
      const curY = pt.startY + (pt.targetY - pt.startY) * eased;

      const projScale = perspective / Math.max(80, perspective - curZ);
      const screenX = centerX + (curX - centerX) * projScale;
      const screenY = centerY + (curY - centerY) * projScale;
      const drawSize = pt.size * projScale;

      const fadeIn = Math.min(1, localT / 0.16);
      const snapFadeOut = localT > 0.72 ? 1 - (localT - 0.72) / 0.28 : 1;
      const alpha = fadeIn * snapFadeOut;
      if (alpha <= 0.01) continue;

      this.ctx.globalAlpha = alpha;
      this.ctx.fillStyle = pt.isEmerald
        ? localT > 0.6
          ? "#a7f3d0"
          : "#34d399"
        : "#f8fafc";

      const half = drawSize * 0.5;
      this.ctx.fillRect(screenX - half, screenY - half, drawSize, drawSize);
    }

    this.ctx.globalAlpha = 1;

    if (anyActive || this.records.some((r) => !r.revealed)) {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.finish();
    }
  };

  public revealAllImmediate(): void {
    this.stop();
    if (this.canvas) {
      this.canvas.style.display = "none";
    }
    for (const el of this.allCharElements()) {
      el.style.opacity = "";
      el.classList.add("is-crystallized");
      el.classList.remove("is-flash");
    }
  }

  private finish(): void {
    this.isRunning = false;
    this.ctx?.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (this.canvas) {
      this.canvas.style.display = "none";
    }
  }

  public stop(): void {
    this.isRunning = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }
}

/**
 * Splits Section 02 heading ("Engineered From First Principles") word-by-word
 * and shoots glowing emerald & off-white square pixels from translateZ(-600px)
 * straight forward onto live word bounds without sideways slide-in.
 */
export class SectionHeadingPixelAssembler {
  private readonly canvas: HTMLCanvasElement | null;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly headingEl: HTMLElement | null;

  private words: HTMLElement[] = [];
  private records: WordRecord[] = [];
  private particles: WordPixelParticle[] = [];
  private cachedWordDocCenters: Array<{ x: number; docY: number }> = [];
  private cachedScrollY = 0;
  private readonly handlePassiveScroll = (): void => {
    this.cachedScrollY = window.scrollY;
  };

  private rafId = 0;
  private startTime = 0;
  private isRunning = false;
  private hasPlayed = false;

  constructor(canvasId = "sec02-pixel-canvas", headingSelector = ".section-title") {
    this.canvas = document.getElementById(canvasId) as HTMLCanvasElement | null;
    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
    this.headingEl = document.querySelector<HTMLElement>(headingSelector);

    if (this.headingEl) {
      this.words = splitElementIntoWords(this.headingEl, "sec-word-token");
    }
  }

  public prepareHidden(): void {
    this.stop();
    this.hasPlayed = false;
    if (this.canvas) {
      this.canvas.style.display = "none";
    }
    for (const el of this.words) {
      el.classList.remove("is-crystallized", "is-flash");
      el.style.opacity = "0";
    }
  }

  public startAssembly(): void {
    if (this.hasPlayed) return;
    this.hasPlayed = true;
    this.stop();

    if (!this.canvas || !this.ctx || this.words.length === 0 || prefersReducedMotion()) {
      this.revealAllImmediate();
      return;
    }

    const dpr = getTargetPixelRatio();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    this.canvas.width = Math.floor(vw * dpr);
    this.canvas.height = Math.floor(vh * dpr);
    this.canvas.style.width = `${vw}px`;
    this.canvas.style.height = `${vh}px`;
    this.canvas.style.display = "block";
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.records = [];
    this.particles = [];
    this.cachedWordDocCenters = [];

    const wordStagger = 0.095;
    const flightDuration = 0.42;
    const pixelsPerWord = isMobileViewport() ? 14 : 28;
    const baseScrollY = window.scrollY;
    this.cachedScrollY = baseScrollY;
    window.addEventListener("scroll", this.handlePassiveScroll, { passive: true });

    this.words.forEach((el, wIdx) => {
      el.classList.remove("is-crystallized", "is-flash");
      el.style.opacity = "0";

      const rect = el.getBoundingClientRect();
      this.cachedWordDocCenters.push({
        x: rect.left + rect.width * 0.5,
        docY: rect.top + baseScrollY + rect.height * 0.5,
      });
      const delay = wIdx * wordStagger;

      this.records.push({
        el,
        delay,
        crystallizeAt: delay + flightDuration * 0.68,
        revealed: false,
      });

      for (let p = 0; p < pixelsPerWord; p++) {
        const s1 = Math.sin((wIdx * 53 + p * 19 + 1) * 12.9898) * 43758.5453;
        const r1 = s1 - Math.floor(s1);
        const s2 = Math.sin((wIdx * 67 + p * 29 + 3) * 78.233) * 24634.6345;
        const r2 = s2 - Math.floor(s2);
        const s3 = Math.sin((wIdx * 83 + p * 37 + 7) * 45.164) * 19283.4712;
        const r3 = s3 - Math.floor(s3);

        const targetOffsetX = (r1 - 0.5) * Math.max(24, rect.width * 0.92);
        const targetOffsetY = (r2 - 0.5) * Math.max(16, rect.height * 0.68);
        const angle = r1 * Math.PI * 2;
        const spread = 60 + r2 * 220;

        this.particles.push({
          wordIndex: wIdx,
          offsetX: Math.cos(angle) * spread,
          offsetY: Math.sin(angle) * spread * 0.55,
          targetOffsetX,
          targetOffsetY,
          startZ: -600 - r3 * 140,
          size: 3.0 + r3 * 2.4,
          isEmerald: (p + wIdx) % 3 !== 0,
          delay: delay + r3 * 0.04,
          duration: flightDuration,
        });
      }
    });

    this.startTime = performance.now();
    this.isRunning = true;
    this.tick();
  }

  private tick = (): void => {
    if (!this.isRunning || !this.ctx || !this.canvas) return;

    const elapsed = (performance.now() - this.startTime) / 1000;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const perspective = 1000;
    const centerX = vw * 0.5;
    const centerY = vh * 0.5;
    const currentScrollY = this.cachedScrollY;

    this.ctx.clearRect(0, 0, vw, vh);

    // Zero-reflow word center lookup from document-space cache
    const wordCenters = this.cachedWordDocCenters.map((c) => ({
      x: c.x,
      y: c.docY - currentScrollY,
    }));

    for (const rec of this.records) {
      if (!rec.revealed && elapsed >= rec.crystallizeAt) {
        rec.revealed = true;
        rec.el.style.opacity = "";
        rec.el.classList.add("is-crystallized", "is-flash");
      }
    }

    let anyActive = false;
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      const localT = (elapsed - pt.delay) / pt.duration;
      if (localT < 0) {
        anyActive = true;
        continue;
      }
      if (localT >= 1) continue;

      anyActive = true;
      const eased = snappyImpactEase(localT);
      const wc = wordCenters[pt.wordIndex] ?? { x: centerX, y: centerY };

      const startX = wc.x + pt.offsetX;
      const startY = wc.y + pt.offsetY;
      const targetX = wc.x + pt.targetOffsetX;
      const targetY = wc.y + pt.targetOffsetY;

      const curZ = pt.startZ * (1 - eased);
      const curX = startX + (targetX - startX) * eased;
      const curY = startY + (targetY - startY) * eased;

      const projScale = perspective / Math.max(80, perspective - curZ);
      const screenX = centerX + (curX - centerX) * projScale;
      const screenY = centerY + (curY - centerY) * projScale;
      const drawSize = pt.size * projScale;

      const fadeIn = Math.min(1, localT / 0.16);
      const snapFadeOut = localT > 0.7 ? 1 - (localT - 0.7) / 0.3 : 1;
      const alpha = fadeIn * snapFadeOut;
      if (alpha <= 0.01) continue;

      this.ctx.globalAlpha = alpha;
      this.ctx.fillStyle = pt.isEmerald
        ? localT > 0.6
          ? "#a7f3d0"
          : "#34d399"
        : "#f8fafc";

      const half = drawSize * 0.5;
      this.ctx.fillRect(screenX - half, screenY - half, drawSize, drawSize);
    }

    this.ctx.globalAlpha = 1;

    if (anyActive || this.records.some((r) => !r.revealed)) {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.finish();
    }
  };

  public revealAllImmediate(): void {
    this.stop();
    this.hasPlayed = true;
    if (this.canvas) {
      this.canvas.style.display = "none";
    }
    for (const el of this.words) {
      el.style.opacity = "";
      el.classList.add("is-crystallized");
      el.classList.remove("is-flash");
    }
  }

  private finish(): void {
    this.isRunning = false;
    window.removeEventListener("scroll", this.handlePassiveScroll);
    this.ctx?.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (this.canvas) {
      this.canvas.style.display = "none";
    }
  }

  public stop(): void {
    this.isRunning = false;
    window.removeEventListener("scroll", this.handlePassiveScroll);
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }
}

interface CardTokenParticle {
  startX: number;
  startY: number;
  startZ: number;
  targetX: number;
  targetY: number;
  size: number;
  isEmerald: boolean;
  delay: number;
  duration: number;
}

function getCardLocalBox(
  card: HTMLElement,
  el: HTMLElement
): { cx: number; cy: number; width: number; height: number } {
  let left = 0;
  let top = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== card && card.contains(cur)) {
    left += cur.offsetLeft;
    top += cur.offsetTop;
    cur = cur.offsetParent as HTMLElement | null;
  }
  const width = el.offsetWidth;
  const height = el.offsetHeight;
  return {
    cx: left + width * 0.5,
    cy: top + height * 0.5,
    width,
    height,
  };
}

/**
 * Drives the per-card Z-space (-350px) micro-pixel word-assembly animation
 * inside an expanded Bento card: Title (~0.45s) -> Description (~0.55s) -> Pill Tags pop/snap.
 */
class SingleCardPixelAssembler {
  private readonly card: HTMLElement;
  private readonly canvas: HTMLCanvasElement | null;
  private readonly ctx: CanvasRenderingContext2D | null;
  private readonly expandableEl: HTMLElement | null;
  private readonly titleTokens: HTMLElement[] = [];
  private readonly descTokens: HTMLElement[] = [];
  private readonly chipTokens: HTMLElement[] = [];
  private readonly allTokens: HTMLElement[] = [];

  private records: WordRecord[] = [];
  private particles: CardTokenParticle[] = [];
  private rafId = 0;
  private startTime = 0;
  private isRunning = false;
  private cardWidth = 560;
  private cardHeight = 264;
  private projCenterX = 160;
  private projCenterY = 128;

  constructor(card: HTMLElement) {
    this.card = card;
    this.canvas = card.querySelector<HTMLCanvasElement>(".bento-pixel-canvas");
    this.ctx = this.canvas ? this.canvas.getContext("2d") : null;
    this.expandableEl = card.querySelector<HTMLElement>(".bento-expandable");

    const titleEl = card.querySelector<HTMLElement>(".bento-title");
    const descEl = card.querySelector<HTMLElement>(".bento-desc");
    const chips = Array.from(card.querySelectorAll<HTMLElement>(".bento-chips li"));

    if (titleEl) {
      this.titleTokens = splitElementIntoWords(titleEl, "card-word-token");
    }
    if (descEl) {
      this.descTokens = splitElementIntoWords(descEl, "card-word-token");
    }
    chips.forEach((li) => {
      li.classList.add("card-chip-token");
      this.chipTokens.push(li);
    });

    this.allTokens.push(...this.titleTokens, ...this.descTokens, ...this.chipTokens);
  }

  public stop(): void {
    this.isRunning = false;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.ctx) {
      this.ctx.clearRect(0, 0, this.cardWidth, this.cardHeight);
    }
    if (this.canvas) {
      this.canvas.style.display = "none";
    }
  }

  public prepareHidden(): void {
    this.stop();
    this.expandableEl?.classList.remove("is-assembling");
    if (this.expandableEl) {
      this.expandableEl.style.opacity = "";
      this.expandableEl.style.transform = "";
    }
    for (const el of this.allTokens) {
      el.classList.remove("is-crystallized", "is-flash");
    }
  }

  public revealImmediate(): void {
    this.stop();
    this.expandableEl?.classList.add("is-assembling");
    if (this.expandableEl) {
      this.expandableEl.style.opacity = "";
      this.expandableEl.style.transform = "";
    }
    for (const el of this.allTokens) {
      el.classList.add("is-crystallized");
      el.classList.remove("is-flash");
    }
  }

  public startAssembly(): void {
    this.prepareHidden();
    if (!this.expandableEl) return;

    this.expandableEl.classList.add("is-assembling");

    if (!this.canvas || !this.ctx || this.allTokens.length === 0 || prefersReducedMotion()) {
      this.revealImmediate();
      return;
    }

    const dpr = getTargetPixelRatio();
    this.cardWidth = Math.max(200, this.card.clientWidth);
    this.cardHeight = Math.max(150, this.card.clientHeight);
    const expBox = getCardLocalBox(this.card, this.expandableEl);
    this.projCenterX = expBox.cx;
    this.projCenterY = expBox.cy;
    const minZoneX = Math.max(10, expBox.cx - expBox.width * 0.52);
    const maxZoneX = Math.min(this.cardWidth - 10, expBox.cx + expBox.width * 0.52);

    this.canvas.width = Math.floor(this.cardWidth * dpr);
    this.canvas.height = Math.floor(this.cardHeight * dpr);
    this.canvas.style.width = `${this.cardWidth}px`;
    this.canvas.style.height = `${this.cardHeight}px`;
    this.canvas.style.display = "block";
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    this.records = [];
    this.particles = [];

    const appendGroup = (
      tokens: HTMLElement[],
      groupStart: number,
      groupTotalSpan: number,
      flightDuration: number,
      pixelsPerToken: number,
      minSize: number,
      maxJitterSize: number,
      spreadBase: number,
      spreadExtra: number,
      crystallizeFrac: number,
      seedTag: number
    ) => {
      const count = tokens.length;
      if (count === 0) return;
      const staggerSpan = Math.max(0.03, groupTotalSpan - flightDuration);

      tokens.forEach((el, idx) => {
        const box = getCardLocalBox(this.card, el);
        const progress = count > 1 ? idx / (count - 1) : 0;
        const delay = groupStart + progress * staggerSpan;

        this.records.push({
          el,
          delay,
          crystallizeAt: delay + flightDuration * crystallizeFrac,
          revealed: false,
        });

        for (let p = 0; p < pixelsPerToken; p++) {
          const r1 = seededUnit(idx + seedTag, p, 1, 12.9898, 43758.5453);
          const r2 = seededUnit(idx + seedTag, p, 3, 78.233, 24634.6345);
          const r3 = seededUnit(idx + seedTag, p, 7, 45.164, 19283.4712);

          const angle = r1 * Math.PI * 2;
          const spread = spreadBase + r2 * spreadExtra;
          const rawStartX = box.cx + Math.cos(angle) * spread;

          this.particles.push({
            startX: Math.max(minZoneX, Math.min(maxZoneX, rawStartX)),
            startY: box.cy + Math.sin(angle) * spread * 0.54,
            startZ: -350 - r3 * 55,
            targetX: box.cx + (r1 - 0.5) * Math.max(8, box.width * 0.86),
            targetY: box.cy + (r2 - 0.5) * Math.max(6, box.height * 0.64),
            size: minSize + r3 * maxJitterSize,
            isEmerald: (p + idx + seedTag) % 3 !== 0,
            delay: delay + r3 * 0.024,
            duration: flightDuration,
          });
        }
      });
    };

    // Lightweight, snappy 60fps stagger (~0.88s total): Title -> Description -> Pill Tags
    appendGroup(this.titleTokens, 0.0, 0.34, 0.21, 12, 2.3, 1.8, 22, 72, 0.60, 100);
    appendGroup(this.descTokens, 0.22, 0.42, 0.20, 8, 1.9, 1.5, 18, 62, 0.60, 300);
    appendGroup(this.chipTokens, 0.54, 0.34, 0.20, 10, 2.0, 1.6, 20, 60, 0.56, 600);

    this.startTime = performance.now();
    this.isRunning = true;
    this.tick();
  }

  private tick = (): void => {
    if (!this.isRunning || !this.ctx || !this.canvas) return;

    const elapsed = (performance.now() - this.startTime) / 1000;
    const perspective = 720;
    const centerX = this.projCenterX;
    const centerY = this.projCenterY;

    this.ctx.clearRect(0, 0, this.cardWidth, this.cardHeight);

    for (const rec of this.records) {
      if (!rec.revealed && elapsed >= rec.crystallizeAt) {
        rec.revealed = true;
        rec.el.classList.add("is-crystallized", "is-flash");
      }
    }

    let anyActive = false;
    for (let i = 0; i < this.particles.length; i++) {
      const pt = this.particles[i];
      const localT = (elapsed - pt.delay) / pt.duration;
      if (localT < 0) {
        anyActive = true;
        continue;
      }
      if (localT >= 1) continue;

      anyActive = true;
      const eased = snappyImpactEase(localT);
      const curZ = pt.startZ * (1 - eased);
      const curX = pt.startX + (pt.targetX - pt.startX) * eased;
      const curY = pt.startY + (pt.targetY - pt.startY) * eased;

      drawProjectedSquarePixel(
        this.ctx,
        centerX,
        centerY,
        perspective,
        curX,
        curY,
        curZ,
        pt.size,
        localT,
        pt.isEmerald,
        0.48
      );
    }

    this.ctx.globalAlpha = 1;

    if (anyActive || this.records.some((r) => !r.revealed)) {
      this.rafId = requestAnimationFrame(this.tick);
    } else {
      this.stop();
    }
  };
}

/**
 * Coordinates the Z-space pixelated word-assembly animation across all Section 02 cards.
 */
export class CardDeckPixelAssembler {
  private readonly assemblers: SingleCardPixelAssembler[];

  constructor(cards: HTMLElement[]) {
    this.assemblers = cards.map((card) => new SingleCardPixelAssembler(card));
  }

  public prepareAllHidden(): void {
    for (const assembler of this.assemblers) {
      assembler.prepareHidden();
    }
  }

  public prepareCardHidden(index: number): void {
    this.assemblers[index]?.prepareHidden();
  }

  public stopAll(): void {
    for (const assembler of this.assemblers) {
      assembler.stop();
    }
  }

  public startCardAssembly(index: number): void {
    this.assemblers[index]?.startAssembly();
  }

  public revealAllImmediate(): void {
    for (const assembler of this.assemblers) {
      assembler.revealImmediate();
    }
  }
}
