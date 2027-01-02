import * as THREE from "three";
import { NeuralCore3D } from "../NeuralCore3D";
import { escapeHtml, sanitizeContactUrl } from "../security";
import { createRafThrottle, getTargetPixelRatio, isMobileViewport } from "../viewportPerf";
import {
  ChatTurn,
  RagResult,
  RetrievedChunk,
  retrieveKnowledge,
  synthesizeGroundedAnswer,
} from "./ragEngine";

const QUICK_PROMPTS: readonly string[] = [
  "Who is Mir Fawad?",
  "PSM & PickNwear stack",
  "Education & Harvard goal",
  "Skills & Tech Stack",
  "Certifications & Hackathons",
  "Contact & Links",
];

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Escapes raw text first, then applies strict, minimal inline formatting
 * (`**bold**`, `*italic*`, bullet lines) so untrusted strings can never inject HTML.
 */
function formatSafeAnswerHtml(rawText: string): string {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const blocks: string[] = [];

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const isBullet =
      trimmed.startsWith("• ") || trimmed.startsWith("- ") || trimmed.startsWith("* ");

    const escaped = escapeHtml(trimmed)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*([^*]+?)\*/g, "<em>$1</em>");

    if (isBullet) {
      const content = escaped.replace(/^(?:•|-|\*)\s+/, "");
      blocks.push(`<div class="rag-msg-bullet"><span class="rag-bullet-dot" aria-hidden="true"></span><span>${content}</span></div>`);
    } else {
      blocks.push(`<p class="rag-msg-p">${escaped}</p>`);
    }
  }

  return blocks.join("");
}

export class RagCubeController {
  private readonly dockEl: HTMLElement | null;
  private readonly triggerBtn: HTMLButtonElement | null;
  private readonly canvasEl: HTMLCanvasElement | null;
  private readonly pillBtn: HTMLButtonElement | null;
  private readonly drawerEl: HTMLElement | null;
  private readonly messagesEl: HTMLElement | null;
  private readonly formEl: HTMLFormElement | null;
  private readonly inputEl: HTMLInputElement | null;
  private readonly sendBtn: HTMLButtonElement | null;
  private readonly closeBtn: HTMLButtonElement | null;
  private readonly clearBtn: HTMLButtonElement | null;
  private readonly modeBadgeEl: HTMLElement | null;
  private readonly neuralSlotEl: HTMLElement | null;
  private readonly slotStatusEl: HTMLElement | null;

  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private neuralCore: NeuralCore3D | null = null;

  private isPortfolioActive = false;
  private isHovered = false;
  private isOpen = false;
  private isQuerying = false;
  private isDisposed = false;

  private smoothDockT = 0;
  private activeBoost = 0;
  private prevScrollY = 0;
  private scrollVelocity = 0;
  private lastRenderElapsed = -1;
  private canvasSizeCss = 220;

  // Cached layout coordinates (updated ONLY on resize / activation — zero per-frame reflow)
  private slotDocCenterX = 0;
  private slotDocCenterY = 0;
  private slotWidth = 360;
  private dockCenterX = 0;
  private dockCenterY = 0;
  private dockScale = 0.56;
  private heroScale = 1.24;

  private readonly history: ChatTurn[] = [];
  private slotResizeObserver: ResizeObserver | null = null;

  private readonly resizeThrottle = createRafThrottle(() => {
    this.measureLayout();
    this.updateRendererSize();
  });

  private readonly handleWindowResize = (): void => {
    this.resizeThrottle.run();
  };

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (e.key === "Escape" && this.isOpen) {
      e.preventDefault();
      this.closeDrawer();
    }
  };

  constructor() {
    this.dockEl = document.getElementById("rag-cube-dock");
    this.triggerBtn = document.getElementById("rag-cube-trigger") as HTMLButtonElement | null;
    this.canvasEl = document.getElementById("rag-cube-canvas") as HTMLCanvasElement | null;
    this.pillBtn = document.getElementById("rag-dock-pill") as HTMLButtonElement | null;
    this.drawerEl = document.getElementById("rag-drawer");
    this.messagesEl = document.getElementById("rag-messages");
    this.formEl = document.getElementById("rag-form") as HTMLFormElement | null;
    this.inputEl = document.getElementById("rag-input") as HTMLInputElement | null;
    this.sendBtn = document.getElementById("rag-send-btn") as HTMLButtonElement | null;
    this.closeBtn = document.getElementById("rag-close-btn") as HTMLButtonElement | null;
    this.clearBtn = document.getElementById("rag-clear-btn") as HTMLButtonElement | null;
    this.modeBadgeEl = document.getElementById("rag-engine-badge");
    this.neuralSlotEl = document.getElementById("neural-stage-slot");
    this.slotStatusEl = this.neuralSlotEl?.querySelector<HTMLElement>(".slot-label") ?? null;

    this.initWebGLCube();
    this.bindEvents();
    this.renderWelcomeMessage();
    this.measureLayout();

    if (typeof ResizeObserver !== "undefined" && this.neuralSlotEl) {
      this.slotResizeObserver = new ResizeObserver(() => {
        this.measureLayout();
      });
      this.slotResizeObserver.observe(this.neuralSlotEl);
    }
    window.addEventListener("resize", this.handleWindowResize, { passive: true });
    window.addEventListener("keydown", this.handleKeyDown);
  }

  private initWebGLCube(): void {
    if (!this.canvasEl) return;

    try {
      const renderer = new THREE.WebGLRenderer({
        canvas: this.canvasEl,
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
      renderer.setClearColor(0x000000, 0);
      this.renderer = renderer;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30);
      camera.position.set(0, 0, 5.45);
      camera.lookAt(0, 0, 0);

      const core = new NeuralCore3D();
      scene.add(core.group);

      this.scene = scene;
      this.camera = camera;
      this.neuralCore = core;
      this.updateRendererSize();
    } catch {
      this.triggerBtn?.classList.add("is-css-fallback");
    }
  }

  private updateRendererSize(): void {
    if (!this.renderer || !this.canvasEl) return;
    const dpr = getTargetPixelRatio();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.canvasSizeCss, this.canvasSizeCss, false);
  }

  public measureLayout(): void {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    const mobile = isMobileViewport();

    // Fixed bottom-right anchor coordinates (center of the 220x220 dock box)
    const rightMargin = mobile ? 14 : Math.min(32, Math.max(18, w * 0.024));
    const bottomMargin = mobile ? 20 : Math.min(34, Math.max(20, h * 0.03));

    this.dockScale = mobile ? 0.42 : w < 1100 ? 0.50 : 0.56;
    const visualRadius = (this.canvasSizeCss * this.dockScale) * 0.5;
    this.dockCenterX = w - rightMargin - visualRadius;
    this.dockCenterY = h - bottomMargin - visualRadius - (mobile ? 44 : 22);

    if (this.dockEl) {
      this.dockEl.style.left = `${(this.dockCenterX - this.canvasSizeCss * 0.5).toFixed(1)}px`;
      this.dockEl.style.top = `${(this.dockCenterY - this.canvasSizeCss * 0.5).toFixed(1)}px`;
    }

    if (this.neuralSlotEl) {
      const rect = this.neuralSlotEl.getBoundingClientRect();
      this.slotWidth = Math.max(180, rect.width || 320);
      this.slotDocCenterX = rect.left + rect.width * 0.5;
      this.slotDocCenterY = rect.top + window.scrollY + rect.height * 0.5;
      this.heroScale = clamp(this.slotWidth / 228, 0.92, 1.48);
    } else {
      this.slotDocCenterX = w * 0.72;
      this.slotDocCenterY = h * 0.5;
      this.heroScale = 1.24;
    }
  }

  private bindEvents(): void {
    const toggle = (e: Event) => {
      e.stopPropagation();
      if (!this.isPortfolioActive) return;
      this.toggleDrawer();
    };

    this.triggerBtn?.addEventListener("click", toggle);
    this.pillBtn?.addEventListener("click", toggle);
    this.closeBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.closeDrawer();
    });
    this.clearBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      this.history.length = 0;
      this.renderWelcomeMessage();
    });

    this.triggerBtn?.addEventListener("pointerenter", () => {
      this.isHovered = true;
    });
    this.triggerBtn?.addEventListener("pointerleave", () => {
      this.isHovered = false;
    });

    this.formEl?.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = this.inputEl?.value.trim() ?? "";
      if (!q || this.isQuerying) return;
      if (this.inputEl) this.inputEl.value = "";
      void this.askQuery(q);
    });

    document.getElementById("rag-quick-prompts")?.addEventListener("click", (e) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>("[data-rag-prompt]");
      if (!target || this.isQuerying) return;
      const prompt = target.dataset.ragPrompt ?? "";
      if (prompt) {
        void this.askQuery(prompt);
      }
    });
  }

  public setPortfolioActive(active: boolean): void {
    if (this.isPortfolioActive === active) return;
    this.isPortfolioActive = active;

    if (active) {
      this.measureLayout();
      this.prevScrollY = window.scrollY;
      this.smoothDockT = smoothstep(24, 420, window.scrollY);
      this.dockEl?.classList.add("is-active");
      this.dockEl?.setAttribute("aria-hidden", "false");
      if (this.slotStatusEl) {
        this.slotStatusEl.textContent = "NEURAL_RAG // CLICK CUBE TO QUERY";
      }
    } else {
      this.closeDrawer();
      this.dockEl?.classList.remove("is-active");
      this.dockEl?.setAttribute("aria-hidden", "true");
      this.pillBtn?.classList.remove("is-visible");
      if (this.neuralCore) {
        this.neuralCore.group.visible = false;
      }
    }
  }

  public toggleDrawer(): void {
    if (this.isOpen) {
      this.closeDrawer();
    } else {
      this.openDrawer();
    }
  }

  public openDrawer(): void {
    if (!this.drawerEl || this.isOpen) return;
    this.isOpen = true;
    this.drawerEl.classList.add("is-open");
    this.drawerEl.setAttribute("aria-hidden", "false");
    this.triggerBtn?.setAttribute("aria-expanded", "true");
    this.pillBtn?.setAttribute("aria-expanded", "true");
    window.setTimeout(() => {
      this.inputEl?.focus({ preventScroll: true });
    }, 140);
  }

  public closeDrawer(): void {
    if (!this.drawerEl || !this.isOpen) return;
    this.isOpen = false;
    this.drawerEl.classList.remove("is-open");
    this.drawerEl.setAttribute("aria-hidden", "true");
    this.triggerBtn?.setAttribute("aria-expanded", "false");
    this.pillBtn?.setAttribute("aria-expanded", "false");
  }

  public update(
    dt: number,
    elapsed: number,
    scrollNormalized: number,
    heroPresence: number,
    pointer: THREE.Vector2,
    scrollY = 0
  ): void {
    if (!this.isPortfolioActive || this.isDisposed || !this.dockEl) return;

    const rawVel = (scrollY - this.prevScrollY) / Math.max(0.008, dt);
    this.prevScrollY = scrollY;
    this.scrollVelocity += (rawVel - this.scrollVelocity) * (1 - Math.exp(-dt * 10));
    const scrollBobY = clamp(this.scrollVelocity * 0.012, -11, 11);

    // Smoothly transition cube from Hero slot down to bottom-right fixed hang-position
    const scrollDockTarget = Math.max(
      smoothstep(24, 420, scrollY),
      smoothstep(0.12, 0.88, 1 - heroPresence)
    );
    this.smoothDockT += (scrollDockTarget - this.smoothDockT) * (1 - Math.exp(-dt * 9.5));
    const dockT = this.smoothDockT;

    const heroViewX = this.slotDocCenterX;
    const heroViewY = this.slotDocCenterY;

    const curX = heroViewX + (this.dockCenterX - heroViewX) * dockT;
    const curY = heroViewY + (this.dockCenterY - heroViewY) * dockT;
    const ambientHoverY = Math.sin(elapsed * 1.95) * (dockT > 0.5 ? 3.5 : 1.5);

    const dx = curX - this.dockCenterX;
    const dy = curY - this.dockCenterY + scrollBobY * dockT + ambientHoverY;
    const curScale = this.heroScale + (this.dockScale - this.heroScale) * dockT;

    this.dockEl.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(
      2
    )}px, 0) scale(${curScale.toFixed(4)})`;

    if (this.pillBtn) {
      const showPill = dockT > 0.45 && !this.isOpen;
      this.pillBtn.classList.toggle("is-visible", showPill);
    }

    // Boost cube energy on hover, open drawer, or active RAG query
    const targetBoost = this.isQuerying ? 1.0 : this.isOpen ? 0.72 : this.isHovered ? 0.55 : 0.0;
    this.activeBoost += (targetBoost - this.activeBoost) * (1 - Math.exp(-dt * 8));

    if (this.renderer && this.scene && this.camera && this.neuralCore) {
      // Cap secondary floating cube WebGL pass at ~30fps on mobile to keep main thread fluid
      if (isMobileViewport() && elapsed - this.lastRenderElapsed < 0.032) {
        return;
      }
      this.lastRenderElapsed = elapsed;
      const continuousScrollAngle = scrollNormalized * Math.PI * 5.2;
      this.neuralCore.update(
        elapsed,
        1,
        1,
        continuousScrollAngle,
        pointer,
        new THREE.Vector3(0, 0, 0),
        1.14,
        this.activeBoost
      );
      this.renderer.render(this.scene, this.camera);
    }
  }

  private renderWelcomeMessage(): void {
    if (!this.messagesEl) return;
    this.messagesEl.innerHTML = "";

    const quickPromptsHtml = QUICK_PROMPTS.map(
      (q) =>
        `<button type="button" class="rag-prompt-chip" data-rag-prompt="${escapeHtml(q)}">${escapeHtml(q)}</button>`
    ).join("");

    const welcomeCard = document.createElement("div");
    welcomeCard.className = "rag-msg rag-msg--assistant";
    welcomeCard.innerHTML = `
      <div class="rag-msg-meta">
        <span class="rag-msg-role">NEURAL_RAG // INDEXED DOSSIER</span>
        <span class="rag-msg-stat">17 VECTOR CHUNKS READY</span>
      </div>
      <div class="rag-msg-body">
        <p class="rag-msg-p">Ask anything about <strong>Mir Fawad</strong> — projects (<strong>PickNwear</strong>, <strong>PSM Oil India</strong>, <strong>CYCR</strong>, <strong>TrackSpeed</strong>, <strong>Line Follower Robot</strong>), LPU BCA &amp; Harvard MS goal, full tech stack, certifications, hackathons, or contact info.</p>
      </div>
      <div id="rag-quick-prompts" class="rag-quick-prompts">${quickPromptsHtml}</div>
    `;
    this.messagesEl.appendChild(welcomeCard);
  }

  private appendUserMessage(text: string): void {
    if (!this.messagesEl) return;
    const msg = document.createElement("div");
    msg.className = "rag-msg rag-msg--user";
    msg.innerHTML = `
      <div class="rag-msg-body">
        <p class="rag-msg-p">${escapeHtml(text)}</p>
      </div>
    `;
    this.messagesEl.appendChild(msg);
    this.scrollChatToBottom();
  }

  private appendPendingMessage(): HTMLElement | null {
    if (!this.messagesEl) return null;
    const pending = document.createElement("div");
    pending.className = "rag-msg rag-msg--assistant is-loading";
    pending.innerHTML = `
      <div class="rag-msg-meta">
        <span class="rag-msg-role">NEURAL_RAG // RETRIEVING</span>
      </div>
      <div class="rag-typing-row">
        <span class="rag-typing-dot"></span>
        <span class="rag-typing-dot"></span>
        <span class="rag-typing-dot"></span>
        <span class="rag-typing-label">Scanning vector + BM25 chunks…</span>
      </div>
    `;
    this.messagesEl.appendChild(pending);
    this.scrollChatToBottom();
    return pending;
  }

  private renderResultIntoNode(node: HTMLElement, result: RagResult): void {
    node.classList.remove("is-loading");

    const modeLabel =
      result.mode === "workers-ai"
        ? `WORKERS AI + RAG (${result.model?.split("/").pop() ?? "LLM"})`
        : "HYBRID VECTOR + BM25 RAG";

    if (this.modeBadgeEl) {
      this.modeBadgeEl.textContent =
        result.mode === "workers-ai" ? "EDGE AI + RAG" : "HYBRID RAG";
    }

    const sourcesHtml = result.retrieved
      .slice(0, 4)
      .map(
        (r: RetrievedChunk) =>
          `<span class="rag-source-pill" title="${escapeHtml(r.chunk.title)}">${escapeHtml(
            r.chunk.title
          )} <em>${Math.round(r.confidence * 100)}%</em></span>`
      )
      .join("");

    const safeLinks = result.links
      .map((l) => ({ label: l.label, safeUrl: sanitizeContactUrl(l.url) }))
      .filter((l): l is { label: string; safeUrl: string } => Boolean(l.safeUrl));

    const linksHtml =
      safeLinks.length > 0
        ? `<div class="rag-msg-links">${safeLinks
            .map((l) => {
              const isHttp = /^https?:/i.test(l.safeUrl);
              const attrs = isHttp ? `target="_blank" rel="noopener noreferrer"` : "";
              return `<a class="rag-link-btn" href="${escapeHtml(l.safeUrl)}" ${attrs}>${escapeHtml(
                l.label
              )} &#8599;</a>`;
            })
            .join("")}</div>`
        : "";

    node.innerHTML = `
      <div class="rag-msg-meta">
        <span class="rag-msg-role">${escapeHtml(modeLabel)}</span>
        <span class="rag-msg-stat">${result.latencyMs}ms</span>
      </div>
      <div class="rag-msg-body">${formatSafeAnswerHtml(result.answer)}</div>
      ${linksHtml}
      ${
        sourcesHtml
          ? `<div class="rag-sources-wrap"><span class="rag-sources-label">RETRIEVED CONTEXT:</span><div class="rag-sources-list">${sourcesHtml}</div></div>`
          : ""
      }
    `;

    this.scrollChatToBottom();
  }

  private scrollChatToBottom(): void {
    if (!this.messagesEl) return;
    requestAnimationFrame(() => {
      if (this.messagesEl) {
        this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
      }
    });
  }

  public async askQuery(rawQuery: string): Promise<void> {
    const query = rawQuery.trim().slice(0, 500);
    if (!query || this.isQuerying || this.isDisposed) return;

    this.isQuerying = true;
    if (this.sendBtn) this.sendBtn.disabled = true;

    this.appendUserMessage(query);
    const pendingNode = this.appendPendingMessage();

    const tStart = performance.now();
    const retrieved = retrieveKnowledge(query, 4);
    let finalResult: RagResult | null = null;

    // Try Cloudflare Workers AI edge RAG endpoint first (same-origin `/api/rag`)
    try {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 12000);
      const resp = await fetch("/api/rag", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query,
          history: this.history.slice(-4),
        }),
        signal: controller.signal,
      });
      window.clearTimeout(timer);

      if (resp.ok) {
        const data = (await resp.json()) as {
          answer?: string;
          model?: string;
          mode?: string;
          retrievedIds?: string[];
        };
        if (data.answer && data.answer.trim().length > 0) {
          finalResult = {
            answer: data.answer.trim(),
            retrieved,
            links: synthesizeGroundedAnswer(query, retrieved).links,
            mode: data.mode === "workers-ai" ? "workers-ai" : "local-hybrid-rag",
            model: data.model,
            latencyMs: Math.max(1, Math.round(performance.now() - tStart)),
          };
        }
      }
    } catch {
      // Expected offline / local vite dev fallback — handled silently by local Hybrid RAG
    }

    if (!finalResult) {
      finalResult = synthesizeGroundedAnswer(query, retrieved);
    }

    if (!this.isDisposed && pendingNode) {
      this.renderResultIntoNode(pendingNode, finalResult);
      this.history.push({ role: "user", content: query });
      this.history.push({ role: "assistant", content: finalResult.answer });
      if (this.history.length > 10) {
        this.history.splice(0, this.history.length - 10);
      }
    }

    this.isQuerying = false;
    if (this.sendBtn) this.sendBtn.disabled = false;
  }

  public dispose(): void {
    this.isDisposed = true;
    this.resizeThrottle.cancel();
    this.slotResizeObserver?.disconnect();
    this.slotResizeObserver = null;
    window.removeEventListener("resize", this.handleWindowResize);
    window.removeEventListener("keydown", this.handleKeyDown);
    this.neuralCore?.dispose();
    this.renderer?.dispose();
  }
}
