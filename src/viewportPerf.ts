/**
 * Shared responsive viewport, capped DPR, and IntersectionObserver helpers
 * keeping mobile rendering crisp at 60fps while pausing off-screen loops.
 */

export const MOBILE_BREAKPOINT_PX = 768;

export function isMobileViewport(): boolean {
  return window.innerWidth < MOBILE_BREAKPOINT_PX;
}

/**
 * Clamp canvas/WebGL devicePixelRatio to 1 on phones (< 768px) and 1.5 on desktop
 * to prevent GPU fill-rate stalls while staying sharp.
 */
export function getTargetPixelRatio(): number {
  const rawDpr = window.devicePixelRatio || 1;
  return isMobileViewport() ? 1 : Math.min(rawDpr, 1.5);
}

/**
 * Observe a section or canvas element and notify when it enters or leaves view
 * (also pausing automatically while the browser tab is backgrounded).
 */
export function observeSectionVisibility(
  el: Element | null,
  onVisibilityChange: (isVisible: boolean) => void,
  rootMargin = "120px 0px"
): () => void {
  if (!el) {
    return () => {};
  }

  let isIntersecting = true;

  const emit = () => {
    onVisibilityChange(isIntersecting && !document.hidden);
  };

  let observer: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== "undefined") {
    observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === el) {
            isIntersecting = entry.isIntersecting;
          }
        }
        emit();
      },
      { rootMargin, threshold: 0.01 }
    );
    observer.observe(el);
  }

  const handleVisibilityChange = () => {
    emit();
  };
  document.addEventListener("visibilitychange", handleVisibilityChange);

  return () => {
    observer?.disconnect();
    document.removeEventListener("visibilitychange", handleVisibilityChange);
  };
}

/**
 * Returns true when the user prefers reduced motion in OS/browser accessibility settings.
 */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Throttle high-frequency callbacks (resize/scroll) to at most once per animation frame.
 */
export function createRafThrottle(callback: () => void): { run: () => void; cancel: () => void } {
  let rafId = 0;
  return {
    run: () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        callback();
      });
    },
    cancel: () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    },
  };
}

