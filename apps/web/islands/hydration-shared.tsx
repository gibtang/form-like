import { hydrateRoot } from "react-dom/client";
import type { ReactNode } from "react";

/**
 * Shared island bootstrap: each entry script carries its args in
 * data-island-args; hydration targets document.body so the client tree must
 * mirror the server render exactly (React 19 recovers any drift by
 * re-rendering the island client-side).
 */
export function islandArgs(): unknown {
  const script = document.querySelector('script[data-island-args]');
  const raw = script?.getAttribute("data-island-args");
  return raw ? JSON.parse(raw) : {};
}

export function hydrateIsland(name: string, render: (args: unknown) => ReactNode): void {
  // Only hydrate when the worker injected the island bootstrap; plain SSR
  // or Node test imports stay inert.
  if (!document.querySelector("script[data-island-args]")) return;
  const args = islandArgs();
  hydrateRoot(document.body, render(args));
  void name;
}

export const hydrateRootIfMounted = hydrateIsland;
