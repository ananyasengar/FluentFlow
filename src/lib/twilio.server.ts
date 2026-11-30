import { randomBytes } from "node:crypto";
import { z } from "zod";
import { parseBuffer } from "music-metadata";
import { readState, writeState, removeState, ownerKey, encrypt, decrypt, type PrivateState } from "./fluentflow-state.server";
import { cloneVoice, addVoiceSample, processNote, cleanup, synthesize, safeFailure } from "./fluentflow-speech.server";
import { parseCommand, modes, englishPassage, hindiPassage } from "./fluentflow";
import { mediaPath, boundedAudio } from "./twilio-security.server";

export const inboundSchema = z.object({ From: z.string().regex(/^whatsapp:\+[1-9]\d{7,14}$/), To: z.string().regex(/^whatsapp:\+[1-9]\d{7,14}$/), MessageSid: z.string().regex(/^[MS]M[a-f0-9]{32}$/), Body: z.string().max(4000).default(""), MediaUrl0: z.string().url().optional(), MediaContentType0: z.string().max(100).optional(), NumMedia: z.coerce.number().int().min(0).max(1).default(0) });
type Inbound = z.infer<typeof inboundSchema>;
function credentials() { const apiKey = process.env["TWILIO_API_KEY"]; const lovableKey = process.env["LOVABLE_API_KEY"]; if (!apiKey || !lovableKey) throw new Error("WhatsApp is not connected."); return { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": apiKey }; }
async function twilio(path: string, init?: RequestInit) {
  const response = await fetch(`https://connector-gateway.lovable.dev/twilio${path}`, { ...init, headers: { ...credentials(), ...init?.headers } });
  if (!response.ok) { const body = await response.text(); throw new Error(`WhatsApp service (${response.status}): ${body}`); }
  return response;
}
async function send(message: Inbound, body: string, media?: string) {
  const form = new URLSearchParams({ To: message.From, From: message.To, Body: body }); if (media) form.set("MediaUrl", media);
  const response = await twilio("/Messages.json", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: form });
  const result: unknown = await response.json();
  if (!result || typeof result !== "object" || !("sid" in result)) throw new Error("WhatsApp did not accept the reply.");
}
const messageText = (state: PrivateState, en: string, hi: string) => state.language === "HINDI" ? hi : en;
async function saveMedia(owner: string, audio: string, origin: string) {
  const id = randomBytes(32).toString("hex"); const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { error } = await supabaseAdmin.from("fluentflow_media").insert({ id, owner_key: owner, encrypted_audio: encrypt(audio), expires_at: new Date(Date.now() + 300000).toISOString() });
  if (error) throw new Error("Voice reply could not be prepared.");
  return `${origin}/api/public/twilio/media?id=${id}`;
}
async function sendSpeech(message: Inbound, text: string, state: PrivateState, owner: string, origin: string) {
  const speech = await synthesize(text, state, owner);
  const audio = `data:audio/mpeg;base64,${Buffer.from(await speech.blob.arrayBuffer()).toString("base64")}`;
  const url = await saveMedia(owner, audio, origin);
  await send(message, text, url);
  await send(message, messageText(state, `${speech.voice === "standard" ? "Standard voice — not your own cloned voice. " : ""}Forward this to your contact. Reply LIGHT, FULL or NATURAL to change the smoothing.`, `${speech.voice === "standard" ? "यह सामान्य आवाज़ है, आपकी क्लोन आवाज़ नहीं। " : ""}इसे अपने संपर्क को भेजें। बदलाव के लिए LIGHT, FULL या NATURAL लिखें।`));
}
async function handleMessage(message: Inbound, origin: string) {
  const owner = ownerKey(message.From); let state = await readState(owner); const command = parseCommand(message.Body);
  if (command === "DELETE MY DATA") { await removeState(owner); await send(message, messageText(state, "Your voice profile and private data have been deleted.", "आपकी आवाज़ की प्रोफ़ाइल और निजी डेटा हटा दिया गया है।")); return; }
  if (!state.consent) {
    if (command !== "I AGREE") { if (/[\u0900-\u097F]/.test(message.Body)) state.language = "HINDI"; await writeState(owner, state); await send(message, messageText(state, "Hi, I’m FluentFlow. I smooth voice notes while keeping your words.\nAudio is processed on a server by speech services. Your voice profile is private to this number.\nOnly enroll your own voice. Reply I agree to continue.", "नमस्ते, मैं FluentFlow हूँ। आपके शब्द रखते हुए वॉइस नोट साफ़ करता हूँ।\nऑडियो सर्वर पर प्रोसेस होता है। आवाज़ की प्रोफ़ाइल सिर्फ़ इस नंबर के लिए है।\nकेवल अपनी आवाज़ भेजें। आगे बढ़ने के लिए ‘मैं सहमत हूँ’ लिखें।")); return; }
    state.consent = true; await writeState(owner, state);
    await send(message, messageText(state, `Send a 30–60 second voice note reading this in your own voice, at your easiest pace:\n\n${englishPassage}\n\nHindi:\n${hindiPassage}`, `अपनी आवाज़ में आराम से 30–60 सेकंड का वॉइस नोट भेजें:\n\n${hindiPassage}\n\nEnglish:\n${englishPassage}`)); return;
  }
  if (modes.some(mode => mode === command)) {
    const selected = modes.find(mode => mode === command); if (!selected) return; state.mode = selected; await writeState(owner, state);
    await send(message, messageText(state, `${selected} is selected.`, `${selected} चुना गया है।`));
    if (state.lastText && selected !== "NATURAL" && !state.pending) await sendSpeech(message, await cleanup(state.lastText.text, state), state, owner, origin);
    if (state.pending) await send(message, messageText(state, "Please confirm the words first: reply YES or type the correct words.", "कृपया पहले शब्द जाँचें: YES लिखें या सही शब्द भेजें।"));
    if (selected === "NATURAL") await send(message, messageText(state, "Send the original note again to return it unchanged.", "मूल नोट फिर भेजें, उसे बिना बदलाव लौटाऊँगा।")); return;
  }
  if (command.startsWith("LANGUAGE ")) {
    const value = command.slice(9); if (value === "AUTO" || value === "HINDI" || value === "ENGLISH") { state.language = value; await writeState(owner, state); await send(message, messageText(state, `Language: ${value}.`, `भाषा: ${value}।`)); return; }
  }
  if (command === "ADD VOICE") {
    if (!state.voiceId) { await send(message, messageText(state, "You don't have a personal voice yet. Send DELETE MY DATA, then start again with Hi to record your first sample.", "अभी आपकी निजी आवाज़ नहीं है। DELETE MY DATA भेजें, फिर Hi से दोबारा शुरू करें।")); return; }
    state.addingSample = true; await writeState(owner, state);
    await send(message, messageText(state, `Send another 30–60 second voice note in your own voice. Speak in a quiet room, phone close to your mouth, in the language you usually send notes in. You can read this:\n\n${state.language === "ENGLISH" ? englishPassage : hindiPassage}`, `अपनी आवाज़ में एक और 30–60 सेकंड का वॉइस नोट भेजें। शांत कमरे में, फ़ोन मुँह के पास रखकर बोलें:\n\n${hindiPassage}`)); return;
  }
  if (command === "HELP") { await send(message, messageText(state, "Send a voice note, at your own pace.\nLIGHT, BALANCED, FULL or NATURAL\nLANGUAGE HINDI / ENGLISH / AUTO\nCorrect a word: X should be Y\nADD VOICE to make your voice closer\nDELETE MY DATA", "अपने समय में वॉइस नोट भेजें।\nLIGHT, BALANCED, FULL या NATURAL\nLANGUAGE HINDI / ENGLISH / AUTO\nशब्द सुधार: X should be Y\nADD VOICE से आवाज़ और मिलती-जुलती बनाएँ\nDELETE MY DATA")); return; }
  const correction = message.Body.match(/^(.{1,100}?)\s+(?:should be|की जगह)\s+(.{1,100})$/i);
  if (correction?.[1] && correction[2]) { const from = correction[1].trim(); const to = correction[2].trim(); state.corrections = [...state.corrections.filter(w => w.from !== from), { from, to }].slice(-100); await writeState(owner, state); await send(message, messageText(state, "Saved to your private word list.", "आपकी निजी शब्द सूची में सहेज लिया है।")); return; }
  if (state.pending && !message.MediaUrl0) {
    const text = command === "YES" ? state.pending.text : message.Body.trim(); if (!text) return;
    await sendSpeech(message, text, state, owner, origin); delete state.pending; await writeState(owner, state); return;
  }
  if (!message.MediaUrl0 || !message.MediaContentType0?.startsWith("audio/")) { await send(message, messageText(state, "Send me a voice note whenever you’re ready.", "जब आप तैयार हों, वॉइस नोट भेजें।")); return; }
  const path = mediaPath(message.MediaUrl0);
  const blob = await boundedAudio(await twilio(path));
  try {
    if (state.addingSample && state.voiceId) {
      const metadata = await parseBuffer(new Uint8Array(await blob.arrayBuffer()), { mimeType: blob.type }, { duration: true });
      const duration = metadata.format.duration;
      if (!duration || duration < 30 || duration > 60) { await send(message, messageText(state, "Please send a 30–60 second sample in your own voice. Take your time.", "कृपया अपनी आवाज़ में 30–60 सेकंड का नमूना भेजें। आराम से बोलें।")); return; }
      const added = await addVoiceSample(blob, state, owner); state.addingSample = false; if (added) state.samples = (state.samples ?? 1) + 1; await writeState(owner, state);
      await send(message, messageText(state, added ? `Added. Your voice now learns from ${state.samples} samples. Send ADD VOICE again to add more, or send any voice note.` : "That sample couldn't be added. Your current voice is unchanged. Send ADD VOICE to try again.", added ? `जोड़ दिया। आपकी आवाज़ अब ${state.samples} नमूनों से सीखती है। और जोड़ने के लिए ADD VOICE भेजें।` : "यह नमूना नहीं जुड़ पाया। आपकी आवाज़ पहले जैसी है। फिर से ADD VOICE भेजें।")); return;
    }
    if (!state.enrolled) {
      const metadata = await parseBuffer(new Uint8Array(await blob.arrayBuffer()), { mimeType: blob.type }, { duration: true });
      const duration = metadata.format.duration;
      if (!duration || duration < 30 || duration > 60) { await send(message, messageText(state, "Please send a 30–60 second sample in your own voice. Take your time.", "कृपया अपनी आवाज़ में 30–60 सेकंड का नमूना भेजें। आराम से बोलें।")); return; }
      const voice = await cloneVoice(blob, owner); if (voice) { state.voiceId = voice; state.voiceOwner = owner; state.samples = 1; }
      state.enrolled = true; await writeState(owner, state);
      await send(message, messageText(state, voice ? "Your voice is ready. Send me any voice note. To make it sound more like you, send ADD VOICE and record another sample." : "A standard voice is ready — it is not a clone of your voice. Send me any voice note.", voice ? "आपकी आवाज़ तैयार है। कोई भी वॉइस नोट भेजें।" : "सामान्य आवाज़ तैयार है, यह आपकी क्लोन आवाज़ नहीं है। कोई वॉइस नोट भेजें।")); return;
    }
    const result = await processNote(blob, state, owner);
    state.lastText = { text: result.original, expires: Date.now() + 600000 };
    if (result.needsConfirmation) { state.pending = { text: result.cleaned, language: result.language, expires: Date.now() + 600000 }; await writeState(owner, state); await send(message, `${result.cleaned}${result.uncertain.length ? `\n[${result.uncertain.join(", ")}]` : ""}\n${messageText(state, "Did I get this right? Reply YES or type the correct words.", "क्या यह सही है? YES लिखें या सही शब्द भेजें।")}`); return; }
    await writeState(owner, state);
    if (result.audio) { const url = await saveMedia(owner, result.audio, origin); await send(message, result.cleaned, url); await send(message, messageText(state, `${result.voice === "standard" ? "Standard voice — not a clone of your voice. " : ""}Forward this to your contact. Reply LIGHT, FULL or NATURAL to change the smoothing.`, `${result.voice === "standard" ? "सामान्य आवाज़, आपकी क्लोन आवाज़ नहीं। " : ""}इसे अपने संपर्क को भेजें। बदलाव के लिए LIGHT, FULL या NATURAL लिखें।`)); }
  } finally { try { await twilio(path, { method: "DELETE" }); } catch { console.error("FluentFlow source-media removal did not finish"); } }
}
export async function receiveTwilio(message: Inbound, origin: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server"); const owner = ownerKey(message.From);
  const { error } = await supabaseAdmin.from("fluentflow_deliveries").insert({ delivery_id: message.MessageSid, owner_key: owner, state: "processing" });
  if (error?.code === "23505") return;
  if (error) throw new Error("WhatsApp receipt could not be saved.");
  try {
    if (message.NumMedia > 0) { const state = await readState(owner); await send(message, messageText(state, "Got it, tidying up.", "मिल गया, साफ़ कर रहा हूँ।")); }
    await handleMessage(message, origin);
    const { error: updateError } = await supabaseAdmin.from("fluentflow_deliveries").update({ state: "completed" }).eq("delivery_id", message.MessageSid);
    if (updateError) throw new Error("Reply receipt could not be saved.");
  } catch (error) {
    safeFailure(error);
    await supabaseAdmin.from("fluentflow_deliveries").update({ state: "needs_review" }).eq("delivery_id", message.MessageSid);
    try { await send(message, "I missed a bit, could you send that part again?"); } catch { console.error("FluentFlow reply unavailable"); }
  }
}
export async function consumeMedia(id: string): Promise<Response> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.rpc("consume_fluentflow_media", { media_id: id });
  if (error) return new Response(null, { status: 503 });
  const row = data?.[0]; if (!row) return new Response(null, { status: 404 });
  const decoded = z.string().parse(decrypt(row.encrypted_audio)); const match = decoded.match(/^data:(audio\/[^;]+);base64,(.+)$/s);
  if (!match?.[1] || !match[2]) return new Response(null, { status: 500 });
  return new Response(Buffer.from(match[2], "base64"), { headers: { "Content-Type": match[1], "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}