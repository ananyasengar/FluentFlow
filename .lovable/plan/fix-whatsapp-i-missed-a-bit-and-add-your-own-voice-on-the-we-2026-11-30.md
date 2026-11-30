# Fix WhatsApp "I missed a bit" and add your own voice on the web

## What is happening
- WhatsApp: every recent voice note failed on the server, and the real reason is hidden behind the friendly "I missed a bit" message (logs only say "processing unavailable"). Likely causes: Twilio refusing to hand over the voice-note file (key without permission to read message media; the trust profile is already set up), the ElevenLabs voice cloning call failing, or an unreadable audio format (WhatsApp sends OGG/Opus).
- Web: replies use a standard voice by design. Personal voice cloning is only wired up for WhatsApp enrollment, so the web never uses your voice.

## Steps
1. Log the real failure reason (status + provider message, no audio or text content) in every failure path, then reproduce with one WhatsApp voice note and read the logs to confirm the cause.
2. Fix the confirmed cause:
   - Media permission: show a clear WhatsApp/setup message instead of "I missed a bit" and ask for a reconnect with a key that can read message media.
   - Cloning failure: fall back to the standard voice and say so, rather than failing the whole note.
   - Audio format: pass the correct file type to transcription.
3. Web personal voice: add a "Use my voice" step in the web app — read a 30–60 second passage (English or Hindi, already in the app), enroll it with consent, bound to your private browser session, then use it for replies. Label every reply clearly as "Your voice" or "Standard voice".
4. Add tests: a session can only use the voice it enrolled; a cloning failure falls back to standard voice with a label.
5. Retest: one WhatsApp voice note end to end and one web recording with your enrolled voice.

## Technical details
- `safeFailure` and `receiveTwilio` log `httpStatus` and provider body for non-gateway errors.
- New server function `enrollVoice(FormData)` reusing `cloneVoice`, storing `voiceId`/`voiceOwner` = demo session owner; `ownsVoice` check unchanged.
- Delete the cloned voice at the provider when the user deletes their data.
