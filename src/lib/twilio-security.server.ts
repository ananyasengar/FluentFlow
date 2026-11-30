import { createHmac, timingSafeEqual } from "node:crypto";

export function verifyTwilioSignature(url: string, params: URLSearchParams, signature: string | null, token: string): boolean {
  if (!signature || !token) return false;
  const keys = [...new Set(params.keys())].sort();
  const value = url + keys.map(key => [...new Set(params.getAll(key))].sort().map(value => `${key}${value}`).join("")).join("");
  const expected = createHmac("sha1", token).update(value).digest("base64");
  const actual = Buffer.from(signature); const target = Buffer.from(expected);
  return actual.length === target.length && timingSafeEqual(actual, target);
}
export function mediaPath(url: string): string {
  const parsed = new URL(url);
  if (parsed.protocol !== "https:" || parsed.hostname !== "api.twilio.com" || !/^\/2010-04-01\/Accounts\/AC[a-f0-9]{32}\/Messages\/MM[a-f0-9]{32}\/Media\/ME[a-f0-9]{32}$/.test(parsed.pathname)) throw new Error("Unexpected voice-note address.");
  return parsed.pathname.replace(/^\/2010-04-01\/Accounts\/AC[a-f0-9]{32}/, "");
}
export async function boundedAudio(response: Response): Promise<Blob> {
  if (!response.ok || !response.body) throw new Error(`Audio download unavailable (${response.status}).`);
  const limit = 8 * 1024 * 1024;
  if (Number(response.headers.get("content-length") ?? 0) > limit) throw new Error("Voice note is too large.");
  const reader = response.body.getReader(); const chunks: Uint8Array<ArrayBuffer>[] = []; let size = 0;
  while (true) { const item = await reader.read(); if (item.done) break; size += item.value.byteLength; if (size > limit) { await reader.cancel(); throw new Error("Voice note is too large."); } const copy = new Uint8Array(item.value.byteLength); copy.set(item.value); chunks.push(copy); }
  return new Blob(chunks, { type: response.headers.get("content-type")?.split(";")[0] ?? "audio/ogg" });
}