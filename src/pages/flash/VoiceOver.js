import { useEffect, useRef, useState } from 'react';
import { Mic, Square, Trash2 } from 'lucide-react';

export default function VoiceOver({ videoRef, start, maxSec, value, onChange }) {
  const [recording, setRecording] = useState(false);
  const [err, setErr] = useState('');
  const [url, setUrl] = useState('');
  const rec = useRef(null);
  const timer = useRef(null);
  const alive = useRef(true);
  const supported = typeof window.MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  useEffect(() => {
    if (!value) { setUrl(''); return undefined; }
    const u = URL.createObjectURL(value);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [value]);

  const stop = () => { clearTimeout(timer.current); if (rec.current?.state === 'recording') rec.current.stop(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { alive.current = true; return () => { alive.current = false; stop(); }; }, []);

  const record = async () => {
    setErr('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      if (!alive.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      const r = new MediaRecorder(stream);
      const chunks = [];
      const v = videoRef.current;
      const wasMuted = v?.muted;
      r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (v) { v.pause(); v.muted = wasMuted; }
        if (!alive.current) return;
        setRecording(false);
        if (chunks.length) onChange(new Blob(chunks, { type: r.mimeType }));
      };
      rec.current = r;
      if (v) { v.currentTime = start; v.muted = true; v.play().catch(() => {}); }
      r.start();
      setRecording(true);
      timer.current = setTimeout(stop, maxSec * 1000);
    } catch { setErr('Allow microphone access to record.'); }
  };

  if (!supported) return <p className="text-[12px] text-[#64748B] mt-3">This browser cannot record a voiceover.</p>;
  return (
    <div className="mt-3 flex flex-col gap-2">
      <div className="flex gap-2">
        <button onClick={recording ? stop : record} className="h-11 px-4 rounded-full bg-[#7C3AED] text-white text-[13px] font-bold flex items-center gap-2">
          {recording ? <Square size={16} /> : <Mic size={16} />}{recording ? 'Stop' : value ? 'Record again' : 'Record voiceover'}
        </button>
        {value && !recording && <button onClick={() => onChange(null)} aria-label="Delete voiceover" className="w-11 h-11 flex items-center justify-center text-[#64748B]"><Trash2 size={18} /></button>}
      </div>
      {url && !recording && <audio src={url} controls className="w-full" />}
      {err && <p role="alert" className="text-[12px] text-[#B91C1C]">{err}</p>}
    </div>
  );
}
