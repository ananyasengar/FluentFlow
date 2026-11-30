import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { modes } from "./fluentflow";

export const getSession = createServerFn({ method: "POST" }).handler(async () => {
  const { demoOwner, readState } = await import("./fluentflow-state.server");
  const { cloningAllowed } = await import("./fluentflow-speech.server");
  const state = await readState(demoOwner(true));
  const cloningAvailable = await cloningAllowed();
  return { personalVoice: Boolean(state.voiceId), consent: state.consent, mode: state.mode, language: state.language, corrections: state.corrections, enrolled: state.enrolled ?? false, samples: state.samples ?? (state.voiceId ? 1 : 0), whatsappReady: Boolean(process.env["TWILIO_AUTH_TOKEN"] && process.env["TWILIO_API_KEY"]), cloningAvailable };
});
export const updateSession = createServerFn({ method: "POST" }).inputValidator(z.object({ consent: z.boolean().optional(), mode: z.enum(modes).optional(), language: z.enum(["AUTO", "HINDI", "ENGLISH"]).optional(), correction: z.object({ from: z.string().trim().min(1).max(100), to: z.string().trim().min(1).max(100) }).optional() })).handler(async ({ data }) => {
  const { demoOwner, readState, writeState } = await import("./fluentflow-state.server");
  const owner = demoOwner(); const state = await readState(owner);
  if (data.consent !== undefined) state.consent = data.consent;
  if (data.mode) state.mode = data.mode;
  if (data.language) state.language = data.language;
  if (data.correction) state.corrections = [...state.corrections.filter(w => w.from.toLowerCase() !== data.correction?.from.toLowerCase()), data.correction].slice(-100);
  await writeState(owner, state); return { ok: true };
});
export const smoothText = createServerFn({ method: "POST" }).inputValidator(z.object({ text: z.string().trim().min(1).max(4000) })).handler(async ({ data }) => {
  const { demoOwner, readState } = await import("./fluentflow-state.server");
  const { cleanup, synthesize, safeFailure } = await import("./fluentflow-speech.server");
  const owner = demoOwner(); const state = await readState(owner);
  if (!state.consent) return { ok: false as const, message: "Please agree to private processing first." };
  try { const cleaned = await cleanup(data.text, state); const speech = await synthesize(cleaned, state, owner); return { ok: true as const, cleaned, audio: `data:audio/mpeg;base64,${Buffer.from(await speech.blob.arrayBuffer()).toString("base64")}`, voice: speech.voice }; }
  catch (error) { return { ok: false as const, message: safeFailure(error) }; }
});
export const submitAudio = createServerFn({ method: "POST" }).inputValidator((input: FormData) => {
  const audio = input.get("audio"); if (!(audio instanceof Blob) || audio.size === 0 || audio.size > 8 * 1024 * 1024 || !/^(audio\/|video\/webm)/.test(audio.type)) throw new Error("Please send an audio file under 8 MB.");
  return { audio, noisy: input.get("noisy") === "true" };
}).handler(async ({ data }) => {
  const { demoOwner, readState } = await import("./fluentflow-state.server");
  const { processNote, safeFailure } = await import("./fluentflow-speech.server");
  const owner = demoOwner(); const state = await readState(owner);
  try { return { ok: true as const, result: await processNote(data.audio, state, owner, data.noisy) }; } catch (error) { return { ok: false as const, message: safeFailure(error) }; }
});
export const deleteData = createServerFn({ method: "POST" }).handler(async () => {
  const { demoOwner, removeState } = await import("./fluentflow-state.server");
  await removeState(demoOwner()); return { ok: true };
});export const enrollVoice = createServerFn({ method: "POST" }).inputValidator((input: FormData) => {
  const audio = input.get("audio"); if (!(audio instanceof Blob) || audio.size === 0 || audio.size > 8 * 1024 * 1024 || !/^(audio\/|video\/webm)/.test(audio.type)) throw new Error("Please send an audio file under 8 MB.");
  return { audio };
}).handler(async ({ data }) => {
  const { demoOwner, readState, writeState } = await import("./fluentflow-state.server");
  const { cloneVoice, addVoiceSample, safeFailure } = await import("./fluentflow-speech.server");
  const owner = demoOwner(); const state = await readState(owner);
  if (!state.consent) return { ok: false as const, message: "Please agree to private processing first." };
  try {
    if (state.voiceId) {
      const added = await addVoiceSample(data.audio, state, owner);
      if (!added) return { ok: false as const, message: "That sample couldn't be added. Your current voice is unchanged." };
      state.samples = (state.samples ?? 1) + 1; await writeState(owner, state);
      return { ok: true as const, added: true };
    }
    const voice = await cloneVoice(data.audio, owner);
    if (!voice) return { ok: false as const, message: "Your voice service plan doesn't allow copying voices yet, so replies use the standard voice." };
    state.voiceId = voice; state.voiceOwner = owner; state.enrolled = true; state.samples = 1; await writeState(owner, state);
    return { ok: true as const, added: false };
  } catch (error) { return { ok: false as const, message: safeFailure(error) }; }
});
