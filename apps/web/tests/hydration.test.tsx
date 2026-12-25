// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react";

/**
 * Hydration test (happy-dom): the interactive island mounts in a real DOM
 * and its fill flow reaches the exact POST contract the worker serves. No
 * Next runtime — the same way the Hono worker's /hono/*.js entries hydrate.
 */
import { PublicFormIsland } from "../islands/public-form";

const definition = {
  title: "Feedback",
  description: null,
  fields: [
    { fieldId: "fld_name", type: "short_text", label: "Name", description: null, required: true, options: null, ratingMax: null, conditionalRule: null, placeholder: null },
    { fieldId: "fld_color", type: "single_choice", label: "Color", description: null, required: false, options: [{ optionId: "opt_red", label: "Red" }], ratingMax: null, conditionalRule: null, placeholder: null },
  ],
};

function setValue(input: Element, value: string): void {
  const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  setter?.call(input, value);
  input.dispatchEvent(new Event("input", { bubbles: true }));
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

async function clickButtonWithText(text: string): Promise<void> {
  const button = [...document.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
  expect(button, `button ${text} not found`).toBeTruthy();
  await act(async () => {
    button!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("public form island hydration", () => {
  let root: Root;

  it("mounts the fill flow and reaches the POST contract", async () => {
    document.body.innerHTML = `<div id="root"></div>`;
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, submissionId: "sub_1" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(
        <PublicFormIsland formId="frm_live" versionId="ver_live" definition={definition} />,
      );
    });

    // Interactive controls rendered (SSR-markup compatible tree)
    expect(document.querySelectorAll("input, button").length).toBeGreaterThan(0);

    const nameInput = document.querySelector("input")!;
    await act(async () => {
      setValue(nameInput, "Ada");
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await clickButtonWithText("Submit");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]! as unknown as [string, RequestInit];
    expect(url).toBe("/api/f/frm_live/submit");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      versionId: "ver_live",
      answers: { fld_name: "Ada" },
    });
    expect(document.body.textContent).toContain("Thanks — your response was recorded");
  });

  it("surfaces the server validation contract on an empty required field", async () => {
    document.body.innerHTML = `<div id="root"></div>`;
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      ok: false,
      error: "validation_failed",
      issues: [{ fieldId: "fld_name", message: "This field is required." }],
    }), { status: 400, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetchMock);
    root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(<PublicFormIsland formId="frm_live" versionId="ver_live" definition={definition} />);
    });
    await clickButtonWithText("Submit");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(document.body.textContent).toContain("This field is required.");
  });
});
