import { useRef, useState } from "react";
import { Play, Pause } from "lucide-react";
import { Button } from "@/components/ui/button";

export function SoundMark() {
  return <svg viewBox="0 0 24 26" fill="none" aria-hidden="true"><path d="M3 11v4M8 6v14M13 2v22M18 7v12M23 11v4" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" /></svg>;
}
export function Waveform({ playing = false, art = false }: { playing?: boolean; art?: boolean }) {
  return <svg className={`waveform ${playing ? "playing" : ""}`} viewBox="0 0 220 75" fill="currentColor" aria-hidden="true">{Array.from({ length: 44 }, (_, i) => {
    const height = art ? 5 + Math.pow(Math.sin(i * 0.57), 2) * (14 + 43 * Math.pow(Math.sin(i * 0.095), 2)) : 5 + Math.abs(Math.sin(i * 0.8) * Math.cos(i * 0.21)) * 40;
    return <rect key={i} x={i * 5} y={(75 - height) / 2} width="2.8" height={height} rx="1.4" opacity={art && (i < 8 || i > 34) ? 0.25 : 0.85} />;
  })}</svg>;
}
export function AudioPlayer({ src, label }: { src: string; label: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [failed, setFailed] = useState(false);
  const seconds = (value: number) => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, "0")}`;
  async function toggle() { const element = audio.current; if (!element) return; if (playing) element.pause(); else { try { await element.play(); } catch { setFailed(true); } } }
  return <div><div className="audio-player">
    <audio ref={audio} src={src} preload="metadata" onLoadedMetadata={() => { const value = audio.current?.duration; if (value && Number.isFinite(value)) setDuration(value); }} onTimeUpdate={() => setTime(audio.current?.currentTime ?? 0)} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setTime(0); }} />
    <Button size="icon" className="audio-play" aria-label={`${playing ? "Pause" : "Play"} ${label}`} onClick={toggle}>{playing ? <Pause /> : <Play className="ml-0.5" />}</Button>
    <Waveform playing={playing} />
    <span className="audio-duration">{seconds(playing ? time : duration)}</span>
    <Button variant="ghost" size="sm" className="px-1 text-[10px]" aria-label="Change playback speed" title="Change playback speed" onClick={() => { const value = speed === 1 ? 1.25 : speed === 1.25 ? 1.5 : 1; setSpeed(value); if (audio.current) audio.current.playbackRate = value; }}>{speed}×</Button>
  </div>{failed && <p className="note-tip">Playback paused. You can still download this note.</p>}</div>;
}