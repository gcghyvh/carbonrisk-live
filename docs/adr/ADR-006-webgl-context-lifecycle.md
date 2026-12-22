# ADR-006: Strict WebGL Context Lifecycle & 2D Fallback

- **Status:** Accepted
- **Date:** 2026-12-21

## Context
Combining MapLibre GL JS and deck.gl 3D extruded layers can exhaust browser WebGL contexts on consumer hardware or trigger crashes across SPA route transitions.

## Decision
Attach a `webglcontextlost` event listener on the MapLibre canvas that gracefully switches to a 2D circle/vector view, and explicitly finalize/dispose deck.gl instances and MapLibre maps during React component unmount (`useEffect` cleanup).

## Rejected Alternatives
Keeping hidden WebGL canvases mounted in DOM across tabs.

## Rationale
Prevents GPU memory leaks, handles context loss cleanly on low-end laptops, and preserves Gate 5 performance and stability budgets.

## Reversal Conditions
Universal browser support for automatic WebGL context reclamation across all target engines.
