import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/twilio/webhook")({ server: { handlers: { POST: async ({ request }) => {
  const token = process.env["TWILIO_AUTH_TOKEN"];
  if (!token) return new Response("Signed WhatsApp messages are not configured yet.", { status: 503 });
  if (Number(request.headers.get("content-length") ?? 0) > 20000) return new Response(null, { status: 413 });
  const body = await request.text(); if (body.length > 20000) return new Response(null, { status: 413 });
  const params = new URLSearchParams(body);
  const { verifyTwilioSignature } = await import("@/lib/twilio-security.server");
  const url = process.env["TWILIO_WEBHOOK_URL"] ?? "https://project--8204d9b8-b800-4c7f-bac1-33896268df59.lovable.app/api/public/twilio/webhook";
  if (!verifyTwilioSignature(url, params, request.headers.get("x-twilio-signature"), token)) return new Response(null, { status: 401 });
  const { inboundSchema, receiveTwilio } = await import("@/lib/twilio.server");
  const parsed = inboundSchema.safeParse(Object.fromEntries(params)); if (!parsed.success) return new Response(null, { status: 400 });
  const work = receiveTwilio(parsed.data, new URL(url).origin);
  const { deferWork } = await import("@/lib/request-context.server");
  if (!deferWork(work)) await work;
  return new Response("<?xml version=\"1.0\" encoding=\"UTF-8\"?><Response></Response>", { headers: { "Content-Type": "application/xml" } });
} } } });