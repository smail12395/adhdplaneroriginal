export function timelineScrollPosition({ target, container, scrollTop, scrollLeft, clientTop, clientLeft, clientHeight, clientWidth }) {
  const top = container.top + clientTop;
  const left = container.left + clientLeft;
  let nextLeft = scrollLeft;
  if (target.left < left) nextLeft += target.left - left;
  else if (target.right > left + clientWidth) nextLeft += target.right - left - clientWidth;
  return { top: Math.max(0, scrollTop + target.top - top - clientHeight / 3), left: Math.max(0, nextLeft) };
}
