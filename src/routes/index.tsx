import { createFileRoute } from "@tanstack/react-router";
import { Workspace, sessionOptions } from "@/components/fluentflow/workspace";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "FluentFlow — Your private voice-note workspace" },
    { name: "description", content: "Record, review and share Hindi, English and Hinglish voice notes. Choose your smoothing level and keep your words your own." },
    { property: "og:title", content: "FluentFlow — Your private voice-note workspace" },
    { property: "og:description", content: "A calm space to speak at your pace, with voice-note smoothing you control." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  loader: ({ context }) => context.queryClient.ensureQueryData(sessionOptions),
  component: Workspace,
});
