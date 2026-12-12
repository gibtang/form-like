import Link from "next/link";

const guides = [
  {
    href: "/html-form-to-email",
    label: "HTML form to email",
    blurb: "Point a plain HTML form at Form-like's endpoint and get submissions in your inbox.",
  },
  {
    href: "/form-backend-for-static-sites",
    label: "Static-site form backend",
    blurb: "Add form handling to any static site without server code.",
  },
  {
    href: "/web3forms-alternative",
    label: "Web3Forms alternative",
    blurb: "How Form-like compares with Web3Forms for static-site forms.",
  },
  {
    href: "/formspree-alternative",
    label: "Formspree alternative",
    blurb: "How Form-like compares with Formspree on limits and pricing.",
  },
] as const;

/**
 * Related-links block for the SEO guide cluster (issue #55): every guide page
 * renders the other three so the cluster is interlinked.
 */
export function RelatedGuides({ current }: { current: (typeof guides)[number]["href"] }) {
  return (
    <section className="space-y-2 text-sm">
      <h2 className="font-semibold">Related guides</h2>
      <ul className="space-y-2">
        {guides
          .filter((guide) => guide.href !== current)
          .map((guide) => (
            <li key={guide.href}>
              <Link href={guide.href} className="text-[var(--accent)] hover:underline">
                {guide.label}
              </Link>{" "}
              — {guide.blurb}
            </li>
          ))}
      </ul>
    </section>
  );
}
