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
import { DashboardFormIsland } from "../islands/dashboard-form";
import { SchemaConverterIsland } from "../islands/schema-converter";

const definition = {
  title: "Feedback",
  description: null,
  fields: [
    { fieldId: "fld_name", type: "short_text" as const, label: "Name", description: null, required: true, options: null, ratingMax: null, conditionalRule: null, placeholder: null },
    { fieldId: "fld_color", type: "single_choice", label: "Color", description: null, required: false, options: [{ optionId: "opt_red", label: "Red" }], ratingMax: null, conditionalRule: null, placeholder: null },
  ],
};

function setValue(input: Element, value: string): void {
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(input, value);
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

let root: Root;

describe("public form island hydration", () => {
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


const SAMPLE_SCHEMA = JSON.stringify({
  $schema: "https://form-like.com/schemas/form-input.schema.json",
  title: "Contact form",
  type: "object",
  properties: {
    email: { type: "string", title: "Email", format: "email" },
  },
  required: ["email"],
});

const EDITOR_PROPS = {
  mode: "owner",
  formId: "frm_live",
  initialDefinition: {
    title: "Feedback",
    description: null,
    fields: [
      { fieldId: "fld_name", type: "short_text" as const, label: "Name", description: null, required: true, options: null, ratingMax: null, conditionalRule: null, placeholder: null },
    ],
  },
  notifyEmail: null,
  notifyEnabled: true,
  notifyDisabledReason: null,
  endpoint: { enabled: false, hasKey: false, whitelist: [] },
  embed: { pro: false },
  origin: "https://form-like.com",
  lifecycle: { status: "published", latestVersionNumber: 1, publicUrl: "https://form-like.com/f/frm_live", title: "Feedback" },
};

describe("dashboard editor island", () => {
  it("mounts and saves a draft through the actions bridge", async () => {
    document.body.innerHTML = `<div id="root"></div>`;
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("/__actions")) {
        return new Response(JSON.stringify({ ok: true, value: { ok: true } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response("{}", { status: 200 });
    });
    vi.stubGlobal("fetch", fetchMock);

    root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(<DashboardFormIsland {...{ ...EDITOR_PROPS, mode: "owner" as const }} />);
    });
    expect(document.body.textContent).toContain("Save draft");

    const nameInput = [...document.querySelectorAll("input")]
      .find((i) => (i as HTMLInputElement).value === "Name")!;
    await act(async () => {
      setValue(nameInput, "Full name");
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    await clickButtonWithText("Save draft");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
    const bridgeCall = fetchMock.mock.calls.find(([u]) => String(u).includes("/__actions"));
    expect(bridgeCall, "actions bridge call missing").toBeTruthy();
    const [url, init] = bridgeCall! as unknown as [string, RequestInit];
    expect(url).toContain("m=app%2Fdashboard%2Factions");
    expect(url).toContain("f=updateDraftAction");
    const body = JSON.parse(String(init.body)) as { args: unknown[] };
    expect(body.args[0]).toBe("frm_live");
    expect(body.args[1]).toMatchObject({ title: "Feedback" });
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  });
});

describe("schema converter island", () => {
  it("runs paste → convert → export client-side", async () => {
    document.body.innerHTML = `<div id="root"></div>`;
    root = createRoot(document.getElementById("root")!);
    await act(async () => {
      root.render(<SchemaConverterIsland authed={false} origin="https://form-like.com" />);
    });

    const textarea = document.querySelector("textarea")!;
    await act(async () => {
      setValue(textarea, SAMPLE_SCHEMA);
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    await clickButtonWithText("Convert schema");

    // Preview renders an interactive control for the email field.
    expect(document.querySelector("input")).toBeTruthy();
    // Export panel shows the converted JSON Schema for copy/reuse.
    const exportArea = document.querySelector('textarea[aria-label="Converted JSON Schema"]') as HTMLTextAreaElement | null;
    expect(exportArea).toBeTruthy();
    expect(exportArea!.value).toContain('"email"');
    expect(exportArea!.value).toContain('"required"');
  });
});
