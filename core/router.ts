// ─── core/router.ts ──────────────────────────────────────────────────────────

import { signal } from "./reactivity";

export const currentPath = signal(window.location.pathname);

const routes: Record<string, string> = {};

export function defineRoutes(map: Record<string, string>) {
  Object.assign(routes, map);
}

export function navigate(path: string) {
  if (path === window.location.pathname) return;
  window.history.pushState({}, "", path);
  currentPath.value = path;
}

export function getComponentForPath(path: string): string | null {
  // Simple exact match for now; can be expanded to regex/params
  return routes[path] || routes["*"] || null;
}

window.addEventListener("popstate", () => {
  currentPath.value = window.location.pathname;
});
