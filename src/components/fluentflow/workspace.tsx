import { useEffect, useRef, useState } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Mic, MessageCircle, AudioLines, BookOpen, ShieldCheck, CircleHelp, ChevronRight, ArrowUpRight, Plus, SlidersHorizontal, Feather, Sparkles, WandSparkles, Volume2, Globe2, LockKeyhole, Pencil, Upload, Square, Send, Check, Copy, Download, Forward, ArrowRight, Trash2, X, CheckCheck, Stethoscope, Package, BriefcaseBusiness, Leaf, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Toaster } from "@/components/ui/sonner";
import { toast } from "sonner";
import { getSession, updateSession, submitAudio, smoothText, deleteData, enrollVoice } from "@/lib/fluentflow.functions";
import { modes, englishPassage, hindiPassage, noisySignal, type Language, type Smoothing, type VoiceResult } from "@/lib/fluentflow";
import { AudioPlayer, SoundMark, Waveform } from "./audio-player";

export const sessionOptions = { queryKey: ["fluentflow-session"], queryFn: () => getSession(), staleTime: Infinity };
type Panel = "consent" | "voice" | "words" | "privacy" | "help" | "whatsapp" | null;
type Note = { id: number; input: string; inputAudio?: string; result?: VoiceResult; waiting?: boolean; notice?: string; sample?: boolean };
const modeInfo = {
  LIGHT: { title: "Light touch", detail: "Just the clear repetitions", icon: Feather },
  BALANCED: { title: "Balanced", detail: "Smoother, still completely you", icon: Sparkles },
  FULL: { title: "Fully fluent", detail: "Smooth speech and grammar", icon: WandSparkles },
  NATURAL: { title: "Natural", detail: "Your original voice, unchanged", icon: Volume2 },
};
const samples = [
  { name: "Clinic", icon: Stethoscope, text: "m-m-mujhe mujhe kal subah ka appointment chahiye" },
  { name: "Delivery", icon: Package, text: "Bhaiya, I need the parcel by Friday, theek hai?" },
  { name: "Work", icon: BriefcaseBusiness, text: "I I wanted to um ask if if we can meet tomorrow. I was I mean am available in the morning." },
];

export function Workspace() {
  const { data: session } = useSuspenseQuery(sessionOptions);
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Smoothing>(session.mode);
  const [language, setLanguage] = useState<Language>(session.language);
  const [consent, setConsent] = useState(session.consent);
  const [panel, setPanel] = useState<Panel>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [text, setText] = useState("");
  const [sample, setSample] = useState(false);
  const [busy, setBusy] = useState(false);
  const [recording, setRecording] = useState(false);
  const [textOpen, setTextOpen] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [passageLanguage, setPassageLanguage] = useState<"English" | "Hindi">("English");
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [edit, setEdit] = useState<{ id: number; text: string } | null>(null);
  const [notice, setNotice] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const pendingAction = useRef<(() => void) | null>(null);
  const nextId = useRef(1);
  const lastBlob = useRef<Blob | null>(null);
  const enrollNext = useRef(false);
  const sampleFile = useRef<HTMLInputElement | null>(null);
  const [enrolling, setEnrolling] = useState(false);
  useEffect(() => { scroll.current?.scrollTo({ top: scroll.current.scrollHeight, behavior: "smooth" }); }, [notes, busy]);
  useEffect(() => () => { stream.current?.getTracks().forEach(track => track.stop()); if (recorder.current?.state === "recording") recorder.current.stop(); }, []);
  async function refresh() { await queryClient.invalidateQueries({ queryKey: sessionOptions.queryKey }); }
  function withConsent(action: () => void) { if (consent) action(); else { pendingAction.current = action; setPanel("consent"); } }
  async function acceptConsent() { setBusy(true); try { await updateSession({ data: { consent: true } }); setConsent(true); await refresh(); setPanel(null); const action = pendingAction.current; pendingAction.current = null; action?.(); } catch { setNotice("Private processing is not available just yet. Please try again."); } finally { setBusy(false); } }
  async function changeMode(value: Smoothing) { if (busy || recording) return; const previous = mode; setMode(value); try { await updateSession({ data: { mode: value } }); await refresh(); } catch { setMode(previous); toast("Your previous smoothing choice is still selected."); } }
  async function changeLanguage(value: Language) { const previous = language; setLanguage(value); try { await updateSession({ data: { language: value } }); await refresh(); } catch { setLanguage(previous); toast("Your previous language is still selected."); } }
  function finish(id: number, change: Partial<Note>) { setNotes(all => all.map(note => note.id === id ? { ...note, waiting: false, ...change } : note)); }
  async function sendText(value = text, existingId?: number) {
    if (!value.trim() || busy) return;
    if (mode === "NATURAL") { toast("Natural keeps your original recording. Send a voice note instead."); return; }
    const id = existingId ?? nextId.current++;
    if (!existingId) { setNotes(all => [...all, { id, input: value, waiting: true, sample }]); setText(""); setSample(false); }
    else finish(id, { waiting: true });
    setBusy(true);
    try { const response = await smoothText({ data: { text: value } }); if (response.ok) finish(id, { result: { original: value, cleaned: response.cleaned, audio: response.audio, voice: response.voice, language: language === "HINDI" ? "Hindi" : "Auto", confidence: 1, uncertain: [], needsConfirmation: false, noisy: false } }); else finish(id, { notice: response.message }); }
    catch { finish(id, { notice: "I missed a bit, could you send that part again?" }); }
    finally { setBusy(false); setEdit(null); }
  }
  async function sendAudio(blob: Blob) {
    if (blob.size > 8 * 1024 * 1024 || !blob.size) { toast("Please choose an audio note under 8 MB."); return; }
    lastBlob.current = blob;
    const id = nextId.current++;
    const inputAudio = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(blob); });
    setNotes(all => [...all, { id, input: "Voice note", inputAudio, waiting: true }]); setBusy(true);
    try {
      let noisy = false;
      try { const context = new AudioContext(); try { const audio = await context.decodeAudioData(await blob.arrayBuffer()); noisy = noisySignal(audio.getChannelData(0), audio.sampleRate); } finally { await context.close(); } } catch { /* Unsupported decoding does not prevent upload. */ }
      const form = new FormData(); form.append("audio", blob, "voice-note.webm"); form.append("noisy", String(noisy));
      const response = await submitAudio({ data: form });
      if (response.ok) finish(id, { result: response.result }); else finish(id, { notice: response.message });
    } catch { finish(id, { notice: "Your recording is still here. Please send it again when you're ready." }); }
    finally { setBusy(false); }
  }
  async function enrollSample(blob: Blob) {
    if (!blob.size || blob.size > 8 * 1024 * 1024) { toast("Please use a voice sample under 8 MB."); return; }
    setEnrolling(true);
    try { const form = new FormData(); form.append("audio", blob, "voice-sample.webm"); const response = await enrollVoice({ data: form }); if (response.ok) { await refresh(); toast(response.added ? "Sample added. Your voice should sound closer now." : "Your voice is ready. New replies will use it."); } else toast(response.message); }
    catch { toast("Your sample didn't go through. Please try again."); }
    finally { setEnrolling(false); }
  }
  async function startRecording() {
    if (busy) return;
    if (recording) { recorder.current?.stop(); setRecording(false); return; }
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast("Recording isn't available in this browser. You can upload a voice note."); return; }
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true }); stream.current = audioStream;
      const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find(type => MediaRecorder.isTypeSupported(type));
      const media = new MediaRecorder(audioStream, mimeType ? { mimeType } : {}); const chunks: Blob[] = []; recorder.current = media;
      media.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
      media.onstop = () => { audioStream.getTracks().forEach(track => track.stop()); setRecording(false); const recorded = new Blob(chunks, { type: media.mimeType || "audio/webm" }); if (enrollNext.current) { enrollNext.current = false; void enrollSample(recorded); } else void sendAudio(recorded); };
      media.start(); setRecording(true);
    } catch { toast("Microphone access is needed to record. You can also upload a voice note."); }
  }
  async function downloadAudio(src: string, share = false) {
    const blob = await fetch(src).then(r => r.blob()); const audioFile = new File([blob], "fluentflow-voice-note.mp3", { type: blob.type });
    if (share && navigator.canShare?.({ files: [audioFile] })) { try { await navigator.share({ files: [audioFile], title: "My voice note" }); } catch { /* Share dismissal is not a failure. */ } return; }
    const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = "fluentflow-voice-note.mp3"; a.click(); URL.revokeObjectURL(url);
    if (share) toast("Voice note downloaded. Attach it to your WhatsApp chat.");
  }
  async function addWord() { if (!from.trim() || !to.trim()) return; try { await updateSession({ data: { correction: { from: from.trim(), to: to.trim() } } }); await refresh(); setFrom(""); setTo(""); toast("Your correction is saved privately."); } catch { toast("Your correction couldn't be saved yet."); } }
  async function removeData() { setDeleting(true); try { await deleteData(); setConsent(false); setNotes([]); setText(""); setMode("BALANCED"); setLanguage("AUTO"); lastBlob.current = null; await refresh(); setPanel(null); setDeleteConfirm(false); toast("Your private settings and corrections have been deleted."); } catch { toast("Deletion didn't finish. Your data is still protected; please try again."); } finally { setDeleting(false); } }
  function newNote() { if (busy || recording) return; setNotes([]); setText(""); setEdit(null); lastBlob.current = null; }
  return <div className="app-shell">
    <aside className="sidebar">
      <Link to="/" className="brand"><span className="brand-icon"><SoundMark /></span>FluentFlow</Link>
      <p className="brand-tag">A little more ease. Still you.</p>
      <p className="side-label">Your space</p>
      <nav className="side-nav" aria-label="Your workspace">
        <Button variant="ghost" className="nav-action active" asChild><Link to="/"><MessageCircle />Voice notes</Link></Button>
        <Button variant="ghost" className="nav-action" onClick={() => setPanel("voice")}><AudioLines />My voice</Button>
        <Button variant="ghost" className="nav-action" onClick={() => setPanel("words")}><BookOpen />Personal words</Button>
        <Button variant="ghost" className="nav-action" onClick={() => setPanel("privacy")}><ShieldCheck />Privacy & data</Button>
      </nav>
      <div className="sidebar-bottom">
        <div className="whatsapp-side"><MessageCircle className="size-5 text-primary" /><h3>More comfortable on WhatsApp?</h3><p>Your everyday chats.<br />A little more ease.</p><Button variant="outline" className="connect-action" onClick={() => setPanel("whatsapp")}>Open WhatsApp setup<ArrowUpRight /></Button></div>
        <Button variant="ghost" className="nav-action mb-5" onClick={() => setPanel("help")}><CircleHelp />A little help</Button>
        <div className="side-footer"><ShieldCheck className="size-4 text-primary" /><span>Private by design.<br />Always in your control.</span></div>
      </div>
    </aside>
    <div className="main-shell">
      <header className="topbar"><span className="breadcrumb text-muted-foreground">Your space<ChevronRight className="size-3" /><span className="text-foreground">Voice notes</span></span><Link to="/" className="brand mobile-brand"><span className="brand-icon"><SoundMark /></span>FluentFlow</Link><div className="topbar-right"><span className="demo-badge"><span className="status-dot" />Web demo</span><Button variant="ghost" size="icon" aria-label="Help" title="Help" onClick={() => setPanel("help")}><CircleHelp className="text-muted-foreground" /></Button><span className="avatar" title="Private demo session">YOU</span></div></header>
      <main className="workspace">
        <div className="page-heading"><div><div className="eyebrow"><Leaf className="size-3" />A space to speak freely</div><h1>Your words. Your way.</h1><p>A little smoothing, without changing what you mean.</p></div><Button variant="outline" className="new-note" onClick={newNote} disabled={busy || recording}><Plus />New conversation</Button></div>
        <div className="workspace-grid">
          <section className="conversation" aria-label="Voice note conversation">
            <div className="chat-header"><div className="chat-identity"><span className="brand-icon"><SoundMark /></span><div><strong>FluentFlow</strong><span className="online-label"><span className="status-dot" />Here, at your pace</span></div></div><Button variant="ghost" size="icon" aria-label="Conversation privacy" title="Conversation privacy" onClick={() => setPanel("privacy")}><LockKeyhole className="size-4 text-muted-foreground" /></Button></div>
            <div className="chat-body" ref={scroll} aria-live="polite"><div className="day-label">YOUR PRIVATE CONVERSATION</div>
              <div className="bot-message"><span className="bot-avatar"><SoundMark /></span><div><div className="message-bubble"><p>Hi, I’m FluentFlow <span className="text-primary">✦</span><br />Send me a voice note, just as you speak.<br />We’ll keep your words, and find a little more flow.</p></div><div className="message-time">No rush. You’re in control.</div></div></div>
              {notes.length === 0 && <div className="welcome-art"><div className="sound-art"><Waveform art /></div><h2>Take your time. Be yourself.</h2><p>Pauses, repetitions, and all.<br />There’s no right way to start.</p></div>}
              {notes.map(note => <div key={note.id}><div className="user-message">{note.inputAudio ? <AudioPlayer src={note.inputAudio} label="original note" /> : <p className="m-0">{note.input}</p>}<div className="message-time flex items-center justify-end gap-1">{note.sample ? "Sample text" : "You"}<CheckCheck className="size-3 text-primary" /></div></div><div className="bot-message"><span className="bot-avatar"><SoundMark /></span><div className="min-w-0 flex-1"><div className="message-bubble max-w-none">
                {note.waiting && <div className="flex items-center gap-2"><LoaderCircle className="size-3 animate-spin text-primary" />Got it, tidying up.</div>}
                {note.notice && <><p>{note.notice}</p><Button variant="link" size="sm" className="px-0" disabled={busy} onClick={() => { if (note.inputAudio && lastBlob.current) void sendAudio(lastBlob.current); else void sendText(note.input); }}>Send again</Button></>}
                {note.result && <><div className="result-label"><Check className="size-3" />{note.result.needsConfirmation ? "A quick check, before your voice note" : note.result.voice === "original" ? "Your original, unchanged" : "A little more flow"}</div>
                  {note.result.audio && <AudioPlayer src={note.result.audio} label="smoothed note" />}
                  {edit?.id === note.id ? <div className="mt-3"><textarea aria-label="Correct the transcript" value={edit.text} onChange={e => setEdit({ id: note.id, text: e.target.value })} className="w-full min-h-24 rounded-md border bg-card p-2 text-xs" /><div className="flex gap-2 mt-2"><Button size="sm" disabled={busy} onClick={() => void sendText(edit.text, note.id)}><Check />Confirm & create audio</Button><Button variant="ghost" size="icon" aria-label="Cancel correction" onClick={() => setEdit(null)}><X /></Button></div></div> : <p className="result-text">{note.result.cleaned}</p>}
                  {note.result.needsConfirmation && !edit && <><p className="note-tip">{note.result.uncertain.length > 0 && <>Words to check: <strong>{note.result.uncertain.join(" · ")}</strong><br /></>}Did I get this right?</p><div className="result-actions"><Button size="sm" disabled={busy} onClick={() => void sendText(note.result?.cleaned ?? "", note.id)}><Check />Yes, create audio</Button><Button variant="outline" size="sm" onClick={() => setEdit({ id: note.id, text: note.result?.cleaned ?? "" })}><Pencil />Correct words</Button></div></>}
                  {!note.result.needsConfirmation && <><p className="note-tip">{note.result.voice === "standard" ? "Standard voice · not your own voice." : note.result.voice === "personal" ? "Your voice." : ""} {note.result.voice !== "original" && "Forward this to your contact."}</p><div className="result-actions">{note.result.audio && <><Button variant="outline" size="sm" onClick={() => void downloadAudio(note.result?.audio ?? "", true)}><Forward />Forward note</Button><Button variant="ghost" size="icon" title="Download audio" aria-label="Download audio" onClick={() => void downloadAudio(note.result?.audio ?? "")}><Download /></Button></>}<Button variant="ghost" size="icon" title="Copy text" aria-label="Copy text" onClick={() => { void navigator.clipboard.writeText(note.result?.cleaned ?? "").then(() => toast("Text copied.")); }}><Copy /></Button>{note.result.voice !== "original" && <Button variant="ghost" size="icon" title="Edit transcript" aria-label="Edit transcript" onClick={() => setEdit({ id: note.id, text: note.result?.cleaned ?? "" })}><Pencil /></Button>}</div></>}
                  {note.result.noisy && <div className="noise-tip">It’s noisy where you recorded; a quieter spot may help.</div>}
                </>}
              </div></div></div></div>)}
            </div>
            <div className="chat-composer"><div className={`recording-area ${recording ? "recording" : ""}`}><Button className="record-button" size="icon" aria-label={recording ? "Stop and send recording" : "Record a voice note"} disabled={busy} onClick={() => withConsent(() => void startRecording())}>{recording ? <Square /> : <Mic />}</Button><h3>{recording ? "Listening. Take all the time you need." : busy ? "Your note is being tidied up." : "Start with your voice"}</h3><p>{recording ? "Stop whenever you're ready." : "Hindi, English, or a little of both."}</p><div className="composer-options"><Button variant="ghost" className="upload-action" disabled={busy || recording} onClick={() => withConsent(() => file.current?.click())}><Upload />Upload a voice note</Button><span className="composer-divider">or</span><Button variant="ghost" className="upload-action" onClick={() => setTextOpen(v => !v)}><Pencil />Type a message</Button></div></div>
              <input ref={file} type="file" accept="audio/*,.ogg,.mp3,.m4a,.wav,.webm" className="hidden" aria-label="Upload audio file" onChange={e => { const selected = e.target.files?.[0]; if (selected) withConsent(() => void sendAudio(selected)); e.target.value = ""; }} />
              {(textOpen || text) && <form className="text-composer" onSubmit={e => { e.preventDefault(); withConsent(() => void sendText()); }}><textarea aria-label="Your message" placeholder="Your words, just as they are…" value={text} maxLength={4000} disabled={busy || recording} onChange={e => { setText(e.target.value); setSample(false); }} /><Button size="icon" type="submit" aria-label="Send message" title="Send message" disabled={busy || recording || !text.trim()}><Send /></Button></form>}
              <div className="sample-row"><span>Try a sample:</span>{samples.map(item => <Button key={item.name} variant="outline" className="sample-button" disabled={busy || recording} onClick={() => { setText(item.text); setSample(true); setTextOpen(true); }}><item.icon />{item.name}</Button>)}</div><div className="chat-privacy"><LockKeyhole className="size-2.5" />Audio isn’t saved in this web demo.</div>
            </div>
          </section>
          <aside className="settings-panel" aria-label="Voice preferences"><div><h2 className="settings-heading">Make it feel like you<SlidersHorizontal className="size-4 text-muted-foreground" /></h2><p className="settings-intro">Choose how much to smooth.<br />Your words always stay yours.</p><div className="mode-list" role="radiogroup" aria-label="Smoothing level">{modes.map(value => { const item = modeInfo[value]; return <Button key={value} variant="ghost" className={`mode-option ${mode === value ? "selected" : ""}`} role="radio" aria-checked={mode === value} disabled={busy || recording} onClick={() => void changeMode(value)}><span className="mode-icon"><item.icon /></span><span className="mode-copy"><strong>{item.title}{value === "BALANCED" && <span className="recommended">DEFAULT</span>}</strong><small>{item.detail}</small></span><span className="radio-dot" /></Button>; })}</div></div>
          <div><div className="settings-divider" /><label className="language-label" htmlFor="language"><Globe2 className="size-3.5 text-muted-foreground" />Message language</label><select id="language" className="language-select" value={language} disabled={busy || recording} onChange={e => { const value = e.target.value; if (value === "AUTO" || value === "HINDI" || value === "ENGLISH") void changeLanguage(value); }}><option value="AUTO">Auto-detect language</option><option value="HINDI">Hindi · हिंदी</option><option value="ENGLISH">English</option></select><p className="language-footnote">Hinglish is welcome, too.<br />We keep the way you say it.</p><div className="settings-divider" /><div className="voice-status"><span className="voice-status-icon"><AudioLines className="size-4" /></span><div><strong>Your reply voice</strong><p>Standard demo voice</p></div><Button variant="ghost" size="icon" className="voice-edit" title="My voice" aria-label="My voice settings" onClick={() => setPanel("voice")}><Pencil className="size-3" /></Button></div><div className="promise"><ShieldCheck /><h3>Your voice. Your choice.</h3><p>Stuttering is part of who you are.<br />Smoothing is an option, never an obligation.</p></div><Button variant="link" size="sm" className="text-[10px] p-0 mt-3" onClick={() => setPanel("words")}><BookOpen className="size-3" />Your personal words<ArrowRight className="size-3" /></Button></div></aside>
        </div>
        <div className="bottom-note"><Leaf className="size-3" />Made for everyday conversations. Not a treatment or a cure.</div>
      </main>
    </div>
    <Dialog open={panel !== null} onOpenChange={open => { if (!open) { setPanel(null); pendingAction.current = null; setNotice(""); } }}><DialogContent className="dialog-content"><DialogHeader><DialogTitle>{panel === "consent" ? "Your voice, with your permission" : panel === "voice" ? "A voice that sounds like you" : panel === "words" ? "Your personal words" : panel === "privacy" ? "Your privacy, in your hands" : panel === "whatsapp" ? "FluentFlow on WhatsApp" : "A little help"}</DialogTitle><DialogDescription>{panel === "consent" ? "A private space starts with a clear choice." : panel === "words" ? "Names, places, and words that matter to you." : panel === "whatsapp" ? "Twilio WhatsApp Sandbox · prototype" : "Your words always stay yours."}</DialogDescription></DialogHeader><div className="dialog-copy">
      {panel === "consent" && <><p>FluentFlow processes your audio on a server using speech and language services. These services may retain data under their own policies.</p><p>This web demo uses a <strong className="text-foreground">standard voice, not your own cloned voice</strong>. Audio is held only for processing and returned to this browser; we don’t save it here. Your private preferences and word corrections are encrypted.</p><p>You can review the text, keep your original note, or delete your settings at any time. Only send your own voice and avoid sensitive information in this prototype.</p>{notice && <p>{notice}</p>}<Button className="w-full mt-3" disabled={busy} onClick={() => void acceptConsent()}><ShieldCheck />I agree</Button></>}
      {panel === "voice" && <><p>{session.personalVoice ? `Your voice is ready, learned from ${session.samples} sample${session.samples === 1 ? "" : "s"}. To make it sound more like you, add another 30–60 second sample in a quiet room, in the language you usually speak.` : session.cloningAvailable ? "Read the passage below for 30–60 seconds in your own voice. Take your time — pauses are fine." : "Your voice service plan doesn't allow copying voices yet, so replies use a standard voice. Upgrade the voice service plan to turn this on."}</p><div className="flex gap-2 mb-3"><Button variant={passageLanguage === "English" ? "secondary" : "ghost"} size="sm" onClick={() => setPassageLanguage("English")}>English</Button><Button variant={passageLanguage === "Hindi" ? "secondary" : "ghost"} size="sm" onClick={() => setPassageLanguage("Hindi")}>हिंदी</Button></div><div className="passage">{passageLanguage === "Hindi" ? hindiPassage : englishPassage}</div>{session.cloningAvailable && <div className="flex gap-2 mb-3"><Button className="flex-1" disabled={busy || enrolling || (recording && !enrollNext.current)} onClick={() => withConsent(() => { if (!recording) enrollNext.current = true; void startRecording(); })}>{recording && enrollNext.current ? <><Square />Stop and save</> : enrolling ? <><LoaderCircle className="animate-spin" />Saving your voice…</> : <><Mic />{session.personalVoice ? "Add another sample" : "Record my sample"}</>}</Button><Button variant="outline" disabled={busy || enrolling || recording} onClick={() => withConsent(() => sampleFile.current?.click())}><Upload />Upload</Button><input ref={sampleFile} type="file" accept="audio/*,.ogg,.mp3,.m4a,.wav,.webm" className="hidden" aria-label="Upload voice sample" onChange={e => { const selected = e.target.files?.[0]; if (selected) void enrollSample(selected); e.target.value = ""; }} /></div>}<p>Only use your own voice. Your voice stays tied to this browser's private session; deleting your data removes it.</p></>}
      {panel === "words" && <><p>For example, “Anaya should be Ananya.” Corrections stay private to this session and are used in later notes.</p><form className="correction-form" onSubmit={e => { e.preventDefault(); withConsent(() => void addWord()); }}><Input aria-label="Word heard" placeholder="Word heard" value={from} maxLength={100} onChange={e => setFrom(e.target.value)} /><ArrowRight className="size-4 shrink-0" /><Input aria-label="Correct word" placeholder="Correct word" value={to} maxLength={100} onChange={e => setTo(e.target.value)} /><Button size="icon" type="submit" aria-label="Save correction" disabled={!from.trim() || !to.trim()}><Plus /></Button></form>{session.corrections.length === 0 ? <p className="text-xs">No personal words yet.</p> : session.corrections.map(word => <div className="word-row" key={word.from}><span>{word.from}</span><ArrowRight className="size-3" /><strong>{word.to}</strong><Check className="size-3 ml-auto text-primary" /></div>)}</>}
      {panel === "privacy" && <><p><strong className="text-foreground">Audio stays temporary.</strong> Your recordings and replies stay in this browser conversation. Starting a new conversation clears them.</p><p><strong className="text-foreground">Settings stay private.</strong> Consent, smoothing, language and personal words are encrypted and tied to this browser’s private session. Message content is never written to app logs.</p><p>Speech services and WhatsApp have their own retention policies. WhatsApp voice profiles are separate and must be removed by sending <strong>DELETE MY DATA</strong> to the bot.</p>{deleteConfirm ? <><p>Delete this browser’s consent, preferences and personal words? This cannot be undone.</p><div className="flex gap-2"><Button variant="destructive" disabled={deleting} onClick={() => void removeData()}><Trash2 />{deleting ? "Deleting…" : "Yes, delete my data"}</Button><Button variant="outline" onClick={() => setDeleteConfirm(false)}>Keep my data</Button></div></> : <Button variant="outline" className="text-destructive w-full mt-2" disabled={busy || recording} onClick={() => setDeleteConfirm(true)}><Trash2 />Delete my data</Button>}</>}
      {panel === "whatsapp" && <><p>{session.whatsappReady ? "Twilio is connected. Complete the sandbox steps below, then send Hi from your phone." : "Twilio is connected. The incoming-message setup still needs to be completed."}</p><div className="setup-step"><strong>1. Join your sandbox</strong><p>In Twilio Console → Messaging → Try it out → Send a WhatsApp message, send <code>join twilio-trial</code> to the sandbox number.</p></div><div className="setup-step"><strong>2. Set the incoming message address</strong><code>https://project--8204d9b8-b800-4c7f-bac1-33896268df59.lovable.app/api/public/twilio/webhook</code><p>Choose POST. Publish FluentFlow before testing this address.</p></div><div className="setup-step"><strong>3. Start your private conversation</strong><p>Send “Hi”, then “I agree”. Use your own voice for enrollment. Never enroll another person’s voice.</p></div><p className="text-xs">Sandbox members must join before replies can arrive. The web demo remains available while WhatsApp is being set up.</p></>}
      {panel === "help" && <><p>Speak in Hindi, English or Hinglish. Long pauses are welcome; recording ends only when you stop it.</p><p><strong className="text-foreground">Light touch</strong> removes clear repetitions. <strong className="text-foreground">Balanced</strong> also removes fillers and false starts. <strong className="text-foreground">Fully fluent</strong> also smooths grammar. <strong className="text-foreground">Natural</strong> keeps your original audio.</p><p>Review every reply before sharing. If we missed a word, choose the pencil to correct it. “Forward note” opens your phone’s share options, or downloads the audio on a computer.</p><p>WhatsApp commands: LIGHT, BALANCED, FULL, NATURAL, LANGUAGE HINDI / ENGLISH / AUTO, DELETE MY DATA, HELP.</p><Button variant="outline" className="w-full" onClick={() => setPanel("privacy")}><ShieldCheck />Privacy & data</Button></>}
    </div></DialogContent></Dialog>
    <Toaster position="bottom-center" />
  </div>;
}