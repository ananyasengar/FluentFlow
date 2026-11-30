import { MessageCircle, Mic, ShieldCheck, Sparkles } from "lucide-react";

const chatLink = "https://wa.me/14155238886?text=join%20way-let";
const steps = [
  { title: "Join the chat", text: <>Tap the button or scan the code, then send <code>join way-let</code> to +1 415 523 8886.</> },
  { title: "Say hi", text: <>Send <code>Hi</code> and reply <code>I agree</code> once you’ve read how your audio is handled.</> },
  { title: "Record your voice", text: <>Send a 30–60 second voice note reading the passage, at your own pace.</> },
  { title: "Send any note", text: <>FluentFlow replies with a smoother version in your voice, ready to forward.</> },
];
const commands = [
  ["BALANCED", "Removes repeats and long blocks, keeps your words"],
  ["LIGHT", "Only removes repeated sounds"],
  ["FULL", "Tidier sentences, same meaning"],
  ["NATURAL", "Returns your note unchanged"],
  ["ADD VOICE", "Add a sample so it sounds more like you"],
  ["X should be Y", "Teach it a name or word"],
  ["DELETE MY DATA", "Erase your voice and settings"],
];

export function Launchpad() {
  return (
    <main className="min-h-screen bg-background text-foreground">
      <div className="mx-auto max-w-5xl px-5 py-10 sm:py-16">
        <header className="flex items-center gap-2 text-xl font-bold"><Mic className="size-6 text-primary" /> FluentFlow</header>
        <section className="mt-10 grid gap-10 md:grid-cols-[minmax(0,1fr)_280px] md:items-center">
          <div className="min-w-0">
            <p className="text-sm font-semibold uppercase tracking-wide text-primary">On WhatsApp · Hindi, English, Hinglish</p>
            <h1 className="mt-3 text-4xl font-bold leading-tight sm:text-5xl">Speak at your pace.<br />Send it your way.</h1>
            <p className="mt-4 max-w-xl text-lg text-muted-foreground">Send FluentFlow a voice note. It smooths repetitions and pauses as much as you choose, keeps your words, and replies in your own voice.</p>
            <a href={chatLink} target="_blank" rel="noreferrer" className="mt-7 inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 font-semibold text-primary-foreground shadow-md transition hover:opacity-90">
              <MessageCircle className="size-5" /> Chat on WhatsApp
            </a>
            <p className="mt-3 text-sm text-muted-foreground">Or message <strong>+1 415 523 8886</strong> with <code>join way-let</code></p>
          </div>
          <figure className="mx-auto w-64 rounded-2xl border border-border bg-card p-4 text-center shadow-sm">
            <img src="/whatsapp-qr.svg" alt="QR code that opens the FluentFlow WhatsApp chat" width={224} height={224} className="mx-auto w-full" fetchPriority="high" />
            <figcaption className="mt-2 text-sm text-muted-foreground">Scan with your phone camera</figcaption>
          </figure>
        </section>

        <section className="mt-16">
          <h2 className="text-2xl font-bold">Try it in a minute</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-xl border border-border bg-card p-5">
                <span className="flex size-8 items-center justify-center rounded-full bg-accent font-bold text-primary">{i + 1}</span>
                <h3 className="mt-3 font-semibold">{s.title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{s.text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-16 grid gap-8 md:grid-cols-2">
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-bold"><Sparkles className="size-5 text-primary" /> Things you can send</h2>
            <dl className="mt-5 divide-y divide-border rounded-xl border border-border bg-card">
              {commands.map(([c, d]) => (
                <div key={c} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-3 px-4 py-3 text-sm">
                  <dt><code className="font-semibold text-primary">{c}</code></dt><dd className="text-muted-foreground">{d}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div>
            <h2 className="flex items-center gap-2 text-2xl font-bold"><ShieldCheck className="size-5 text-primary" /> Your voice stays yours</h2>
            <ul className="mt-5 space-y-3 text-muted-foreground">
              <li>Nothing happens until you agree. Audio is processed on a server by speech services.</li>
              <li>Your personal voice works only for your own number.</li>
              <li>Reply audio is encrypted and deleted after it’s delivered; your original note is removed after processing.</li>
              <li>If your own voice isn’t ready, the reply clearly says it used a standard voice.</li>
              <li>Send <code>DELETE MY DATA</code> any time to erase everything.</li>
            </ul>
            <p className="mt-6 rounded-xl bg-accent p-4 text-sm">You choose how much to smooth. There’s nothing to fix about how you speak.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
