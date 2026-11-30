<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## FluentFlow architecture
- Keep transcription, cleanup and speech in separate server-only functions so providers can be replaced without changing either delivery channel.
- Browser demos use encrypted HttpOnly session identity; WhatsApp uses a signed provider webhook and hashed sender identity, never a caller-supplied voice ID.
- Keep permanent encrypted preferences separate from expiring transcript reviews and one-time encrypted audio replies so temporary content can be deleted independently.
- Preserve the Worker execution context through AsyncLocalStorage for webhook background work; when unavailable, await work rather than detaching an untracked promise.
- Use Lovable AI SDK for standard speech and language calls, and the linked direct voice provider only for enrolled personal voices.
- Voice cloning is gated by the voice provider plan check; when unavailable, enrollment returns no voice and replies fall back to the labelled standard voice instead of failing the note.
- Personal voices improve by adding samples to the same provider voice (ADD VOICE / "Add another sample") with ownership checked first; no background-noise filter on enrollment because it degrades clean samples.
- FluentFlow is WhatsApp-only; the / page is a static launch page (chat link, QR in public/whatsapp-qr.svg) with no in-browser recording, because voice notes belong where users already send them.
- Keep WhatsApp mode and command explanations in one shared formatter used by enrollment, help and reply paths so supported options cannot drift between messages.
