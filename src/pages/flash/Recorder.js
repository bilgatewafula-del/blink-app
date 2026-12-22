import { useEffect, useRef, useState } from 'react';
import { X, SwitchCamera, Pause, Play, Check, Circle } from 'lucide-react';

const EFFECTS = [
  ['None', 'none', 0], ['Beauty', 'brightness(1.06) saturate(1.05)', 0.4], ['Warm', 'sepia(.25) saturate(1.3)', 0],
  ['Cool', 'hue-rotate(12deg) saturate(1.1)', 0], ['Vintage', 'sepia(.55) contrast(.92)', 0], ['B&W', 'grayscale(1) contrast(1.1)', 0],
];

export default function Recorder({ maxSec, onDone, onClose }) {
  const canvas = useRef(null);
  const cam = useRef(null);
  const rec = useRef(null);
  const chunks = useRef([]);
  const secs = useRef(0);
  const effect = useRef(0);
  const [fx, setFx] = useState(0);
  const [facing, setFacing] = useState('user');
  const [state, setState] = useState('idle');
  const [time, setTime] = useState(0);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState('');
  const canFilter = 'filter' in CanvasRenderingContext2D.prototype;

  useEffect(() => {
    let live = true, frame = 0, stream = null;
    const video = document.createElement('video');
    video.muted = true; video.playsInline = true;
    setReady(false);
    const draw = () => {
      const c = canvas.current, g = c?.getContext('2d');
      if (g && video.videoWidth) {
        const scale = Math.max(c.width / video.videoWidth, c.height / video.videoHeight);
        const w = video.videoWidth * scale, h = video.videoHeight * scale;
        const [, css, soft] = EFFECTS[effect.current];
        g.save();
        if (facing === 'user') { g.translate(c.width, 0); g.scale(-1, 1); }
        g.filter = css;
        g.drawImage(video, (c.width - w) / 2, (c.height - h) / 2, w, h);
        if (soft) { g.globalAlpha = soft; g.filter = css + ' blur(6px)'; g.drawImage(video, (c.width - w) / 2, (c.height - h) / 2, w, h); }
        g.restore();
      }
      frame = requestAnimationFrame(draw);
    };
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: true })
      .then((s) => {
        if (!live) { s.getTracks().forEach((t) => t.stop()); return; }
        stream = s; cam.current = s; video.srcObject = s; video.play().catch(() => {}); setReady(true); draw();
      })
      .catch(() => setErr('Allow camera and microphone access to record.'));
    if (!navigator.mediaDevices) setErr('This browser cannot open the camera.');
    return () => { live = false; cancelAnimationFrame(frame); stream?.getTracks().forEach((t) => t.stop()); };
  }, [facing]);

  const pause = () => { if (rec.current?.state === 'recording') { rec.current.pause(); setState('paused'); } };
  const resume = () => { rec.current.resume(); setState('recording'); };
  const finish = () => { if (rec.current && rec.current.state !== 'inactive') rec.current.stop(); };

  useEffect(() => {
    if (state !== 'recording') return undefined;
    const t = setInterval(() => { secs.current += 0.1; setTime(secs.current); if (secs.current >= maxSec) finish(); }, 100);
    const hide = () => { if (document.hidden) pause(); };
    document.addEventListener('visibilitychange', hide);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', hide); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, maxSec]);
  useEffect(() => () => { if (rec.current && rec.current.state !== 'inactive') { rec.current.onstop = null; rec.current.stop(); } }, []);

  const start = () => {
    try {
      const out = canvas.current.captureStream(30);
      cam.current.getAudioTracks().forEach((t) => out.addTrack(t));
      const type = ['video/mp4', 'video/webm;codecs=vp8,opus', 'video/webm'].find((m) => MediaRecorder.isTypeSupported(m));
      const r = new MediaRecorder(out, { mimeType: type, videoBitsPerSecond: 3000000 });
      chunks.current = []; secs.current = 0;
      r.ondataavailable = (e) => { if (e.data.size) chunks.current.push(e.data); };
      r.onstop = () => {
        const mime = type.split(';')[0];
        const name = 'rec-' + secs.current.toFixed(1) + 's.' + mime.split('/')[1];
        onDone(new File(chunks.current, name, { type: mime }));
      };
      rec.current = r; r.start(1000); setState('recording');
    } catch { setErr('Recording is not supported in this browser.'); }
  };

  const round = 'w-14 h-14 rounded-full flex items-center justify-center text-white bg-white/20';
  return (
    <div className="fixed inset-0 z-[70] bg-black flex flex-col" role="dialog" aria-label="Camera">
      <div className="flex justify-between items-center p-3 text-white">
        <button onClick={onClose} aria-label="Close camera" className={round}><X size={22} /></button>
        <span className="font-bold tabular-nums">{Math.floor(time)}s / {Math.floor(maxSec)}s</span>
        <button onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')} disabled={state !== 'idle'} aria-label="Switch camera" className={round + ' disabled:opacity-30'}><SwitchCamera size={22} /></button>
      </div>
      <canvas ref={canvas} width={720} height={1280} className="flex-1 min-h-0 w-full object-contain" />
      {err && <p role="alert" className="text-white text-center text-[13px] px-4">{err}</p>}
      {canFilter ? (
        <div className="flex gap-2 overflow-x-auto px-3 py-2">
          {EFFECTS.map(([name], i) => (
            <button key={name} onClick={() => { effect.current = i; setFx(i); }} className={'shrink-0 h-10 px-4 rounded-full text-[13px] font-bold ' + (fx === i ? 'bg-white text-black' : 'bg-white/15 text-white')}>{name}</button>
          ))}
        </div>
      ) : <p className="text-white/70 text-center text-[12px] py-2">Live effects are not supported in this browser.</p>}
      <div className="flex justify-center gap-6 p-4">
        {state === 'idle' ? <button onClick={start} disabled={!ready} aria-label="Start recording" className={round + ' !bg-[#E11D48] disabled:opacity-40'}><Circle size={26} fill="#fff" /></button> : (
          <>
            <button onClick={state === 'recording' ? pause : resume} aria-label={state === 'recording' ? 'Pause' : 'Resume'} className={round}>{state === 'recording' ? <Pause size={22} /> : <Play size={22} />}</button>
            <button onClick={finish} aria-label="Finish recording" className={round + ' !bg-[#7C3AED]'}><Check size={24} /></button>
          </>
        )}
      </div>
    </div>
  );
}
