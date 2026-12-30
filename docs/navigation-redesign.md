# Responsive navigation redesign

## Root causes

The shared shell used a 650px breakpoint and reset sidebar state on every resize. Its grid retained desktop sizing when the sidebar was collapsed. Global responsive rules and inline layout rules competed over sidebar positioning. Overview and Profile used separate navigation markup, so they missed shared mobile behavior and some destinations.

## Implementation

- A single PageShell owns workspace destinations and uses router active-link detection.
- At 1024px and above, a sticky 248px sidebar can collapse to 76px. The grid gives the remaining width to content.
- At 768–1023px, a 220px sidebar supports the same compact state. The initial compact preference defaults to on for tablet.
- Below 768px, a flex header separates the menu, brand and title. The full-viewport drawer uses 100dvh, scrolls vertically and closes on navigation, Escape or backdrop interaction. Background scrolling is restored on close.
- Compact preference is saved locally. Dark theme uses existing appearance variables. The drawer has dialog semantics, focus containment and focus restoration.

## Files

- frontend/src/components/PageShell.jsx
- frontend/src/components/navigation.css
- frontend/src/pages/Dashboard.jsx
- frontend/src/pages/Profile.jsx
- frontend/src/styles.css
- frontend/src/App.jsx

## Verification

The production Vite build passed. A temporary browser preview harness rendered the actual PageShell with sample content. Browser checks passed at 320, 360, 375, 390, 414, 430, 768, 900, 1024, 1280, 1440 and 1920 pixels. Checks covered document horizontal overflow, mobile menu/brand overlap, drawer width and Escape, desktop/tablet toggle width, link navigation and active links. The harness also switched the theme. The temporary harness was removed after testing.

The browser preview showed the mobile header and full-width drawer. Screenshots were viewed in the browser session; separate screenshot files were not saved.

## Remaining limits

The current application has no separate role-specific navigation configuration to exercise. Full visual contrast and screen-reader testing remain useful follow-ups.

## Live account verification

- Signed in with the provided test account after starting the local backend. The initial attempt returned 500 while the API was unavailable.
- Navigated to Brain Dump, Focus, Tasks, Calendar, Daily Planner, Weekly Planner, Profile and Overview. Each destination loaded.
- Reloaded Overview and confirmed the session was restored.
- Viewed the authenticated mobile drawer and expanded and collapsed the tablet sidebar.
- Previewed dark and light themes in Profile without saving a preference change.
- Logged out and confirmed the sign-in page appeared. The logout API returned 200.
- No tasks or profile changes were saved during testing.

Browser screenshots were viewed during testing. Standalone screenshot files were not produced.
