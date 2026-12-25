import type { ComponentType } from "react";

/**
 * next/dynamic replacement for the Hono worker. Code-split client chunks
 * have no loader in a non-Next runtime, so SSR renders the loading fallback
 * (or nothing); interactivity for these islands is a phase-2 concern.
 */
export default function dynamic(
  _loader: () => Promise<{ default: ComponentType }>,
  options?: { loading?: ComponentType },
): ComponentType {
  const Fallback = options?.loading;
  return function DynamicShim() {
    return Fallback ? <Fallback /> : null;
  };
}
