# FluentFlow

Private Hindi, English and Hinglish voice-note smoothing for adults with speech difficulties. This is a prototype, not a treatment or a cure.

## What is real

- WhatsApp-only product: the website is a launch page with a one-tap chat link, QR code, quick-start steps and command list (+1 415 523 8886, `join way-let`).
- LIGHT only removes repetitions. BALANCED removes disfluencies without fixing grammar. FULL can fix grammar without adding meaning. NATURAL returns original audio bytes.
- Hindi/English/auto settings, consent and deletion. WhatsApp no longer accepts the word-replacement command. Settings are encrypted with AES-256-GCM and stored in Lovable Cloud. Browser identity is an encrypted HttpOnly cookie, not a login or a phone-number verification.
- Low confidence (average token probability below 60%, or unavailable confidence) holds audio until the user confirms or corrects the transcript. Token probabilities are an estimate, not a calibrated accuracy guarantee.
- Signed Twilio WhatsApp webhook, sender-bound consent and enrollment, command handling, replies through the connected Twilio account, source-media deletion attempts, and encrypted one-time reply links.
- Personal voice cloning through the linked ElevenLabs account, only for the enrolled verified WhatsApp sender; samples must be 30–60 seconds. If no cloning credential exists, onboarding explicitly selects a standard voice.
- Temporary reviews are unavailable after ten minutes. Audio links expire in five minutes and their row is deleted on retrieval. Abandoned encrypted audio/reviews are erased by an hourly database job, so physical removal can lag expiry by up to an hour. No message content is logged by the app. Third-party speech services and WhatsApp have their own retention policies.

## Demo / limitations

- Clinic, delivery and work samples are text examples, not recordings. Their cleanup and audio generation are real.
- Noise estimation is currently available for decodable web recordings, using a simple signal-floor estimate. WhatsApp noise detection is not yet implemented.
- The under-15-second goal is not guaranteed or benchmarked. No live calls, IVR integration, speaker liveness check, or pilot analytics are implemented.
- Phone-number control is not proof of speaker identity. Use supervised, consenting volunteers only; do not deploy voice cloning for general public use until a live ownership check is added.
- Twilio acceptance does not prove delivery. Delivery/read status callbacks and reliable background recovery are not implemented. Failed or ambiguous jobs are marked `needs_review`; send a new note after checking the Twilio message log rather than automatically replaying a possibly billed send.
- One-time media retrieval may need adaptation if Twilio fetches the same file more than once. Verify actual WhatsApp media delivery before a demo. Returning MP3 is an audio attachment; clients decide whether to display it as a native voice-note bubble.
- Browser sessions expire after seven days; permanent preferences remain until deleted. Do not clear browser cookies before using Delete my data if you want to remove that session's settings.

## Twilio WhatsApp Sandbox setup

1. Connect Twilio in Lovable Connectors. The linked connection supplies `TWILIO_API_KEY`; it is a gateway connection key, not a Twilio Auth Token.
2. In Twilio Console → Messaging → Try it out → Send a WhatsApp message, join the sandbox from each test phone with its displayed join phrase. Sandbox participants must join to receive replies.
3. Save the account **Auth Token** as `TWILIO_AUTH_TOKEN` through Lovable's secure Secrets form. This verifies Twilio's HMAC-SHA1 webhook signature; never put it in source code.
4. Publish the app. In Sandbox settings → When a message comes in, choose POST and set:

   `https://project--8204d9b8-b800-4c7f-bac1-33896268df59.lovable.app/api/public/twilio/webhook`

   If using a different public origin, set `TWILIO_WEBHOOK_URL` to the exact URL configured in Twilio. Signature verification uses that external URL, not an internal proxy address.
5. Send **Hi**, then **I agree**. Read the Hindi or English passage in a 30–60 second note. The connected ElevenLabs account must permit Instant Voice Cloning. Then send a normal note.
6. Confirm uncertain words before creating audio. Commands are case-insensitive: LIGHT, BALANCED (default), FULL, NATURAL, LANGUAGE HINDI / ENGLISH / AUTO, ADD VOICE, HELP, DELETE MY DATA; Hindi aliases are included. MENU, OPTIONS, COMMANDS, MODES and INFO also show the options. All four modes appear after enrollment and audio replies. NATURAL after a completed reply requires resending the original, because its temporary audio has already been deleted.
7. Test reply delivery on a real joined phone. Review Twilio's message log. Enable SMS Pumping Protection and restrict SMS Geo Permissions before any production SMS traffic.

### Services and boundaries

- `src/lib/fluentflow-speech.server.ts`: separate `transcribe`, `cleanup`, `synthesize` and `cloneVoice` adapters. Standard speech/transcription/cleanup use the Lovable AI SDK; enrolled clones use the linked direct ElevenLabs API.
- `src/lib/fluentflow-state.server.ts`: encrypted per-sender/session settings and expiring reviews.
- `src/lib/fluentflow.functions.ts`: the web demo's validated server functions, using private same-origin cookies and built-in CSRF protection.
- `src/routes/api/public/twilio/*`: provider-signature verification and private single-use audio URLs. RLS permits no direct browser access to private tables.
- `src/server.ts` preserves Worker `waitUntil` through AsyncLocalStorage for the webhook. Local runtimes without this context await processing; production background behavior still needs a published callback test.
- Managed `LOVABLE_API_KEY`, generated `FLUENTFLOW_ENCRYPTION_KEY`, linked `TWILIO_API_KEY`, `TWILIO_AUTH_TOKEN` and linked `ELEVENLABS_API_KEY` are server-only secrets. Public backend configuration is generated into `.env`.

## Development

### Docker: one-command setup

With Docker and Docker Compose installed, start the complete app with:

```sh
docker compose up --build
```

Open **http://localhost:8080**. Stop with `Ctrl+C`, then run `docker compose down` to remove the container.

The tracked `.env` supplies the public backend configuration. AI speech, private storage and WhatsApp operations also need their server-side credentials in an uncommitted `.env.local`; never commit secret values. Without those credentials the app still starts, but those provider-backed operations are unavailable. The published app is the easiest way to try the fully connected demo.

#### Verify the Docker setup locally

1. **Prerequisites:** `docker --version` and `docker compose version` both print a version (Compose v2.24+ for the optional `.env.local`).
2. **Public variables (already in tracked `.env`):** `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`.
3. **Server-side variables (optional, in uncommitted `.env.local`)** — needed only for AI speech, private storage and WhatsApp:
   - `LOVABLE_API_KEY` — speech, transcription and cleanup
   - `FLUENTFLOW_ENCRYPTION_KEY` — encrypted settings, sessions and audio
   - `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` — private server storage
   - `ELEVENLABS_API_KEY` — personal voice cloning
   - `TWILIO_API_KEY`, `TWILIO_AUTH_TOKEN`, optional `TWILIO_WEBHOOK_URL` — WhatsApp
4. **Start:** `docker compose up --build`. Expected output ends with lines like:
   ```text
   fluentflow-1  |   VITE v8.x.x  ready in ~1500 ms
   fluentflow-1  |   ➜  Local:   http://localhost:8080/
   fluentflow-1  |   ➜  Network: http://172.x.x.x:8080/
   ```
   Deprecation warnings about `vite-tsconfig-paths` or `inputValidator()` are harmless.
5. **Check:** open http://localhost:8080 — the FluentFlow workspace loads. Or run `curl -I http://localhost:8080` and expect `HTTP/1.1 200 OK`.
6. **Stop:** `Ctrl+C`, then `docker compose down`.

### Local Bun setup

Use the connected Lovable project environment with the above secrets. No standalone FastAPI or separate Node server is required.

```sh
bun install
bun run dev
bunx vitest run src/test/fluentflow.test.ts src/test/app-routing.test.tsx --maxWorkers=2
```

## Verification

Automated tests cover repetitions, Hinglish preservation, confidence thresholds, correction boundaries, speaker ownership, noise estimation, original-audio passthrough, mode differences and webhook authentication. The web flow is tested with real provider-generated speech; a joined phone is still required to verify WhatsApp enrollment, cloning and recipient delivery.

## Built with

- TanStack Start
- TypeScript
- React
- Tailwind CSS
