export const modes = ["LIGHT", "BALANCED", "FULL", "NATURAL"] as const;
export type Smoothing = (typeof modes)[number];
export type Language = "AUTO" | "HINDI" | "ENGLISH";
export type WordCorrection = { from: string; to: string };
export function audioFilename(mime: string): string {
  const type = mime.split(";")[0];
  const extension: Record<string, string> = { "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/wav": "wav", "audio/x-wav": "wav", "audio/ogg": "ogg", "audio/flac": "flac", "audio/webm": "webm", "video/webm": "webm" };
  return `voice-note.${extension[type ?? ""] ?? "webm"}`;
}
export type VoiceResult = { original: string; cleaned: string; language: string; confidence: number | null; uncertain: string[]; needsConfirmation: boolean; audio: string | null; voice: "standard" | "personal" | "original"; noisy: boolean };
export const englishPassage = "Hello, this is my voice. I am speaking in my own time, and there is no need to hurry. Today I would like to book an appointment for tomorrow morning. I also need to ask about my delivery. Please let me know when it will arrive. Thank you for listening. I am happy to share this message in my own words.";
export const hindiPassage = "नमस्ते, यह मेरी आवाज़ है। मैं आराम से, अपने समय में बोल रहा हूँ। जल्दी करने की कोई ज़रूरत नहीं है। मुझे कल सुबह का अपॉइंटमेंट चाहिए। मुझे अपनी डिलीवरी के बारे में भी पूछना है। कृपया बताइए कि मेरा सामान कब पहुँचेगा। मेरी बात सुनने के लिए धन्यवाद। मैं अपनी बात अपने शब्दों में कहना चाहता हूँ।";

export function lightCleanup(text: string): string {
  let value = text.replace(/(?<![\p{L}])([\p{L}]{1,3})-(?:\1-)*([\p{L}]+)/giu, (all: string, sound: string, word: string) => word.toLowerCase().startsWith(sound.toLowerCase()) ? word : all);
  for (let i = 0; i < 5; i++) value = value.replace(/(?<![\p{L}])([\p{L}]+)(?:\s+\1)+(?![\p{L}])/giu, "$1");
  return value.trim();
}
export function confidenceFromLogprobs(values: number[]): number | null {
  if (!values.length) return null;
  return Math.max(0, Math.min(1, values.reduce((sum, n) => sum + Math.exp(n), 0) / values.length));
}
export function shouldConfirm(confidence: number | null): boolean { return confidence === null || confidence < 0.6; }
export function applyCorrections(text: string, words: WordCorrection[]): string {
  return words.reduce((value, word) => {
    const escaped = word.from.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return value.replace(new RegExp(`(?<![\\p{L}])${escaped}(?![\\p{L}])`, "giu"), word.to);
  }, text);
}
export function parseCommand(text: string) {
  const normalized = text.trim().toUpperCase();
  const aliases: Record<string, string> = { "हल्का": "LIGHT", "संतुलित": "BALANCED", "पूरा": "FULL", "प्राकृतिक": "NATURAL", "मेरा डेटा हटाएं": "DELETE MY DATA", "मदद": "HELP", "मैं सहमत हूँ": "I AGREE", "हाँ": "YES", "भाषा हिंदी": "LANGUAGE HINDI", "भाषा अंग्रेज़ी": "LANGUAGE ENGLISH", "भाषा ऑटो": "LANGUAGE AUTO", "आवाज़ जोड़ें": "ADD VOICE", "MORE VOICE": "ADD VOICE", "ADD SAMPLE": "ADD VOICE" };
  if (["OPTIONS", "MENU", "COMMANDS", "MODES", "INFO"].includes(normalized)) return "HELP";
  return aliases[normalized] ?? normalized;
}
export function ownsVoice(owner: string, requester: string): boolean { return Boolean(owner) && owner === requester; }
export function noisySignal(samples: Float32Array, sampleRate: number): boolean {
  const windowSize = Math.max(1, Math.floor(sampleRate * 0.05));
  const levels: number[] = [];
  for (let i = 0; i < samples.length; i += windowSize) {
    const chunk = samples.subarray(i, i + windowSize);
    levels.push(Math.sqrt(chunk.reduce((sum, n) => sum + n * n, 0) / chunk.length));
  }
  levels.sort((a, b) => a - b);
  const low = levels[Math.floor(levels.length * 0.2)] ?? 0;
  const high = levels[Math.floor(levels.length * 0.9)] ?? 0;
  return low > 0.025 && high / Math.max(low, 0.0001) < 3.2;
}