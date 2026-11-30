import { createHash, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { getCookie, setCookie } from "@tanstack/react-start/server";
import { z } from "zod";
import { modes } from "./fluentflow";

const stateSchema = z.object({ consent: z.boolean(), mode: z.enum(modes), language: z.enum(["AUTO", "HINDI", "ENGLISH"]), corrections: z.array(z.object({ from: z.string().max(100), to: z.string().max(100) })).max(100), voiceId: z.string().optional(), voiceOwner: z.string().optional(), enrolled: z.boolean().optional(), addingSample: z.boolean().optional(), samples: z.number().int().optional(), pending: z.object({ text: z.string(), language: z.string(), expires: z.number() }).optional(), lastText: z.object({ text: z.string(), expires: z.number() }).optional() });
export type PrivateState = z.infer<typeof stateSchema>;
export const initialState = (): PrivateState => ({ consent: false, mode: "BALANCED", language: "AUTO", corrections: [] });
function key() { const secret = process.env["FLUENTFLOW_ENCRYPTION_KEY"]; if (!secret) throw new Error("Private processing is not configured."); return createHash("sha256").update(secret).digest(); }
export function encrypt(value: unknown): string { const iv = randomBytes(12); const cipher = createCipheriv("aes-256-gcm", key(), iv); const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]); return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url"); }
export function decrypt(value: string): unknown { const bytes = Buffer.from(value, "base64url"); const decipher = createDecipheriv("aes-256-gcm", key(), bytes.subarray(0, 12)); decipher.setAuthTag(bytes.subarray(12, 28)); return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8")); }
export function ownerKey(identity: string): string { return createHash("sha256").update(key()).update(identity).digest("hex"); }
export function demoOwner(create = false): string {
  const cookie = getCookie("fluentflow_session");
  if (cookie) { try { const session = z.object({ id: z.string().length(64), expires: z.number() }).parse(decrypt(cookie)); if (session.expires > Date.now()) return ownerKey(`demo:${session.id}`); } catch { /* Invalid cookies have no access. */ } }
  if (!create) throw new Error("Please start a new private session.");
  const id = randomBytes(32).toString("hex");
  setCookie("fluentflow_session", encrypt({ id, expires: Date.now() + 7 * 86400000 }), { httpOnly: true, sameSite: "strict", secure: process.env["NODE_ENV"] === "production", path: "/", maxAge: 7 * 86400 });
  return ownerKey(`demo:${id}`);
}
export async function readState(owner: string): Promise<PrivateState> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("fluentflow_sessions").select("encrypted_state").eq("owner_key", owner).maybeSingle();
  if (error) throw new Error("Private settings are temporarily unavailable.");
  if (!data) return initialState();
  const state = stateSchema.parse(decrypt(data.encrypted_state));
  const { data: review, error: reviewError } = await supabaseAdmin.from("fluentflow_reviews").select("encrypted_review").eq("owner_key", owner).gt("expires_at", new Date().toISOString()).maybeSingle();
  if (reviewError) throw new Error("Private review is temporarily unavailable.");
  if (review) {
    const temporary = stateSchema.pick({ pending: true, lastText: true }).parse(decrypt(review.encrypted_review));
    if (temporary.pending) state.pending = temporary.pending;
    if (temporary.lastText) state.lastText = temporary.lastText;
  }
  if (state.pending && state.pending.expires < Date.now()) delete state.pending;
  if (state.lastText && state.lastText.expires < Date.now()) delete state.lastText;
  return state;
}
export async function writeState(owner: string, state: PrivateState) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { pending, lastText, ...permanent } = stateSchema.parse(state);
  const { error } = await supabaseAdmin.from("fluentflow_sessions").upsert({ owner_key: owner, encrypted_state: encrypt(permanent), updated_at: new Date().toISOString() });
  if (error) throw new Error("Private settings could not be saved.");
  if (pending || lastText) {
    const { error: reviewError } = await supabaseAdmin.from("fluentflow_reviews").upsert({ owner_key: owner, encrypted_review: encrypt({ ...(pending ? { pending } : {}), ...(lastText ? { lastText } : {}) }), expires_at: new Date(Date.now() + 600000).toISOString() });
    if (reviewError) throw new Error("Private review could not be saved.");
  } else {
    const { error: reviewError } = await supabaseAdmin.from("fluentflow_reviews").delete().eq("owner_key", owner);
    if (reviewError) throw new Error("Private review could not be cleared.");
  }
}
export async function removeState(owner: string) {
  const state = await readState(owner);
  if (state.voiceId) {
    const secret = process.env["ELEVENLABS_API_KEY"];
    if (!secret) throw new Error("Voice deletion needs the connected voice service.");
    const response = await fetch(`https://api.elevenlabs.io/v1/voices/${encodeURIComponent(state.voiceId)}`, { method: "DELETE", headers: { "xi-api-key": secret } });
    if (!response.ok && response.status !== 404) throw new Error("Your voice could not be removed yet. Please try again.");
  }
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error: mediaError } = await supabaseAdmin.from("fluentflow_media").delete().eq("owner_key", owner);
  if (mediaError) throw new Error("Data deletion is temporarily unavailable.");
  const { error: reviewError } = await supabaseAdmin.from("fluentflow_reviews").delete().eq("owner_key", owner);
  if (reviewError) throw new Error("Data deletion is temporarily unavailable.");
  const { error: deliveriesError } = await supabaseAdmin.from("fluentflow_deliveries").delete().eq("owner_key", owner);
  if (deliveriesError) throw new Error("Data deletion is temporarily unavailable.");
  const { error } = await supabaseAdmin.from("fluentflow_sessions").delete().eq("owner_key", owner);
  if (error) throw new Error("Data deletion is temporarily unavailable.");
}