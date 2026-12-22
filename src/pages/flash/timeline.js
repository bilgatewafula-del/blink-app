import { useEffect, useRef, useState } from 'react';
import { Play, Pause, Music, Trash2 } from 'lucide-react';

// Plays the main video and every added clip in order, before anything is uploaded.
export function Timeline({ main, start, end, clips }) {
  const video = useRef(null);
  const [urls, setUrls] = useState([]);
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const files = [main, ...clips.map((c) => c.file)];
  const parts = [{ start, end }, ...clips];
  const at = Math.min(i, parts.length - 1);

  useEffect(() => {
    const next = files.map((f) => URL.createObjectURL(f));
    setUrls(next); setI(0); setPlaying(false);
    return () => next.forEach((u) => URL.revokeObjectURL(u));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [main, clips]);

  const ready = () => { const v = video.current; v.currentTime = parts[at].start; if (playing) v.play().catch(() => setPlaying(false)); };
  const next = () => { if (at < parts.length - 1) setI(at + 1); else { setPlaying(false); video.current.pause(); setI(0); video.current.currentTime = start; } };
  const toggle = () => { const v = video.current; if (playing) v.pause(); else v.play().catch(() => {}); setPlaying(!playing); };

  return (
    <div className="flex flex-col gap-2">
      <video ref={video} key={at} src={urls[at]} playsInline preload="metadata" onLoadedMetadata={ready} onEnded={next}
        onTimeUpdate={(e) => { if (e.target.currentTime >= parts[at].end - 0.05) next(); }} className="w-full h-40 bg-black rounded-xl object-contain" />
      <div className="flex items-center gap-2">
        <button onClick={toggle} aria-label={playing ? 'Pause timeline' : 'Play timeline'} className="w-10 h-10 shrink-0 rounded-full bg-[#7C3AED] text-white flex items-center justify-center">{playing ? <Pause size={16} /> : <Play size={16} />}</button>
        <div className="flex-1 flex gap-0.5">
          {parts.map((p, n) => (
            <button key={n} onClick={() => setI(n)} aria-label={'Go to clip ' + (n + 1)} style={{ flexGrow: Math.max(0.5, p.end - p.start) }}
              className={'h-10 basis-0 min-w-[28px] rounded-md text-[12px] font-bold ' + (n === at ? 'bg-[#7C3AED] text-white' : 'bg-[#EDE9FE] text-[#5B21B6]')}>{n + 1}</button>
          ))}
        </div>
      </div>
    </div>
  );
}

export const TRANSITIONS = [['', 'Cut'], ['fade', 'Fade'], ['slideleft', 'Slide'], ['wipeleft', 'Wipe'], ['circleopen', 'Circle']];

export function TransitionPicker({ value, onChange }) {
  return (
    <label className="text-[13px] font-bold text-[#111827]">Transition between clips
      <select value={value} onChange={(e) => onChange(e.target.value)} className="block w-full mt-1 rounded-xl border border-[#E2E8F0] bg-white px-3 py-2">
        {TRANSITIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  );
}

export function MusicPanel({ value, onChange }) {
  const [owns, setOwns] = useState(false);
  return (
    <div className="mt-3 flex flex-col gap-2 text-[13px] text-[#111827]">
      <p className="font-bold flex items-center gap-2"><Music size={16} />Music</p>
      {value ? (
        <>
          <div className="flex items-center gap-2"><span className="flex-1 truncate">{value.file.name}</span>
            <button aria-label="Remove music" onClick={() => onChange(null)} className="w-10 h-10 flex items-center justify-center"><Trash2 size={16} /></button></div>
          <label className="flex items-center gap-3">Volume {100 + value.volume}%
            <input type="range" min="-90" max="0" step="5" value={value.volume} onChange={(e) => onChange({ ...value, volume: Number(e.target.value) })} className="flex-1 accent-[#7C3AED]" /></label>
        </>
      ) : (
        <>
          <label className="flex items-start gap-2"><input type="checkbox" checked={owns} onChange={(e) => setOwns(e.target.checked)} />I made this music or I have a licence to use it</label>
          <input type="file" accept="audio/*" disabled={!owns} className="disabled:opacity-40" onChange={(e) => { const f = e.target.files[0]; if (f && f.size <= 15 * 1024 * 1024) onChange({ file: f, volume: -50 }); }} />
          <p className="text-[11px] text-[#64748B]">Audio files up to 15 MB. You will hear the mix after publishing.</p>
        </>
      )}
    </div>
  );
}
