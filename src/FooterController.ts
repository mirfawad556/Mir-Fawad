import gsap from "gsap";
import { escapeHtml, sanitizeContactUrl } from "./security";
import { getTargetPixelRatio, isMobileViewport, prefersReducedMotion } from "./viewportPerf";

/**
 * Paste your real profile and contact URLs below (`https://...`, `tel:...`, `mailto:...`).
 */
export const SOCIAL_LINKS = {
  linkedin: "https://www.linkedin.com/in/mir-fawad-472541432/",
  github: "https://github.com/mirfawad556",
  instagram: "https://www.instagram.com/mir._.fawad/",
  whatsapp: "https://wa.me/916006624246",
  phone: "tel:+916006624246",
  email: "mailto:mirfawad556@gmail.com",
} as const;

type SocialKey = keyof typeof SOCIAL_LINKS;

interface SocialCardSpec {
  key: SocialKey;
  label: string;
  themeClass: string;
  svgIcon: string;
}

const SOCIAL_CARDS: readonly SocialCardSpec[] = [
  {
    key: "linkedin",
    label: "LinkedIn",
    themeClass: "footer-link-card--linkedin",
    svgIcon: `<svg class="footer-platform-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M18.5 18.5V13.2A3.26 3.26 0 0 0 15.24 9.94C14.39 9.94 13.4 10.46 12.92 11.24V10.13H10.13V18.5H12.92V13.57C12.92 12.8 13.54 12.17 14.31 12.17A1.4 1.4 0 0 1 15.71 13.57V18.5H18.5M6.88 8.56A1.68 1.68 0 0 0 8.56 6.88C8.56 5.95 7.81 5.19 6.88 5.19A1.69 1.69 0 0 0 5.19 6.88C5.19 7.81 5.95 8.56 6.88 8.56M8.27 18.5V10.13H5.5V18.5H8.27Z"/></svg>`,
  },
  {
    key: "github",
    label: "GitHub",
    themeClass: "footer-link-card--github",
    svgIcon: `<svg class="footer-platform-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.69-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.7 5.39-5.26 5.68.41.36.78 1.07.78 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>`,
  },
  {
    key: "instagram",
    label: "Instagram",
    themeClass: "footer-link-card--instagram",
    svgIcon: `<svg class="footer-platform-svg" viewBox="0 0 24 24" fill="none" aria-hidden="true"><defs><linearGradient id="ig-brand-grad" x1="2" y1="22" x2="22" y2="2" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#f77737"/><stop offset="50%" stop-color="#e1306c"/><stop offset="100%" stop-color="#c13584"/></linearGradient></defs><rect x="2.75" y="2.75" width="18.5" height="18.5" rx="5.2" stroke="url(#ig-brand-grad)" stroke-width="2"/><circle cx="12" cy="12" r="4.1" stroke="url(#ig-brand-grad)" stroke-width="2"/><circle cx="17.2" cy="6.8" r="1.25" fill="#f77737"/></svg>`,
  },
  {
    key: "whatsapp",
    label: "WhatsApp",
    themeClass: "footer-link-card--whatsapp",
    svgIcon: `<svg class="footer-platform-svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.04 14.69 2 12.04 2M12.05 3.67C14.25 3.67 16.31 4.53 17.87 6.09C19.42 7.65 20.28 9.72 20.28 11.92C20.28 16.46 16.58 20.15 12.04 20.15C10.56 20.15 9.11 19.76 7.85 19L7.55 18.83L4.43 19.65L5.26 16.61L5.06 16.29C4.24 15 3.8 13.47 3.8 11.91C3.81 7.37 7.5 3.67 12.05 3.67M8.53 7.33C8.37 7.33 8.1 7.39 7.87 7.64C7.65 7.89 7 8.5 7 9.71C7 10.93 7.89 12.1 8 12.27C8.14 12.44 9.76 14.94 12.25 16C12.84 16.27 13.3 16.42 13.66 16.53C14.25 16.72 14.79 16.69 15.22 16.63C15.7 16.56 16.68 16.03 16.89 15.45C17.1 14.87 17.1 14.38 17.04 14.27C16.97 14.17 16.81 14.11 16.56 14C16.31 13.86 15.09 13.26 14.87 13.18C14.64 13.1 14.48 13.06 14.31 13.3C14.15 13.55 13.67 14.11 13.53 14.27C13.38 14.44 13.24 14.46 13 14.34C12.74 14.21 11.94 13.95 11 13.11C10.26 12.45 9.77 11.64 9.62 11.39C9.5 11.15 9.61 11 9.73 10.89C9.84 10.78 10 10.6 10.1 10.45C10.23 10.31 10.27 10.2 10.35 10.04C10.43 9.87 10.39 9.73 10.33 9.61C10.27 9.5 9.77 8.26 9.56 7.77C9.36 7.29 9.16 7.35 9 7.34C8.86 7.34 8.7 7.33 8.53 7.33Z"/></svg>`,
  },
  {
    key: "phone",
    label: "Phone",
    themeClass: "footer-link-card--phone",
    svgIcon: `<svg class="footer-platform-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.86 19.86 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.86 19.86 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>`,
  },
  {
    key: "email",
    label: "Email",
    themeClass: "footer-link-card--email",
    svgIcon: `<svg class="footer-platform-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="m3.5 6 8.5 6.5L20.5 6"/></svg>`,
  },
];

interface ExplosionParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vRot: number;
  life: number;
  maxLife: number;
  color: string;
}

interface DigitalRainParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  glyph: string;
  size: number;
  tailLen: number;
  life: number;
  maxLife: number;
  isBright: boolean;
}

export interface FooterControllerHooks {
  onPrepareDetonate: () => void;
  onReplayIntro: () => void;
}

/**
 * Manages the 6 multi-color social/contact link boxes, closing quote, full-width
 * horizontal Matrix dot-matrix "FAWAD" signature, and the full-screen 3D implode ->
 * charge -> Matrix pixel & digital rain explosion -> return-to-hero Easter egg.
 */
export class FooterController {
  private readonly mountEl: HTMLElement | null;
  private readonly portfolioMainEl: HTMLElement | null;
  private readonly siteHudEl: HTMLElement | null;
  private readonly detonateOverlayEl: HTMLElement | null;
  private readonly detonateCanvasEl: HTMLCanvasElement | null;
  private readonly detonateCubeStageEl: HTMLElement | null;
  private readonly detonateCubeEl: HTMLElement | null;
  private readonly hooks: FooterControllerHooks;

  private detonateBtnEl: HTMLButtonElement | null = null;
  private linkToastEl: HTMLElement | null = null;
  private isDetonating = false;
  private isDisposed = false;
  private toastTimer = 0;
  private explosionRaf = 0;
  private detonateTl: gsap.core.Timeline | null = null;

  constructor(hooks: FooterControllerHooks) {
    this.hooks = hooks;
    this.mountEl = document.getElementById("site-footer-mount");
    this.portfolioMainEl = document.getElementById("portfolio-main");
    this.siteHudEl = document.getElementById("site-hud");
    this.detonateOverlayEl = document.getElementById("detonate-overlay");
    this.detonateCanvasEl = document.getElementById("detonate-canvas") as HTMLCanvasElement | null;
    this.detonateCubeStageEl = document.getElementById("detonate-cube-stage");
    this.detonateCubeEl = document.getElementById("detonate-cube");

    this.render();
  }

  public isDetonationActive(): boolean {
    return this.isDetonating;
  }

  private render(): void {
    if (!this.mountEl) return;

    const cardsMarkup = SOCIAL_CARDS.map((card) => {
      const rawValue = SOCIAL_LINKS[card.key];
      const safeUrl = sanitizeContactUrl(rawValue);
      const isHttp = Boolean(safeUrl && /^https?:/i.test(safeUrl));
      const hrefAttr = safeUrl ? escapeHtml(safeUrl) : `#${escapeHtml(card.key)}`;
      const targetAttrs = isHttp ? `target="_blank" rel="noopener noreferrer"` : "";

      return `
        <a
          class="footer-link-card ${card.themeClass}"
          href="${hrefAttr}"
          ${targetAttrs}
          data-social-key="${card.key}"
          data-placeholder="${safeUrl ? "false" : "true"}"
          aria-label="${escapeHtml(card.label)}"
        >
          <span class="footer-link-left">
            <span class="footer-platform-badge">${card.svgIcon}</span>
            <span class="footer-link-name">${escapeHtml(card.label)}</span>
          </span>
          <span class="footer-link-arrow" aria-hidden="true">&#8599;</span>
        </a>
      `;
    }).join("");

    this.mountEl.innerHTML = `
      <div class="container footer-inner">
        <div class="footer-header">
          <span class="section-eyebrow">05 // DIRECT UPLINK &amp; CLOSING</span>
        </div>

        <div class="footer-links-grid" role="navigation" aria-label="Contact and social links">
          ${cardsMarkup}
        </div>

        <div id="footer-link-toast" class="footer-link-toast" role="status" aria-live="polite"></div>

        <p class="footer-closing-quote">
          &ldquo;You just scrolled through the blueprint. Thanks for stepping into Mir Fawad&rsquo;s universe &mdash; stay obsessed, build the impossible.&rdquo;
        </p>
      </div>

      <div class="footer-matrix-band">
        <span class="matrix-crt-overlay" aria-hidden="true"></span>
        <button
          id="fawaad-detonate-btn"
          class="fawaad-detonate-btn"
          type="button"
          aria-label="FAWAD — Click to detonate and return to hero"
        >
          <span class="fawaad-hover-tag">[ CLICK TO DETONATE ]</span>
          <span class="matrix-fawaad-22" aria-hidden="true">FAWAD</span>
        </button>
      </div>
    `;

    this.detonateBtnEl = this.mountEl.querySelector<HTMLButtonElement>("#fawaad-detonate-btn");
    this.linkToastEl = this.mountEl.querySelector<HTMLElement>("#footer-link-toast");

    this.mountEl.querySelectorAll<HTMLAnchorElement>(".footer-link-card").forEach((anchor) => {
      anchor.addEventListener("click", (e) => {
        if (anchor.dataset.placeholder === "true") {
          e.preventDefault();
          const key = (anchor.dataset.socialKey ?? "url") as SocialKey;
          const placeholder = SOCIAL_LINKS[key] ?? "YOUR_URL";
          this.showToast(`Paste your real URL in SOCIAL_LINKS.${key} (${placeholder})`);
        }
      });
    });

    this.detonateBtnEl?.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.detonate();
    });
  }

  private showToast(msg: string): void {
    if (!this.linkToastEl) return;
    if (this.toastTimer) window.clearTimeout(this.toastTimer);
    this.linkToastEl.textContent = msg;
    this.linkToastEl.classList.add("is-visible");
    this.toastTimer = window.setTimeout(() => {
      this.linkToastEl?.classList.remove("is-visible");
      this.toastTimer = 0;
    }, 3200);
  }

  public detonate(): void {
    if (this.isDisposed || this.isDetonating || !this.portfolioMainEl) return;
    this.isDetonating = true;

    this.hooks.onPrepareDetonate();

    if (prefersReducedMotion()) {
      this.hooks.onReplayIntro();
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
      this.isDetonating = false;
      return;
    }

    document.documentElement.classList.add("detonate-locked");
    document.body.classList.add("detonate-locked");
    this.portfolioMainEl.style.willChange = "transform, opacity";

    if (this.siteHudEl) {
      this.siteHudEl.classList.remove("is-active");
    }

    const overlay = this.detonateOverlayEl;
    const cubeStage = this.detonateCubeStageEl;
    const cube = this.detonateCubeEl;
    if (overlay) {
      overlay.classList.add("is-active");
      overlay.setAttribute("aria-hidden", "false");
    }
    if (cubeStage) {
      cubeStage.style.opacity = "0";
      cubeStage.style.visibility = "visible";
    }
    if (cube) {
      cube.style.willChange = "transform";
      cube.classList.remove("is-charging");
      gsap.set(cube, {
        x: 0,
        y: 0,
        scale: 0.45,
        rotationX: -24,
        rotationY: 32,
        rotationZ: 0,
      });
    }

    // Center 3D implosion exactly on current viewport center regardless of scroll offset
    const viewportCenterY = window.scrollY + window.innerHeight * 0.5;
    this.portfolioMainEl.style.transformOrigin = `50% ${viewportCenterY}px`;

    this.detonateTl?.kill();
    const tl = gsap.timeline();

    // Step 1 (0 -> 0.6s): Warp and implode visible website inward into center energy cube
    tl.to(
      this.portfolioMainEl,
      {
        scale: 0.025,
        rotationX: 24,
        rotationY: -18,
        opacity: 0.08,
        transformPerspective: 1100,
        duration: 0.58,
        ease: "power3.in",
      },
      0
    );

    if (cubeStage && cube) {
      tl.to(
        cubeStage,
        {
          opacity: 1,
          duration: 0.24,
          ease: "power2.out",
        },
        0.18
      ).to(
        cube,
        {
          scale: 1,
          rotationX: 16,
          rotationY: -38,
          duration: 0.4,
          ease: "back.out(1.4)",
        },
        0.18
      );
    }

    // Hide collapsed page inside the cube and trigger Step 2 violent charge shake (0.58s -> 0.88s)
    tl.set(this.portfolioMainEl, { opacity: 0 }, 0.58);

    if (cube) {
      const chargeObj = { power: 0 };
      tl.call(
        () => {
          cube.classList.add("is-charging");
        },
        undefined,
        0.58
      ).to(
        chargeObj,
        {
          power: 1,
          duration: 0.3,
          ease: "power2.in",
          onUpdate: () => {
            const amp = 2 + chargeObj.power * 10;
            const jitterX = (Math.random() - 0.5) * 2 * amp;
            const jitterY = (Math.random() - 0.5) * 2 * amp;
            const scaleBoost = 1 + chargeObj.power * 0.2 - Math.sin(chargeObj.power * 28) * 0.08;
            cube.style.transform = `translate3d(${jitterX.toFixed(1)}px, ${jitterY.toFixed(
              1
            )}px, 0) scale(${scaleBoost.toFixed(3)}) rotateX(${(16 + chargeObj.power * 52).toFixed(
              1
            )}deg) rotateY(${(-38 + chargeObj.power * 96).toFixed(1)}deg)`;
          },
        },
        0.58
      );
    }

    // Step 2b (0.88s -> 1.48s): Detonate cube into Matrix-green pixel shards + shockwave flash
    tl.call(
      () => {
        if (cubeStage) cubeStage.style.visibility = "hidden";
        if (cube) {
          cube.style.willChange = "auto";
          cube.classList.remove("is-charging");
        }
        this.runMatrixExplosion(() => {
          // Step 3 (After explosion clears): clean up overlay completely
          overlay?.classList.remove("is-active");
          overlay?.setAttribute("aria-hidden", "true");
          this.isDetonating = false;
        });
      },
      undefined,
      0.88
    );

    // Trigger reset back to scroll=0 & hero replay right under the bright shockwave clearing (~1.12s)
    tl.call(
      () => {
        document.documentElement.classList.remove("detonate-locked");
        document.body.classList.remove("detonate-locked");
        this.hooks.onReplayIntro();
        window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
        if (this.portfolioMainEl) {
          gsap.set(this.portfolioMainEl, { clearProps: "transform,opacity,transformOrigin,willChange" });
        }
      },
      undefined,
      1.12
    );

    this.detonateTl = tl;
  }

  private runMatrixExplosion(onComplete: () => void): void {
    const canvas = this.detonateCanvasEl;
    if (!canvas) {
      onComplete();
      return;
    }

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) {
      onComplete();
      return;
    }

    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const dpr = getTargetPixelRatio();
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const cx = w * 0.5;
    const cy = h * 0.5;
    const mobile = isMobileViewport();
    const count = mobile ? 96 : 190;
    const rainCount = mobile ? 26 : 56;
    const palette = ["#ffffff", "#d9ffe3", "#00ff41", "#00e639", "#39ff6a"];
    const glyphs = ["0", "1", "F", "A", "W", "D", "ｱ", "ｶ", "ｻ", "ﾀ", "ﾅ", "ﾐ", "ﾜ"];

    const particles: ExplosionParticle[] = Array.from({ length: count }, (_, i) => {
      const angle = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
      const speed = (mobile ? 240 : 320) + Math.random() * 880;
      return {
        x: cx + (Math.random() - 0.5) * 26,
        y: cy + (Math.random() - 0.5) * 26,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        size: 3 + Math.random() * 11,
        rot: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 14,
        life: 0,
        maxLife: 0.44 + Math.random() * 0.24,
        color: palette[i % palette.length],
      };
    });

    const rainParticles: DigitalRainParticle[] = Array.from({ length: rainCount }, (_, i) => {
      const spreadX = (Math.random() - 0.5) * w * 0.88;
      return {
        x: cx + spreadX,
        y: cy + (Math.random() - 0.5) * 90,
        vx: spreadX * (0.45 + Math.random() * 0.55),
        vy: (mobile ? 240 : 340) + Math.random() * 520,
        glyph: glyphs[i % glyphs.length],
        size: 13 + Math.floor(Math.random() * 8),
        tailLen: 26 + Math.random() * 52,
        life: 0,
        maxLife: 0.42 + Math.random() * 0.24,
        isBright: i % 4 === 0,
      };
    });

    const totalDuration = 0.62;
    const startTime = performance.now();
    let prevTime = startTime;

    const tick = (now: number) => {
      if (this.isDisposed) return;

      const elapsed = (now - startTime) / 1000;
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      const t = Math.min(1, elapsed / totalDuration);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Bright green/white shockwave flash in first ~220ms
      if (elapsed < 0.22) {
        const flashAlpha = (1 - elapsed / 0.22) * 0.78;
        const flashRadius = Math.max(w, h) * (0.3 + elapsed * 2.2);
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, flashRadius);
        grad.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha.toFixed(3)})`);
        grad.addColorStop(0.28, `rgba(0, 255, 65, ${(flashAlpha * 0.72).toFixed(3)})`);
        grad.addColorStop(1, "rgba(5, 8, 7, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      }

      // Dual neon #00FF41 shockwave rings
      const maxRingR = Math.hypot(cx, cy) * 1.15;
      const ring1R = maxRingR * (1 - Math.pow(1 - t, 2.2));
      const ring1Alpha = Math.max(0, (1 - t) * 0.88);
      ctx.beginPath();
      ctx.arc(cx, cy, ring1R, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(217, 255, 227, ${ring1Alpha.toFixed(3)})`;
      ctx.lineWidth = Math.max(1.5, (1 - t) * 7);
      ctx.stroke();

      if (t > 0.08) {
        const t2 = (t - 0.08) / 0.92;
        const ring2R = maxRingR * 0.86 * (1 - Math.pow(1 - t2, 2));
        const ring2Alpha = Math.max(0, (1 - t2) * 0.62);
        ctx.beginPath();
        ctx.arc(cx, cy, ring2R, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(0, 255, 65, ${ring2Alpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(1, (1 - t2) * 4);
        ctx.stroke();
      }

      // Flying #00FF41 pixel shards
      for (const p of particles) {
        p.life += dt;
        const pAlpha = Math.max(0, 1 - p.life / p.maxLife);
        if (pAlpha <= 0) continue;

        p.vx *= 1 - dt * 1.8;
        p.vy *= 1 - dt * 1.8;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.rot += p.vRot * dt;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = pAlpha;
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
        ctx.restore();
      }

      // Matrix digital rain particles with vertical phosphor trails
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (const r of rainParticles) {
        r.life += dt;
        const rAlpha = Math.max(0, 1 - r.life / r.maxLife);
        if (rAlpha <= 0) continue;

        r.vx *= 1 - dt * 2.1;
        r.x += r.vx * dt;
        r.y += r.vy * dt;

        ctx.globalAlpha = rAlpha * 0.45;
        ctx.strokeStyle = "#00ff41";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(r.x, r.y - r.tailLen);
        ctx.lineTo(r.x, r.y - 6);
        ctx.stroke();

        ctx.globalAlpha = rAlpha;
        ctx.fillStyle = r.isBright ? "#ffffff" : "#00ff41";
        ctx.font = `700 ${r.size}px "Share Tech Mono", monospace`;
        ctx.fillText(r.glyph, r.x, r.y);
      }
      ctx.globalAlpha = 1;

      if (t < 1) {
        this.explosionRaf = requestAnimationFrame(tick);
      } else {
        this.explosionRaf = 0;
        ctx.clearRect(0, 0, w, h);
        onComplete();
      }
    };

    this.explosionRaf = requestAnimationFrame(tick);
  }

  public dispose(): void {
    this.isDisposed = true;
    this.detonateTl?.kill();
    this.detonateTl = null;
    if (this.toastTimer) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = 0;
    }
    if (this.explosionRaf) {
      cancelAnimationFrame(this.explosionRaf);
      this.explosionRaf = 0;
    }
  }
}
