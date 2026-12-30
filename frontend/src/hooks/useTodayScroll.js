import { useCallback, useLayoutEffect, useRef } from "react";
import { todayKey } from "../lib/calendarUtils.js";
import { timelineScrollPosition } from "../lib/scrollPosition.js";

function scrollParents(element) {
  const parents = [];
  for (let node = element.parentElement; node && node !== document.documentElement; node = node.parentElement) {
    if (node === document.scrollingElement || node === document.body) continue;
    const style = getComputedStyle(node);
    if (/(auto|scroll|overlay)/.test(style.overflowY + " " + style.overflowX) &&
        (node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth)) parents.push(node);
  }
  return parents;
}

export function useTodayScroll({ dateKeys = [], timeZone, enabled = true }) {
  const didScroll = useRef(false);
  const pending = useRef(false);
  const scrollToToday = useCallback((key = todayKey(timeZone), smooth = true) => {
    const day = document.querySelector(`[data-day="${key}"]`);
    if (!day) { if (smooth) pending.current = true; return false; }
    pending.current = false;
    const target = day.querySelector(".now-line") || day;
    const behavior = smooth && !matchMedia("(prefers-reduced-motion: reduce)").matches ? "smooth" : "instant";
    // Reveal the target inside each scrolling ancestor, from the inside out.
    for (const parent of scrollParents(target)) {
      const rect = target.getBoundingClientRect();
      const box = parent.getBoundingClientRect();
      parent.scrollTo({
        ...timelineScrollPosition({ target: rect, container: box, scrollTop: parent.scrollTop,
          scrollLeft: parent.scrollLeft, clientTop: parent.clientTop, clientLeft: parent.clientLeft,
          clientHeight: parent.clientHeight, clientWidth: parent.clientWidth }),
        behavior: "instant"
      });
    }
    const rect = target.getBoundingClientRect();
    const viewportHeight = window.visualViewport?.height || window.innerHeight;
    window.scrollTo({ top: Math.max(0, window.scrollY + rect.top - viewportHeight / 3), behavior });
    return true;
  }, [timeZone]);

  const keys = dateKeys.join(",");
  useLayoutEffect(() => {
    if (!enabled || (didScroll.current && !pending.current) || !keys.split(",").includes(todayKey(timeZone))) return;
    let second;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => {
        if (scrollToToday(undefined, false)) didScroll.current = true;
      });
    });
    return () => { cancelAnimationFrame(first); if (second) cancelAnimationFrame(second); };
  }, [enabled, keys, timeZone, scrollToToday]);

  return scrollToToday;
}
