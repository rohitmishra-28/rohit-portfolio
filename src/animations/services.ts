import { byAnim, conditions, gsap, onEnter } from "./gsap";

/**
 * 04 — Services. Calm and readable: the heading unmasks with the intro and
 * button just behind it, then each service row rises into place as it
 * scrolls in, and the toolkit fades up last. No pinning.
 */
export function servicesAnimation(scope: HTMLElement, mm: gsap.MatchMedia) {
  const $ = byAnim(scope);

  mm.add(conditions, () => {
    onEnter(scope, "top 75%")
      .from($("marker"), { autoAlpha: 0, y: 12, duration: 0.5 })
      .from(scope.querySelectorAll('[data-anim="mask"] > span'), { yPercent: 110, duration: 0.9, stagger: 0.12 }, 0.1)
      .from($("intro"), { autoAlpha: 0, y: 16, duration: 0.6 }, 0.35)
      .from($("cta"), { autoAlpha: 0, y: 16, duration: 0.6 }, 0.45);

    $("service").forEach((row) => {
      onEnter(row, "top 88%").from(row, { autoAlpha: 0, y: 28, duration: 0.7 });
    });

    onEnter($("toolkit")[0], "top 85%").from($("toolkit")[0], { autoAlpha: 0, y: 24, duration: 0.7 });
  });
}
