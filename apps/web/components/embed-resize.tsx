"use client";

import { useEffect } from "react";

/**
 * postMessage resize sender for embedded forms (issue #70). Reports the
 * document height to the host page so SDK hosts (@form-like/html) can size
 * the iframe automatically. The payload shape is the documented contract in
 * packages/html/src/index.js: { source: "form-like", type:
 * "formlike:resize", height }. Only a height crosses the boundary — never
 * submission or account data — so posting with targetOrigin "*" is safe;
 * receivers must verify event.origin (the SDK does).
 */
export function EmbedResizeReporter() {
  useEffect(() => {
    if (window.parent === window) return;

    let lastHeight = 0;
    function report(): void {
      const height = Math.ceil(document.documentElement.scrollHeight);
      if (height === lastHeight) return;
      lastHeight = height;
      window.parent.postMessage(
        { source: "form-like", type: "formlike:resize", height },
        "*",
      );
    }

    report();
    const observer = new ResizeObserver(report);
    observer.observe(document.body);
    return () => observer.disconnect();
  }, []);

  return null;
}
