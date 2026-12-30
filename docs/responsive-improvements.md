# Responsive improvements

## Scrolling

The previous hook ran before the weekly timeline was mounted and used window coordinates for nested scrolling elements. The current hook waits for loading and rendering, finds scrollable ancestors, and positions the timezone-based current-time marker in the upper third of the viewport. It runs once on entry and again when Today is explicitly requested. Day headings remain visible while scrolling. Month view targets today's cell.

## Tasks

Search remains visible, filters can be expanded, and filters reset pagination. Task rows wrap into a compact layout on mobile with accessible action targets. Create and edit use a viewport-constrained native dialog with scrollable content.

## Transitions

The sidebar grid width and navigation labels transition over 250ms. The mobile drawer slides over 280ms and its backdrop fades over 200ms. Toggle colors transition over 180ms. Reduced-motion preferences disable these transitions.

## Verification

- Browser checks against the running authenticated application at 320, 375, 390, 768, 1024 and 1440px passed for Weekly Planner, Calendar, Today scrolling, task page overflow, dialog bounds and navigation toggles.
- Desktop sidebar checks measured intermediate and final widths during animation. Mobile checks exercised drawer opening and closing.
- Mobile Tasks and Weekly Planner were visually inspected.
- Frontend scroll-position tests and relevant backend task, focus and timezone tests passed. Production build passed.

The browser checks used resizable iframe viewports. Physical mobile browser chrome, pinch zoom and device-specific touch behavior were not tested. No account tasks were saved or deleted during verification.
