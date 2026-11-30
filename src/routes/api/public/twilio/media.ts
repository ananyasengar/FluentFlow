import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/twilio/media")({ server: { handlers: { GET: async ({ request }) => {
  const id = new URL(request.url).searchParams.get("id"); if (!id || !/^[a-f0-9]{64}$/.test(id)) return new Response(null, { status: 404 });
  const { consumeMedia } = await import("@/lib/twilio.server"); return consumeMedia(id);
} } } });