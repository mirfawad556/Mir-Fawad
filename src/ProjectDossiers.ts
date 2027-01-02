import { snappyImpactEase } from "./HeroPixelAssembler";
import { escapeHtml, sanitizeExternalUrl } from "./security";
import { getTargetPixelRatio, isMobileViewport, observeSectionVisibility } from "./viewportPerf";

export interface DossierSpec {
  cardId: 1 | 2 | 3 | 4;
  id: string;
  indexLabel: string;
  statusLabel: string;
  side: "right" | "left";
  title: string;
  description: string;
  tags: string[];
  ctaLabel?: string;
  ctaUrl?: string;
  githubUrl?: string;
}

export const DOSSIER_SPECS: readonly DossierSpec[] = [
  {
    cardId: 1,
    id: "dossier-01",
    indexLabel: "PROJECT DOSSIER // 01",
    statusLabel: "LIVE PROTOTYPE",
    side: "right",
    title: "PSM — Drilling Intelligence",
    description:
      "Industrial RAG pipeline built with Gemini, FastAPI & Supabase pgvector.",
    tags: ["Gemini RAG", "pgvector", "FastAPI"],
  },
  {
    cardId: 2,
    id: "dossier-02",
    indexLabel: "PROJECT DOSSIER // 02",
    statusLabel: "LIVE SITE",
    side: "left",
    title: "PickNwear.org — E-Commerce",
    description:
      "Full-stack apparel platform on Cloudflare Workers with OTP auth & mobile carousels.",
    tags: ["Cloudflare Workers", "Next.js", "MongoDB"],
    ctaLabel: "LIVE SITE ↗",
    ctaUrl: "https://picknwear.org",
    githubUrl: "https://github.com/mirfawad556",
  },
  {
    cardId: 3,
    id: "dossier-03",
    indexLabel: "PROJECT DOSSIER // 03",
    statusLabel: "DEPLOYED",
    side: "right",
    title: "5+ Client Builds & TrackSpeed",
    description:
      "Production client web builds plus TrackSpeed, a pytest-verified Python CLI typing engine.",
    tags: ["5+ Live Sites", "Python", "pytest"],
  },
  {
    cardId: 4,
    id: "dossier-04",
    indexLabel: "PROJECT DOSSIER // 04",
    statusLabel: "EMBEDDED",
    side: "left",
    title: "5-Ch IR Line Follower Robot",
    description:
      "Autonomous LFR engineered on Arduino Nano with 5-ch TCRT5000 IR array & TB6612FNG driver.",
    tags: ["Arduino Nano", "TCRT5000", "C/C++"],
  },
];

function buildCircuitSvgMarkup(side: "right" | "left"): string {
  const mirrorAttr = side === "left" ? ' transform="scale(-1, 1)" transform-origin="55 60"' : "";
  return `
    <svg class="circuit-trace-svg" viewBox="0 0 110 120" preserveAspectRatio="none" fill="none" aria-hidden="true">
      <g${mirrorAttr}>
        <!-- Faint etched PCB underlay tracks spanning 110px bridge -->
        <path d="M 0 28 L 24 28 L 36 40 L 62 40" stroke="rgba(16, 185, 129, 0.16)" stroke-width="1.2" />
        <path d="M 0 42 L 42 42 L 56 52 L 110 52" stroke="rgba(16, 185, 129, 0.22)" stroke-width="1.4" />
        <path d="M 0 60 L 110 60" stroke="rgba(52, 211, 153, 0.26)" stroke-width="2" />
        <path d="M 0 78 L 38 78 L 54 68 L 110 68" stroke="rgba(16, 185, 129, 0.22)" stroke-width="1.4" />
        <path d="M 0 92 L 28 92 L 42 82 L 66 82 L 76 92" stroke="rgba(16, 185, 129, 0.16)" stroke-width="1.2" />

        <!-- CSS stroke-dashoffset animated emerald PCB lines (draws in 0.35s on .is-open) -->
        <path class="circuit-line circuit-line--branch" pathLength="100" d="M 0 28 L 24 28 L 36 40 L 62 40" stroke="#34d399" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round" />
        <path class="circuit-line circuit-line--upper" pathLength="100" d="M 0 42 L 42 42 L 56 52 L 110 52" stroke="#6ee7b7" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" />
        <path class="circuit-line circuit-line--main" pathLength="100" d="M 0 60 L 110 60" stroke="#a7f3d0" stroke-width="2.1" stroke-linecap="round" />
        <path class="circuit-line circuit-line--lower" pathLength="100" d="M 0 78 L 38 78 L 54 68 L 110 68" stroke="#6ee7b7" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" />
        <path class="circuit-line circuit-line--branch" pathLength="100" d="M 0 92 L 28 92 L 42 82 L 66 82 L 76 92" stroke="#34d399" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round" />

        <!-- Glowing solder node dots -->
        <circle class="circuit-node circuit-node--start" cx="3" cy="60" r="3.2" fill="#a7f3d0" />
        <circle class="circuit-node circuit-node--start" cx="3" cy="42" r="2.3" fill="#6ee7b7" />
        <circle class="circuit-node circuit-node--start" cx="3" cy="78" r="2.3" fill="#6ee7b7" />
        <circle class="circuit-node circuit-node--mid" cx="46" cy="60" r="2.8" fill="#06281c" stroke="#a7f3d0" stroke-width="1.5" />
        <circle class="circuit-node circuit-node--mid" cx="62" cy="40" r="2.2" fill="#34d399" />
        <circle class="circuit-node circuit-node--mid" cx="76" cy="92" r="2.4" fill="#a7f3d0" />
        <circle class="circuit-node circuit-node--end" cx="106" cy="52" r="2.3" fill="#6ee7b7" />
        <circle class="circuit-node circuit-node--end" cx="106" cy="60" r="3.2" fill="#a7f3d0" />
        <circle class="circuit-node circuit-node--end" cx="106" cy="68" r="2.3" fill="#6ee7b7" />
      </g>
    </svg>
  `;
}

function buildDossierPreviewSvg(index: number): string {
  if (index === 0) {
    return `
      <svg class="dossier-preview-svg" viewBox="0 0 184 116" fill="none" aria-hidden="true">
        <rect x="6" y="6" width="172" height="52" rx="4" fill="rgba(6, 20, 15, 0.7)" stroke="rgba(110, 231, 183, 0.28)" />
        <path d="M 12 36 L 24 36 L 30 22 L 36 44 L 44 18 L 52 46 L 60 28 L 68 38 L 78 24 L 88 42 L 98 20 L 106 44 L 114 34 L 122 34" stroke="#6ee7b7" stroke-width="1.3" stroke-linejoin="round" />
        <line x1="128" y1="22" x2="168" y2="22" stroke="rgba(167, 243, 208, 0.45)" stroke-width="1.4" />
        <line x1="128" y1="30" x2="162" y2="30" stroke="rgba(110, 231, 183, 0.3)" stroke-width="1.2" />
        <line x1="128" y1="38" x2="154" y2="38" stroke="rgba(110, 231, 183, 0.3)" stroke-width="1.2" />
        <rect x="6" y="68" width="44" height="36" rx="4" fill="rgba(16, 185, 129, 0.1)" stroke="rgba(110, 231, 183, 0.42)" />
        <text x="28" y="88" text-anchor="middle" fill="#a7f3d0" font-family="JetBrains Mono, monospace" font-size="7">LOGS</text>
        <line x1="50" y1="86" x2="64" y2="86" stroke="#6ee7b7" stroke-width="1.2" />
        <circle cx="80" cy="86" r="14" fill="rgba(16, 185, 129, 0.16)" stroke="#a7f3d0" stroke-width="1.25" />
        <text x="80" y="89" text-anchor="middle" fill="#ecfdf5" font-family="JetBrains Mono, monospace" font-size="8.5" font-weight="600">AI</text>
        <line x1="94" y1="86" x2="112" y2="78" stroke="#6ee7b7" stroke-width="1.1" />
        <line x1="94" y1="86" x2="112" y2="94" stroke="#6ee7b7" stroke-width="1.1" />
        <rect x="114" y="68" width="64" height="16" rx="3" fill="rgba(16, 185, 129, 0.12)" stroke="rgba(110, 231, 183, 0.35)" />
        <rect x="114" y="88" width="64" height="16" rx="3" fill="rgba(16, 185, 129, 0.12)" stroke="rgba(110, 231, 183, 0.35)" />
      </svg>
    `;
  }
  if (index === 1) {
    return `
      <svg class="dossier-preview-svg" viewBox="0 0 184 116" fill="none" aria-hidden="true">
        <rect x="6" y="8" width="128" height="100" rx="5" fill="rgba(6, 20, 15, 0.72)" stroke="rgba(110, 231, 183, 0.36)" />
        <line x1="6" y1="22" x2="134" y2="22" stroke="rgba(167, 243, 208, 0.24)" />
        <circle cx="14" cy="15" r="1.8" fill="#a7f3d0" />
        <circle cx="20" cy="15" r="1.8" fill="rgba(167, 243, 208, 0.45)" />
        <circle cx="26" cy="15" r="1.8" fill="rgba(167, 243, 208, 0.45)" />
        <rect x="14" y="29" width="66" height="36" rx="3" fill="rgba(16, 185, 129, 0.12)" stroke="rgba(110, 231, 183, 0.38)" />
        <rect x="86" y="29" width="40" height="36" rx="3" fill="rgba(16, 185, 129, 0.16)" stroke="#a7f3d0" stroke-width="1.1" />
        <path d="M 99 42 L 103 42 L 105 51 L 114 51 L 116 45 L 104 45" stroke="#a7f3d0" stroke-width="1.15" stroke-linecap="round" stroke-linejoin="round" />
        <rect x="14" y="72" width="34" height="28" rx="3" stroke="rgba(110, 231, 183, 0.36)" />
        <rect x="53" y="72" width="34" height="28" rx="3" stroke="rgba(110, 231, 183, 0.36)" />
        <rect x="92" y="72" width="34" height="28" rx="3" stroke="rgba(110, 231, 183, 0.36)" />
        <rect x="140" y="26" width="38" height="74" rx="5" fill="rgba(6, 20, 15, 0.85)" stroke="#6ee7b7" stroke-width="1.2" />
        <rect x="146" y="38" width="26" height="34" rx="2" fill="rgba(16, 185, 129, 0.12)" stroke="rgba(167, 243, 208, 0.45)" />
        <line x1="147" y1="80" x2="171" y2="80" stroke="rgba(167, 243, 208, 0.5)" stroke-width="1.4" />
        <line x1="150" y1="87" x2="168" y2="87" stroke="rgba(110, 231, 183, 0.35)" stroke-width="1.2" />
      </svg>
    `;
  }
  if (index === 2) {
    return `
      <svg class="dossier-preview-svg" viewBox="0 0 184 116" fill="none" aria-hidden="true">
        <rect x="6" y="8" width="172" height="100" rx="5" fill="rgba(6, 20, 15, 0.74)" stroke="rgba(110, 231, 183, 0.34)" />
        <line x1="6" y1="22" x2="178" y2="22" stroke="rgba(167, 243, 208, 0.22)" />
        <circle cx="14" cy="15" r="1.8" fill="#a7f3d0" />
        <circle cx="20" cy="15" r="1.8" fill="rgba(167, 243, 208, 0.45)" />
        <line x1="92" y1="22" x2="92" y2="108" stroke="rgba(167, 243, 208, 0.18)" />
        <line x1="16" y1="35" x2="54" y2="35" stroke="#a7f3d0" stroke-width="1.8" stroke-linecap="round" />
        <line x1="22" y1="45" x2="76" y2="45" stroke="rgba(110, 231, 183, 0.55)" stroke-width="1.4" stroke-linecap="round" />
        <line x1="22" y1="55" x2="68" y2="55" stroke="rgba(110, 231, 183, 0.4)" stroke-width="1.4" stroke-linecap="round" />
        <line x1="16" y1="67" x2="62" y2="67" stroke="rgba(167, 243, 208, 0.65)" stroke-width="1.6" stroke-linecap="round" />
        <line x1="22" y1="77" x2="78" y2="77" stroke="rgba(110, 231, 183, 0.4)" stroke-width="1.4" stroke-linecap="round" />
        <line x1="16" y1="90" x2="48" y2="90" stroke="#34d399" stroke-width="1.8" stroke-linecap="round" />
        <text x="102" y="34" fill="#a7f3d0" font-family="JetBrains Mono, monospace" font-size="6.8" letter-spacing="0.06em">TYPING SPEED</text>
        <path d="M 102 64 L 116 58 L 130 48 L 144 52 L 158 38 L 170 42" stroke="#6ee7b7" stroke-width="1.5" stroke-linejoin="round" />
        <circle cx="158" cy="38" r="2.2" fill="#a7f3d0" />
        <rect x="100" y="74" width="70" height="24" rx="3" fill="rgba(16, 185, 129, 0.1)" stroke="rgba(110, 231, 183, 0.34)" />
        <text x="107" y="88" fill="#a7f3d0" font-family="JetBrains Mono, monospace" font-size="8">&gt;_ pytest OK</text>
      </svg>
    `;
  }
  return `
    <svg class="dossier-preview-svg" viewBox="0 0 184 116" fill="none" aria-hidden="true">
      <rect x="6" y="8" width="96" height="100" rx="5" fill="rgba(6, 20, 15, 0.72)" stroke="rgba(110, 231, 183, 0.34)" />
      <rect x="26" y="32" width="56" height="52" rx="4" fill="rgba(16, 185, 129, 0.12)" stroke="#a7f3d0" stroke-width="1.2" />
      <circle cx="54" cy="58" r="9" stroke="#6ee7b7" stroke-width="1.15" />
      <path d="M 26 42 L 14 42 M 26 58 L 14 58 M 26 74 L 14 74 M 82 42 L 94 42 M 82 58 L 94 58 M 82 74 L 94 74" stroke="#6ee7b7" stroke-width="1.1" />
      ${[34, 44, 54, 64, 74]
        .map((sx) => `<circle cx="${sx}" cy="95" r="2.3" fill="#34d399" stroke="#a7f3d0" stroke-width="0.9" />`)
        .join("")}
      <rect x="110" y="10" width="68" height="28" rx="4" fill="rgba(6, 20, 15, 0.75)" stroke="rgba(110, 231, 183, 0.32)" />
      <path d="M 116 28 L 122 18 L 128 28 L 134 18 L 140 28 L 146 18 L 152 28 L 158 18 L 164 28 L 172 18" stroke="#a7f3d0" stroke-width="1.1" stroke-linejoin="round" />
      <rect x="110" y="44" width="68" height="28" rx="4" fill="rgba(6, 20, 15, 0.75)" stroke="rgba(110, 231, 183, 0.32)" />
      <path d="M 116 64 L 116 52 L 126 52 L 126 64 L 138 64 L 138 52 L 148 52 L 148 64 L 160 64 L 160 52 L 170 52" stroke="#6ee7b7" stroke-width="1.15" />
      <rect x="110" y="78" width="68" height="28" rx="4" fill="rgba(6, 20, 15, 0.75)" stroke="rgba(110, 231, 183, 0.32)" />
      <path d="M 116 96 L 124 86 L 132 96 L 142 86 L 152 96 L 162 86 L 172 96" stroke="#34d399" stroke-width="1.15" stroke-linejoin="round" />
    </svg>
  `;
}

export interface DossierUnit {
  cardId: 1 | 2 | 3 | 4;
  spec: DossierSpec;
  rowEl: HTMLElement;
  cardEl: HTMLElement;
  circuitEl: HTMLElement;
  dossierEl: HTMLElement;
  titleTokens: HTMLElement[];
  pixelCanvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
  rafId: number;
  titleTimer: number | null;
}

/**
 * Pure state-driven controller (`activeCardId === card.id`) managing the 4 Circuit-Trace
 * Project Dossiers mounted inside each 3-column `.bento-row`. Completely decoupled from GSAP
 * ScrollTrigger so scroll animations never reset dossier visibility.
 */
export class ProjectDossierController {
  private readonly units: DossierUnit[] = [];
  private activeCardId: number | null = null;
  private onStateChange: ((activeCardId: number | null) => void) | null = null;
  private isSecVisible = true;
  private stopSectionObserve: (() => void) | null = null;

  constructor(rowsContainer: HTMLElement | null) {
    if (!rowsContainer) return;

    this.stopSectionObserve = observeSectionVisibility(
      rowsContainer.closest("section") ?? rowsContainer,
      (visible) => {
        this.isSecVisible = visible;
        if (!visible) {
          for (const unit of this.units) {
            if (unit.rafId) {
              cancelAnimationFrame(unit.rafId);
              unit.rafId = 0;
            }
          }
        }
      },
      "120px 0px"
    );

    DOSSIER_SPECS.forEach((spec, idx) => {
      const rowEl = rowsContainer.querySelector<HTMLElement>(`.bento-row[data-card-id="${spec.cardId}"]`);
      const cardEl = rowEl?.querySelector<HTMLElement>(`.bento-card[data-card-id="${spec.cardId}"]`);
      const circuitSlot = rowEl?.querySelector<HTMLElement>(`[data-circuit-slot="${spec.cardId}"]`);
      const dossierSlot = rowEl?.querySelector<HTMLElement>(`[data-dossier-slot="${spec.cardId}"]`);

      if (!rowEl || !cardEl || !circuitSlot || !dossierSlot) return;

      const circuitEl = document.createElement("div");
      circuitEl.className = `dossier-circuit dossier-circuit--${spec.side}`;
      circuitEl.setAttribute("aria-hidden", "true");
      circuitEl.innerHTML = `${buildCircuitSvgMarkup(spec.side)}<div class="dossier-mobile-trace"></div>`;

      const dossierEl = document.createElement("aside");
      dossierEl.id = spec.id;
      dossierEl.className = `project-dossier project-dossier--${spec.side}`;
      dossierEl.setAttribute("aria-hidden", "true");
      dossierEl.setAttribute("role", "region");
      dossierEl.setAttribute("aria-label", spec.title);

      const safeCtaUrl = sanitizeExternalUrl(spec.ctaUrl);
      const safeGithubUrl = sanitizeExternalUrl(spec.githubUrl);

      dossierEl.innerHTML = `
        <span class="dossier-bracket dossier-bracket--tl" aria-hidden="true"></span>
        <span class="dossier-bracket dossier-bracket--tr" aria-hidden="true"></span>
        <span class="dossier-bracket dossier-bracket--bl" aria-hidden="true"></span>
        <span class="dossier-bracket dossier-bracket--br" aria-hidden="true"></span>
        <canvas class="dossier-title-canvas" aria-hidden="true"></canvas>
        <div class="dossier-inner">
          <div class="dossier-status-row">
            <span class="dossier-index">${escapeHtml(spec.indexLabel)}</span>
            <span class="dossier-status-pill">
              <span class="dossier-status-dot"></span>
              <span>${escapeHtml(spec.statusLabel)}</span>
            </span>
            <button type="button" class="dossier-close-btn" aria-label="Close ${escapeHtml(spec.title)}">[ &times; ]</button>
          </div>
          <h4 class="dossier-title"></h4>
          <div class="dossier-middle-grid">
            <p class="dossier-desc">${escapeHtml(spec.description)}</p>
            <div class="dossier-preview-box" aria-hidden="true">
              ${buildDossierPreviewSvg(idx)}
            </div>
          </div>
          <ul class="dossier-tags">
            ${spec.tags.map((t) => `<li>${escapeHtml(t)}</li>`).join("")}
          </ul>
          ${
            (spec.ctaLabel && safeCtaUrl) || safeGithubUrl
              ? `<div class="dossier-actions">
            ${
              spec.ctaLabel && safeCtaUrl
                ? `<a class="dossier-btn dossier-btn--primary" href="${escapeHtml(safeCtaUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(spec.ctaLabel)}</a>`
                : ""
            }
            ${
              safeGithubUrl
                ? `<a class="dossier-btn dossier-btn--ghost" href="${escapeHtml(safeGithubUrl)}" target="_blank" rel="noopener noreferrer">GITHUB &#8599;</a>`
                : ""
            }
          </div>`
              : ""
          }
        </div>
      `;

      const titleEl = dossierEl.querySelector<HTMLElement>(".dossier-title");
      const titleTokens: HTMLElement[] = [];
      if (titleEl) {
        for (const token of spec.title.split(/(\s+)/)) {
          if (!token) continue;
          if (/^\s+$/.test(token)) {
            titleEl.appendChild(document.createTextNode(token));
            continue;
          }
          const span = document.createElement("span");
          span.className = "dossier-word-token";
          span.textContent = token;
          titleEl.appendChild(span);
          titleTokens.push(span);
        }
      }

      const closeBtn = dossierEl.querySelector<HTMLButtonElement>(".dossier-close-btn");
      closeBtn?.addEventListener("click", (e) => {
        e.stopPropagation();
        this.setActiveCardId(null);
      });

      dossierEl.querySelectorAll("a").forEach((anchor) => {
        anchor.addEventListener("click", (e) => e.stopPropagation());
      });

      circuitSlot.appendChild(circuitEl);
      dossierSlot.appendChild(dossierEl);

      const pixelCanvas = dossierEl.querySelector<HTMLCanvasElement>(".dossier-title-canvas")!;
      this.units.push({
        cardId: spec.cardId,
        spec,
        rowEl,
        cardEl,
        circuitEl,
        dossierEl,
        titleTokens,
        pixelCanvas,
        ctx: pixelCanvas.getContext("2d"),
        rafId: 0,
        titleTimer: null,
      });
    });
  }

  public setOnStateChange(cb: (activeCardId: number | null) => void): void {
    this.onStateChange = cb;
  }

  public getActiveCardId(): number | null {
    return this.activeCardId;
  }

  public toggleCard(cardId: number): void {
    this.setActiveCardId(this.activeCardId === cardId ? null : cardId);
  }

  public setActiveCardId(nextId: number | null): void {
    const prevId = this.activeCardId;
    this.activeCardId = nextId;

    for (const unit of this.units) {
      const isOpen = nextId === unit.cardId;
      const wasOpen = prevId === unit.cardId;

      unit.rowEl.classList.toggle("is-active", isOpen);
      unit.cardEl.classList.toggle("is-dossier-open", isOpen);
      unit.circuitEl.classList.toggle("is-open", isOpen);
      unit.dossierEl.classList.toggle("is-open", isOpen);
      unit.dossierEl.setAttribute("aria-hidden", isOpen ? "false" : "true");

      if (isOpen && !wasOpen) {
        if (unit.titleTimer !== null) {
          window.clearTimeout(unit.titleTimer);
        }
        for (const tok of unit.titleTokens) {
          tok.classList.remove("is-crystallized", "is-flash");
        }
        unit.titleTimer = window.setTimeout(() => {
          unit.titleTimer = null;
          if (this.activeCardId === unit.cardId) {
            this.runTitlePixelAssembly(unit);
          }
        }, 180);
      } else if (!isOpen) {
        if (unit.titleTimer !== null) {
          window.clearTimeout(unit.titleTimer);
          unit.titleTimer = null;
        }
        this.stopTitlePixels(unit);
        for (const tok of unit.titleTokens) {
          tok.classList.remove("is-crystallized", "is-flash");
        }
      }
    }

    this.onStateChange?.(nextId);
  }

  private stopTitlePixels(unit: DossierUnit): void {
    if (unit.rafId) {
      cancelAnimationFrame(unit.rafId);
      unit.rafId = 0;
    }
    if (unit.ctx) {
      unit.ctx.clearRect(
        0,
        0,
        unit.dossierEl.clientWidth || 476,
        unit.dossierEl.clientHeight || 280
      );
    }
    unit.pixelCanvas.style.display = "none";
  }

  private runTitlePixelAssembly(unit: DossierUnit): void {
    this.stopTitlePixels(unit);

    if (isMobileViewport()) {
      for (const tok of unit.titleTokens) {
        tok.classList.add("is-crystallized", "is-flash");
      }
      return;
    }

    const w = Math.max(240, unit.dossierEl.clientWidth);
    const h = Math.max(180, unit.dossierEl.clientHeight);
    const dpr = getTargetPixelRatio();

    unit.pixelCanvas.width = Math.floor(w * dpr);
    unit.pixelCanvas.height = Math.floor(h * dpr);
    unit.pixelCanvas.style.width = `${w}px`;
    unit.pixelCanvas.style.height = `${h}px`;
    unit.pixelCanvas.style.display = "block";
    unit.ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);

    const tokens = unit.titleTokens;

    interface TitlePt {
      sx: number;
      sy: number;
      sz: number;
      tx: number;
      ty: number;
      size: number;
      emerald: boolean;
      delay: number;
      dur: number;
    }

    const parts: TitlePt[] = [];
    const recs = tokens.map((el, idx) => {
      el.classList.remove("is-crystallized", "is-flash");
      let left = 0;
      let top = 0;
      let cur: HTMLElement | null = el;
      while (cur && cur !== unit.dossierEl && unit.dossierEl.contains(cur)) {
        left += cur.offsetLeft;
        top += cur.offsetTop;
        cur = cur.offsetParent as HTMLElement | null;
      }
      const tw = Math.max(8, el.offsetWidth);
      const th = Math.max(12, el.offsetHeight);
      const cx = left + tw * 0.5;
      const cy = top + th * 0.5;
      const delay = idx * 0.048;
      const dur = 0.22;

      for (let p = 0; p < 12; p++) {
        const s1 = Math.sin((idx * 41 + p * 17 + 1) * 12.9898) * 43758.5453;
        const r1 = s1 - Math.floor(s1);
        const s2 = Math.sin((idx * 67 + p * 29 + 3) * 78.233) * 24634.6345;
        const r2 = s2 - Math.floor(s2);
        const s3 = Math.sin((idx * 83 + p * 37 + 7) * 45.164) * 19283.4712;
        const r3 = s3 - Math.floor(s3);
        const ang = r1 * Math.PI * 2;
        const dist = 18 + r2 * 62;

        parts.push({
          sx: cx + Math.cos(ang) * dist,
          sy: cy + Math.sin(ang) * dist * 0.5,
          sz: -280 - r3 * 60,
          tx: cx + (r1 - 0.5) * tw * 0.84,
          ty: cy + (r2 - 0.5) * th * 0.64,
          size: 2.2 + r3 * 1.8,
          emerald: (p + idx) % 3 !== 0,
          delay: delay + r3 * 0.025,
          dur,
        });
      }

      return { el, fireAt: delay + dur * 0.6, revealed: false };
    });

    const t0 = performance.now();
    const tick = () => {
      if (this.activeCardId !== unit.cardId || !unit.ctx || !this.isSecVisible) {
        this.stopTitlePixels(unit);
        return;
      }
      const elapsed = (performance.now() - t0) / 1000;
      const ctx = unit.ctx;
      ctx.clearRect(0, 0, w, h);

      for (const rec of recs) {
        if (!rec.revealed && elapsed >= rec.fireAt) {
          rec.revealed = true;
          rec.el.classList.add("is-crystallized", "is-flash");
        }
      }

      const persp = 720;
      const centerX = w * 0.44;
      const centerY = 66;
      let active = false;

      for (let i = 0; i < parts.length; i++) {
        const pt = parts[i];
        const lt = (elapsed - pt.delay) / pt.dur;
        if (lt < 0) {
          active = true;
          continue;
        }
        if (lt >= 1) continue;
        active = true;

        const eased = snappyImpactEase(lt);
        const cz = pt.sz * (1 - eased);
        const cx = pt.sx + (pt.tx - pt.sx) * eased;
        const cy = pt.sy + (pt.ty - pt.sy) * eased;
        const scale = persp / Math.max(80, persp - cz);
        const sx = centerX + (cx - centerX) * scale;
        const sy = centerY + (cy - centerY) * scale;
        const sz = pt.size * scale;

        const alpha = Math.min(1, lt / 0.16) * (lt > 0.7 ? 1 - (lt - 0.7) / 0.3 : 1);
        if (alpha <= 0.01) continue;

        ctx.globalAlpha = alpha;
        ctx.fillStyle = pt.emerald ? (lt > 0.52 ? "#a7f3d0" : "#34d399") : "#f8fafc";
        ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz);
      }

      ctx.globalAlpha = 1;
      if (active || recs.some((r) => !r.revealed)) {
        unit.rafId = requestAnimationFrame(tick);
      } else {
        this.stopTitlePixels(unit);
      }
    };

    unit.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.stopSectionObserve?.();
    this.stopSectionObserve = null;
    for (const u of this.units) {
      if (u.titleTimer !== null) {
        window.clearTimeout(u.titleTimer);
      }
      this.stopTitlePixels(u);
    }
  }
}
