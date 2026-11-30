// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";
import { lightCleanup, applyCorrections, confidenceFromLogprobs, shouldConfirm, ownsVoice, noisySignal, parseCommand, audioFilename } from "@/lib/fluentflow";
import { verifyTwilioSignature, mediaPath } from "@/lib/twilio-security.server";
import { initialState } from "@/lib/fluentflow-state.server";

const gateway = vi.hoisted(() => ({ transcribe: vi.fn(), speech: vi.fn(), cleanup: vi.fn() }));
vi.mock("@lovable.dev/ai-gateway", () => ({ transcribeAudio: gateway.transcribe, generateSpeech: gateway.speech, generateResponse: gateway.cleanup, GatewayError: class extends Error {} }));
import { cleanup, processNote, synthesize, cloneVoice, addVoiceSample } from "@/lib/fluentflow-speech.server";

beforeEach(() => { vi.clearAllMocks(); });
describe("FluentFlow speech rules", () => {
  it("names MP3 uploads correctly so transcription does not treat them as WebM", () => { expect(audioFilename("audio/mpeg")).toBe("voice-note.mp3"); expect(audioFilename("audio/ogg;codecs=opus")).toBe("voice-note.ogg"); });
  it("removes repeated sounds and words without adding content", () => {
    expect(lightCleanup("m-m-mujhe mujhe kal subah ka appointment chahiye")).toBe("mujhe kal subah ka appointment chahiye");
  });
  it("keeps Hinglish mixed and in Roman script", () => {
    expect(lightCleanup("Bhaiya, I need the parcel by Friday, theek hai?")).toBe("Bhaiya, I need the parcel by Friday, theek hai?");
  });
  it("LIGHT preserves fragments while FULL can fix grammar", async () => {
    const input = "I I need parcel by Friday. Me available tomorrow.";
    const state = { ...initialState(), consent: true, mode: "LIGHT" as const };
    expect(await cleanup(input, state)).toBe("I need parcel by Friday. Me available tomorrow.");
    expect(gateway.cleanup).not.toHaveBeenCalled();
    gateway.cleanup.mockResolvedValue({ output: [{ type: "message", content: [{ type: "output_text", text: "I need the parcel by Friday. I am available tomorrow." }] }] });
    expect(await cleanup(input, { ...state, mode: "FULL" })).toBe("I need the parcel by Friday. I am available tomorrow.");
  });
  it("holds audio below 60 percent confidence", () => { expect(shouldConfirm(0.59)).toBe(true); expect(shouldConfirm(0.6)).toBe(false); });
  it("holds audio when confidence is unavailable", () => { expect(shouldConfirm(null)).toBe(true); expect(confidenceFromLogprobs([])).toBe(null); });
  it("estimates token probability correctly", () => { expect(confidenceFromLogprobs([Math.log(0.5), Math.log(0.7)])).toBeCloseTo(0.6); });
  it("does not generate audio before uncertain words are confirmed", async () => {
    gateway.transcribe.mockResolvedValue({ text: "mujhe appointment chahiye", logprobs: [{ token: "appointment", logprob: Math.log(0.4) }] });
    const result = await processNote(new Blob(["recording"], { type: "audio/webm" }), { ...initialState(), consent: true, mode: "LIGHT" }, "owner");
    expect(result.needsConfirmation).toBe(true); expect(result.audio).toBe(null); expect(result.uncertain).toEqual(["appointment"]); expect(gateway.speech).not.toHaveBeenCalled();
  });
  it("NATURAL returns the original audio without transcription or speech calls", async () => {
    const original = new Blob(["original bytes"], { type: "audio/webm" });
    const result = await processNote(original, { ...initialState(), consent: true, mode: "NATURAL" }, "owner");
    expect(result.audio).toBe(`data:audio/webm;base64,${Buffer.from("original bytes").toString("base64")}`);
    expect(result.voice).toBe("original"); expect(gateway.transcribe).not.toHaveBeenCalled(); expect(gateway.speech).not.toHaveBeenCalled();
  });
  it("requires consent before processing audio", async () => {
    await expect(processNote(new Blob(["voice"]), initialState(), "owner")).rejects.toThrow();
    expect(gateway.transcribe).not.toHaveBeenCalled();
  });
  it("a different phone identity cannot use an enrolled voice", async () => {
    expect(ownsVoice("phone-a", "phone-b")).toBe(false);
    await expect(synthesize("My note", { ...initialState(), consent: true, voiceId: "private-voice", voiceOwner: "phone-a" }, "phone-b")).rejects.toThrow();
    expect(gateway.speech).not.toHaveBeenCalled();
  });
  it("uses 100 percent similarity for the enrolled personal voice", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "test-only");
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Blob(["mp3"], { type: "audio/mpeg" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      const result = await synthesize("My note", { ...initialState(), consent: true, voiceId: "private-voice", voiceOwner: "phone-a" }, "phone-a");
      expect(result.voice).toBe("personal");
      const request = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
      expect(JSON.parse(String(request?.body)).voice_settings.similarity_boost).toBe(1);
    } finally {
      vi.unstubAllGlobals(); vi.unstubAllEnvs();
    }
  });
  it.each([
    ["model_id", "eleven_turbo_v2_5"],
    ["stability", 0.7],
  ])("uses the approved personal-voice %s setting", async (setting, expected) => {
    vi.stubEnv("ELEVENLABS_API_KEY", "test-only");
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Blob(["mp3"], { type: "audio/mpeg" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      await synthesize("My note", { ...initialState(), consent: true, voiceId: "private-voice", voiceOwner: "phone-a" }, "phone-a");
      const request = fetchMock.mock.calls[0]?.[1] as RequestInit | undefined;
      const payload = JSON.parse(String(request?.body));
      expect(setting === "model_id" ? payload.model_id : payload.voice_settings.stability).toBe(expected);
      expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.elevenlabs.io/v1/text-to-speech/private-voice?output_format=mp3_44100_128");
    } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs(); }
  });
  it("returns no personal voice when the voice plan cannot copy voices, so replies fall back to the standard voice", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "test-only");
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ can_use_instant_voice_cloning: false }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await cloneVoice(new Blob(["sample"], { type: "audio/ogg" }), "owner")).toBe(null);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals(); vi.unstubAllEnvs();
  });
  it("a different identity cannot add samples to someone else's voice", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "test-only");
    const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
    try {
      await expect(addVoiceSample(new Blob(["s"], { type: "audio/ogg" }), { ...initialState(), consent: true, voiceId: "private-voice", voiceOwner: "phone-a" }, "phone-b")).rejects.toThrow();
      expect(fetchMock).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs(); }
  });
  it("enrollment no longer runs the background-noise filter", async () => {
    vi.stubEnv("ELEVENLABS_API_KEY", "test-only");
    const fetchMock = vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ can_use_instant_voice_cloning: true }), { status: 200 })).mockResolvedValueOnce(new Response(JSON.stringify({ voice_id: "v1" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    try {
      expect(await cloneVoice(new Blob(["s"], { type: "audio/ogg" }), "owner")).toBe("v1");
      const body = (fetchMock.mock.calls[1]?.[1] as RequestInit).body as FormData;
      expect(body.has("remove_background_noise")).toBe(false);
    } finally { vi.unstubAllGlobals(); vi.unstubAllEnvs(); }
  });
  it("corrections apply to whole names rather than substrings", () => {
    expect(applyCorrections("Anaya met Anayak in Delhi", [{ from: "Anaya", to: "Ananya" }])).toBe("Ananya met Anayak in Delhi");
  });
  it("detects high persistent background noise", () => {
    const noisy = Float32Array.from({ length: 16000 }, (_, i) => i % 2 ? 0.07 : -0.07);
    expect(noisySignal(noisy, 16000)).toBe(true);
    expect(noisySignal(new Float32Array(16000), 16000)).toBe(false);
  });
  it("commands are case-insensitive and accept Hindi", () => { expect(parseCommand(" full ")).toBe("FULL"); expect(parseCommand("हल्का")).toBe("LIGHT"); expect(parseCommand("मैं सहमत हूँ")).toBe("I AGREE"); });
  it("accepts BALANCED regardless of case or surrounding spaces", () => { expect(parseCommand(" balanced ")).toBe("BALANCED"); });
  it.each(["MENU", "OPTIONS", "COMMANDS", "MODES", "INFO"])("opens help for %s", command => { expect(parseCommand(command.toLowerCase())).toBe("HELP"); });
});
describe("WhatsApp request safety", () => {
  it("accepts a correctly signed webhook and rejects changed input", () => {
    const url = "https://example.com/api/public/twilio/webhook"; const token = "test-only-token";
    const params = new URLSearchParams({ Body: "Hi", From: "whatsapp:+919999999999" });
    const signature = createHmac("sha1", token).update(`${url}BodyHiFromwhatsapp:+919999999999`).digest("base64");
    expect(verifyTwilioSignature(url, params, signature, token)).toBe(true);
    params.set("Body", "Changed"); expect(verifyTwilioSignature(url, params, signature, token)).toBe(false);
    expect(verifyTwilioSignature(url, params, null, token)).toBe(false);
  });
  it("rejects non-provider media addresses", () => { expect(() => mediaPath("https://attacker.example/audio")).toThrow(); expect(() => mediaPath("http://localhost/private")).toThrow(); });
});