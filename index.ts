// ─── index.ts — Hypr Framework Public API ────────────────────────────────────

export { signal, computed, effect, watch, nextTick } from "./core/reactivity";
export type { Signal } from "./core/reactivity";
export { defineComponent, mount, autoMount } from "./core/component";
export { defineRoutes, navigate, currentPath } from "./core/router";

export const VERSION = "0.3.0";
