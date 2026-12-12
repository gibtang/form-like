"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth-user";
import { connectDb } from "@/lib/db";
import { Form, FormVersion, GUEST_OWNER_PREFIX, isGuestOwner } from "@/lib/models";
import { c32hex, isId, newId } from "@/lib/ids";
import { sha256Hex, randomToken } from "@/lib/crypto";
import { hashEndpointKey, newEndpointKey } from "@/lib/endpoint";
import { gaEvent } from "@/lib/analytics";
import { validateFormDefinition, type FormDefinition, type DefinitionIssue } from "@/lib/form-schema";
import { generateFormProposal } from "@/lib/ai/generate";
import type { ProposalResult } from "@/lib/ai/generate";

export interface GuestCreateResult {
  ok: boolean;
  formId?: string;
  /** True when no session exists: the client must ask the visitor to sign up / sign in. */
  needsAuth?: boolean;
  issues?: DefinitionIssue[];
  error?: string;
}

/**
 * Creates a form owned by the signed-in visitor from a guest-built draft.
 * Called twice in the guest flow: on Save (returns needsAuth for anonymous
 * visitors, before any account prompt) and again after the visitor signs in
 * to resume a browser-stored draft.
 */
export async function createOwnedFormAction(definition: FormDefinition): Promise<GuestCreateResult> {
  const user = await requireUser();
  if (!user) return { ok: false, needsAuth: true };
  const { ok, issues } = validateFormDefinition(definition);
  if (!ok) return { ok: false, issues };

  await connectDb();
  const form = await Form.create({
    ownerId: String(user._id),
    title: definition.title,
    draft: {
      title: definition.title,
      description: definition.description ?? null,
      fields: definition.fields,
    },
  });
  return { ok: true, formId: form.formId };
}

/**
 * Generates an AI proposal for a draft that is not stored server-side yet:
 * the visitor's current definition travels from the client and nothing is
 * persisted. Quota is reserved against a per-IP pseudo-account so anonymous
 * visitors get the same per-minute and daily caps as accounts (plus the
 * global spend cutoff).
 */
export async function proposeGuestAction(prompt: string, current: FormDefinition | null): Promise<ProposalResult> {
  if (prompt.trim().length === 0) {
    return { supported: false, error: "provider_failure", message: "Describe the form or change you want." };
  }
  // Signed-in builders consume their own account quota; anonymous visitors
  // share per-IP guest limits (same caps, plus the global spend cutoff).
  const user = await requireUser();
  const accountId = user ? String(user._id) : `guest:${await guestIp()}`;
  return generateFormProposal({ accountId, prompt: prompt.trim(), current });
}

async function guestIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "unknown";
}

export interface GuestPublishResult {
  ok: boolean;
  formId?: string;
  /** Raw claim token — shown once, then lives only in the creator's browser storage. */
  claimToken?: string;
  issues?: DefinitionIssue[];
  error?: string;
}

/**
 * Publishes a guest-built form without an account (issue #49): the form is
 * owned by a random pseudo-account id, its first version goes live at the
 * public link, and the returned claim token is the only way to later move
 * the form (and its submissions) into a real account. The token is stored
 * hashed, so knowing the public URL claims nothing.
 */
export async function publishGuestAction(definition: FormDefinition): Promise<GuestPublishResult> {
  const { ok, issues } = validateFormDefinition(definition);
  if (!ok) return { ok: false, issues };
  if (definition.fields.length === 0) {
    return { ok: false, error: "Add at least one field before publishing." };
  }

  const claimToken = randomToken();
  await connectDb();
  const formId = newId("frm_");
  const version = await FormVersion.create({
    formId,
    versionNumber: 1,
    definition: { title: definition.title, description: definition.description ?? null, fields: definition.fields },
  });
  await Form.create({
    formId,
    ownerId: GUEST_OWNER_PREFIX + c32hex(),
    title: definition.title,
    draft: {
      title: definition.title,
      description: definition.description ?? null,
      fields: definition.fields,
    },
    status: "published",
    versionCounter: 1,
    latestVersionId: version.versionId,
    claimTokenHash: sha256Hex(claimToken),
  });
  await gaEvent("guest_form_published", null, { form_id: formId });
  revalidatePath(`/f/${formId}`);
  return { ok: true, formId, claimToken };
}

export interface EndpointPublishResult {
  ok: boolean;
  formId?: string;
  key?: string;
  needsAuth?: boolean;
  issues?: DefinitionIssue[];
  error?: string;
}

/** Publishes a schema-derived form with Endpoint mode and a one-time key. */
export async function publishEndpointSchemaFormAction(definition: FormDefinition): Promise<EndpointPublishResult> {
  const user = await requireUser();
  if (!user) return { ok: false, needsAuth: true };
  const validation = validateFormDefinition(definition);
  if (!validation.ok) return { ok: false, issues: validation.issues };
  if (definition.fields.length === 0) return { ok: false, error: "Add at least one field before publishing." };

  await connectDb();
  const formId = newId("frm_");
  const key = newEndpointKey();
  const version = await FormVersion.create({
    formId,
    versionNumber: 1,
    definition: { title: definition.title, description: definition.description ?? null, fields: definition.fields },
  });
  await Form.create({
    formId,
    ownerId: String(user._id),
    title: definition.title,
    draft: { title: definition.title, description: definition.description ?? null, fields: definition.fields },
    status: "published",
    versionCounter: 1,
    latestVersionId: version.versionId,
    endpointEnabled: true,
    endpointKeyHash: hashEndpointKey(key),
  });
  revalidatePath(`/f/${formId}`);
  revalidatePath(`/dashboard/forms/${formId}`);
  return { ok: true, formId, key };
}

export interface GuestClaimInput {
  formId: string;
  token: string;
}

/**
 * Moves guest-published forms into the signed-in visitor's account when the
 * browser-stored claim token matches. Unknown, already-claimed (by anyone),
 * and own-already forms are reported so the caller can clear stale storage.
 */
export async function claimGuestFormsAction(claims: GuestClaimInput[]): Promise<{ claimed: string[]; settled: string[] }> {
  const user = await requireUser();
  if (!user || claims.length === 0) return { claimed: [], settled: [] };
  await connectDb();
  const claimed: string[] = [];
  const settled: string[] = [];
  for (const { formId, token } of claims) {
    if (!isId("frm_", formId)) continue;
    const form = await Form.findOne({ formId }, { projection: { ownerId: 1, claimTokenHash: 1 } });
    if (!form) continue;
    if (form.ownerId === String(user._id)) {
      settled.push(formId); // already this visitor's
      continue;
    }
    if (!isGuestOwner(form.ownerId) || !form.claimTokenHash || form.claimTokenHash !== sha256Hex(token)) {
      settled.push(formId); // claimed elsewhere or bad token: never retry
      continue;
    }
    const moved = await Form.updateOne(
      { formId, ownerId: form.ownerId, claimTokenHash: form.claimTokenHash },
      { ownerId: String(user._id), claimTokenHash: null, updatedAt: new Date() },
    );
    if (moved.modifiedCount === 1) claimed.push(formId);
  }
  return { claimed, settled };
}
