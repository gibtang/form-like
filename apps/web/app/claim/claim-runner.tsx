"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { claimGuestFormsAction } from "../create/actions";
import { loadGuestClaims, removeGuestClaims } from "@/lib/guest-claims";

type Status = "checking" | "signed-out" | "claimed" | "nothing" | "failed";

export function ClaimRunner({ authed, formParam }: { authed: boolean; formParam: string | null }) {
  const [status, setStatus] = useState<Status>(authed ? "checking" : "signed-out");
  const [claimed, setClaimed] = useState<string[]>([]);
  const ran = useRef(false);

  useEffect(() => {
    if (!authed || ran.current) return;
    ran.current = true;
    const claims = loadGuestClaims();
    if (claims.length === 0) {
      setStatus("nothing");
      return;
    }
    claimGuestFormsAction(claims)
      .then(({ claimed: ok, settled }) => {
        removeGuestClaims([...ok, ...settled]);
        setClaimed(ok);
        setStatus(ok.length > 0 ? "claimed" : "nothing");
      })
      .catch(() => setStatus("failed"));
  }, [authed]);

  const next = formParam ? `/claim?form=${formParam}` : "/claim";

  if (status === "signed-out") {
    return (
      <Panel title="Sign in to claim your forms">
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          Forms published from this browser are claimed with a key stored here. Create an account or sign in and they
          move into your dashboard — submissions included.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Link
            href={`/signup?next=${encodeURIComponent(next)}`}
            data-testid="claim-page-signup"
            className="h-9 rounded-lg bg-[var(--accent)] px-4 text-center text-sm font-medium leading-9 text-white hover:opacity-90"
          >
            Create account
          </Link>
          <Link
            href={`/login?next=${encodeURIComponent(next)}`}
            className="h-9 rounded-lg border border-[var(--border)] px-4 text-center text-sm leading-9 text-[var(--text)] hover:bg-[var(--surface)]"
          >
            Sign in
          </Link>
        </div>
      </Panel>
    );
  }

  if (status === "checking" || status === "failed") {
    return (
      <Panel title={status === "checking" ? "Checking this browser for claim keys…" : "Something went wrong"}>
        <p className="mt-2 text-sm text-[var(--text-muted)]">
          {status === "failed"
            ? "The claim attempt failed. Refresh this page to retry."
            : "Guest forms published from this browser are being moved into your account."}
        </p>
      </Panel>
    );
  }

  if (status === "claimed") {
    const missingTarget = formParam && !claimed.includes(formParam);
    return (
      <Panel title="Claimed into your account">
        <ul className="mt-3 space-y-1.5">
          {claimed.map((formId) => (
            <li key={formId} className="flex items-center justify-between gap-3 text-sm">
              <code className="truncate rounded border border-[var(--border)] px-2 py-1 text-xs">{formId}</code>
              <Link href={`/dashboard/forms/${formId}`} className="shrink-0 text-xs text-[var(--accent)] hover:underline">
                Open in dashboard →
              </Link>
            </li>
          ))}
        </ul>
        {missingTarget && (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            The form you arrived from ({formParam}) was not claimed from this browser — see below.
          </p>
        )}
        <Link href="/dashboard" className="mt-5 inline-block text-sm text-[var(--accent)] hover:underline">
          Go to dashboard →
        </Link>
      </Panel>
    );
  }

  // nothing
  return (
    <Panel title="No guest forms found in this browser">
      <p className="mt-2 text-sm text-[var(--text-muted)]">
        Guest forms are claimed with a key stored in the browser that published them. If that browser&rsquo;s storage was
        cleared, the claim key is lost: the public link keeps collecting submissions, but its results can no longer be
        reached by anyone.
      </p>
      {formParam && (
        <p className="mt-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-3 text-xs text-[var(--text-muted)]">
          This also applies to <code>{formParam}</code> if you reached this page from its public link without being its
          creator. If you published it while signed in, it is already in your dashboard.
        </p>
      )}
      <Link href="/dashboard" className="mt-5 inline-block text-sm text-[var(--accent)] hover:underline">
        Go to dashboard →
      </Link>
    </Panel>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto max-w-md p-6">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6">
        <h1 className="text-lg font-semibold text-[var(--text)]">{title}</h1>
        {children}
      </div>
    </main>
  );
}
