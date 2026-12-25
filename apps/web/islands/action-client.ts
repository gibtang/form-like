/**
 * Client side of the actions bridge: every "use server" import in a
 * hydrated client component resolves to one of these stubs (wired by the
 * Vite islands config). Calls POST to /__actions and preserve the exact
 * action semantics: FormState returns for useActionState calls, thrown
 * redirects become client navigations.
 */
export function bridgeAction(moduleKey: string, exportName: string) {
  return async (...args: unknown[]): Promise<unknown> => {
    const maybeForm = args[1] instanceof FormData ? (args[1] as FormData) : null;
    let response: Response;
    if (maybeForm) {
      const form = new FormData();
      for (const [key, value] of maybeForm.entries()) form.set(key, value);
      form.set("__prev", JSON.stringify(args[0] ?? null));
      response = await fetch(`/__actions?m=${encodeURIComponent(moduleKey)}&f=${encodeURIComponent(exportName)}`, {
        method: "POST",
        body: form,
      });
    } else {
      response = await fetch(`/__actions?m=${encodeURIComponent(moduleKey)}&f=${encodeURIComponent(exportName)}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ args }),
      });
    }
    const body = await response.json().catch(() => ({ __error: "Bad response" })) as {
      ok?: boolean;
      value?: unknown;
      __redirect?: string;
      __error?: string;
    };
    if (body.__redirect) {
      window.location.assign(body.__redirect);
      return new Promise(() => {}); // navigating away; keep pending state
    }
    if (body.__error) throw new Error(body.__error);
    return body.value ?? null;
  };
}
