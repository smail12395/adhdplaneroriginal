import { useCallback, useEffect } from "react";
import { todayKey } from "../lib/calendarUtils.js";

function scrollContainer(element) {
  let node = element.parentElement;
  while (node && node !== document.documentElement) {
    const style = window.getComputedStyle(node);
    if (style.overflowY === "auto" || style.overflowY === "scroll") return node;
    node = node.parentElement;
  }
  return window;
}

export function useTodayScroll({ dateKeys = [], timeZone, enabled = true }) {
  const scrollToToday = useCallback((key = todayKey(timeZone)) => {
    const el = document.querySelector(`[data-day="${key}"]`);
    if (!el) return;
    const nowLine = el.querySelector(".now-line");
    let targetTop;
    if (nowLine) {
      const rect = nowLine.getBoundingClientRect();
      targetTop = window.scrollY + rect.top - 140;
    } else {
      const rect = el.getBoundingClientRect();
      targetTop = window.scrollY + rect.top;
    }
    const container = scrollContainer(el);
    if (container === window) {
      window.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" });
      return;
    }
    const rect = el.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    container.scrollTo({
      top: container.scrollTop + rect.top - containerRect.top - 140,
      behavior: "smooth"
    });
  }, [timeZone]);

  useEffect(() => {
    if (!enabled) return;
    const today = todayKey(timeZone);
    if (dateKeys.includes(today)) scrollToToday(today);
  }, [dateKeys.join(","), timeZone, scrollToToday, enabled]);

  return scrollToToday;
}
