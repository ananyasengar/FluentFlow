import { createFileRoute } from "@tanstack/react-router";
import { Launchpad } from "@/components/fluentflow/launchpad";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "FluentFlow — Smoother voice notes on WhatsApp" },
    { name: "description", content: "Send FluentFlow a Hindi, English or Hinglish voice note on WhatsApp and get a smoother version back in your own voice." },
    { property: "og:title", content: "FluentFlow — Smoother voice notes on WhatsApp" },
    { property: "og:description", content: "Speak at your pace. FluentFlow smooths your voice notes on WhatsApp, in your own voice." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: Launchpad,
});
