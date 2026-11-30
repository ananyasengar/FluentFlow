// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PrivateState } from "@/lib/fluentflow-state.server";

const mocks = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn(), remove: vi.fn(), speech: vi.fn(), insert: vi.fn(), update: vi.fn(), eq: vi.fn() }));
vi.mock("@/lib/fluentflow-state.server", () => ({ readState: mocks.read, writeState: mocks.write, removeState: mocks.remove, ownerKey: () => "test-owner", encrypt: (value: string) => value, decrypt: (value: string) => value }));
vi.mock("@/lib/fluentflow-speech.server", () => ({ synthesize: mocks.speech, cloneVoice: vi.fn(), addVoiceSample: vi.fn(), processNote: vi.fn(), cleanup: vi.fn(), safeFailure: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({ insert: mocks.insert, update: mocks.update }) } }));
import { receiveTwilio } from "@/lib/twilio.server";

let state: PrivateState;
let outbound: string[];
beforeEach(() => {
  vi.clearAllMocks();
  state = { consent: true, mode: "LIGHT", language: "AUTO", corrections: [], enrolled: true };
  outbound = [];
  mocks.read.mockImplementation(async () => structuredClone(state));
  mocks.write.mockImplementation(async (_owner: string, value: PrivateState) => { state = structuredClone(value); });
  mocks.insert.mockResolvedValue({ error: null });
  mocks.update.mockReturnValue({ eq: mocks.eq });
  mocks.eq.mockResolvedValue({ error: null });
  vi.stubEnv("TWILIO_API_KEY", "test-only");
  vi.stubEnv("LOVABLE_API_KEY", "test-only");
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init: RequestInit) => {
    outbound.push(new URLSearchParams(String(init.body)).get("Body") ?? "");
    return new Response(JSON.stringify({ sid: "test-reply" }), { status: 200 });
  }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
const inbound = (Body: string) => ({ From: "whatsapp:+919999999999", To: "whatsapp:+14155238886", MessageSid: `SM${"a".repeat(32)}`, Body, NumMedia: 0 });

describe("WhatsApp commands", () => {
  it("persists BALANCED when selected by an enrolled sender", async () => {
    await receiveTwilio(inbound(" balanced "), "https://example.com");
    expect(state.mode).toBe("BALANCED");
    expect(mocks.write).toHaveBeenCalledWith("test-owner", expect.objectContaining({ mode: "BALANCED" }));
    expect(mocks.eq).toHaveBeenCalledWith("delivery_id", `SM${"a".repeat(32)}`);
    console.info("WhatsApp mode response:", outbound[0]);
  });
  it.each(["X should be Y", "नाम की जगह नया"])("does not save the removed replacement command: %s", async Body => {
    await receiveTwilio(inbound(Body), "https://example.com");
    expect(state.corrections).toEqual([]);
    expect(mocks.write).not.toHaveBeenCalled();
    expect(mocks.speech).not.toHaveBeenCalled();
  });
  it("MENU does not consume or synthesize a pending review", async () => {
    state.pending = { text: "An appointment tomorrow", language: "English", expires: Date.now() + 600000 };
    await receiveTwilio(inbound("MENU"), "https://example.com");
    expect(state.pending?.text).toBe("An appointment tomorrow");
    expect(mocks.speech).not.toHaveBeenCalled();
    expect(mocks.write).not.toHaveBeenCalled();
  });
});