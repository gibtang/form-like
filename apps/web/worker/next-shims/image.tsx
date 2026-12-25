import type { CSSProperties } from "react";

/**
 * next/image replacement for Hono SSR of form-like's pages. The marketing
 * imagery is plain static assets under /images/, so this renders a regular
 * <img> at the same src (the Next optimizer URL /_next/image?... is not part
 * of the worker); layout flags map to the inline styles Next applies.
 */
type ImageProps = {
  src: string;
  alt: string;
  fill?: boolean;
  priority?: boolean;
  sizes?: string;
  quality?: number;
  style?: CSSProperties;
  className?: string;
};

export default function Image({ src, alt, fill, priority, sizes, quality: _quality, style, className }: ImageProps) {
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      sizes={fill ? sizes : undefined}
      loading={priority ? "eager" : "lazy"}
      fetchPriority={priority ? "high" : undefined}
      style={fill ? { position: "absolute", height: "100%", width: "100%", inset: 0, color: "transparent", ...style } : style}
    />
  );
}
