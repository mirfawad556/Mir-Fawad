import { prefersReducedMotion } from "./viewportPerf";

const TARGET_WELCOME_TEXT = "Welcome to Mir Fawad's website.";
const SCRAMBLE_GLYPHS = "!<>-_\\/[]{}—=+*^?#01$%&@";

/**
 * Fast cyberpunk monospace hacker character-scramble reveal for `#welcome-micro`
 * above the 3D pixel-dot centerpiece on initial load and every intro replay.
 */
export class WelcomeScrambleController {
  private readonly textEl: HTMLElement | null;
  private rafId = 0;

  constructor() {
    this.textEl = document.getElementById("welcome-scramble-text");
  }

  public play(): void {
    if (!this.textEl) return;
    this.stop();

    if (prefersReducedMotion()) {
      this.textEl.textContent = TARGET_WELCOME_TEXT;
      return;
    }

    const target = TARGET_WELCOME_TEXT;
    const totalChars = target.length;
    const durationMs = 740;
    const startTime = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const lockedCount = Math.floor(progress * totalChars);

      let output = "";
      for (let i = 0; i < totalChars; i++) {
        const ch = target[i];
        if (ch === " ") {
          output += " ";
        } else if (i < lockedCount) {
          output += ch;
        } else if (i < lockedCount + 9) {
          output += SCRAMBLE_GLYPHS[(Math.floor(elapsed * 0.085) + i * 7) % SCRAMBLE_GLYPHS.length];
        } else {
          output += SCRAMBLE_GLYPHS[(i * 11 + Math.floor(elapsed * 0.04)) % SCRAMBLE_GLYPHS.length];
        }
      }

      if (this.textEl) {
        this.textEl.textContent = output;
      }

      if (progress < 1) {
        this.rafId = requestAnimationFrame(step);
      } else {
        this.rafId = 0;
        if (this.textEl) {
          this.textEl.textContent = target;
        }
      }
    };

    this.rafId = requestAnimationFrame(step);
  }

  public stop(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
    if (this.textEl) {
      this.textEl.textContent = TARGET_WELCOME_TEXT;
    }
  }
}
