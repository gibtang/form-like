/**
 * "Powered by form-like" embed attribution (issue #53): rendered on the Free
 * plan, suppressed on Pro. The absence of rel="nofollow" means search
 * engines follow the link — that is the dofollow embed loop the issue asks
 * for; a literal rel="dofollow" is not a real directive.
 */
export function EmbedAttribution({ pro }: { pro: boolean }) {
  if (pro) return null;
  return (
    <p className="pt-2 text-center text-xs" data-testid="embed-attribution">
      <a
        href="https://form-like.com"
        target="_blank"
        rel="noopener noreferrer"
        className="text-[var(--text-muted)] hover:text-[var(--text)]"
      >
        Powered by <span className="font-medium text-[var(--text)]">form-like</span>
      </a>
    </p>
  );
}
