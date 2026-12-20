// src/components/commerce/QrScanner.js
// Camera QR scanner (works in mobile browsers and WebViews). Decoding happens on the device with jsQR;
// frames are never uploaded. Calls onCode(text) at most once every `cooldownMs` for the same text.
import { useEffect, useRef, useState } from 'react';
import { CameraOff } from 'lucide-react';

export default function QrScanner({ onCode, paused = false, cooldownMs = 2500 }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const last = useRef({ text: '', at: 0 });
  const pausedRef = useRef(paused);
  const cb = useRef(onCode);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => { pausedRef.current = paused; }, [paused]);
  useEffect(() => { cb.current = onCode; }, [onCode]);

  useEffect(() => {
    let stream = null, raf = 0, stopped = false, jsQR = null, tick = 0;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setError('This device or browser does not support camera scanning. Enter the code manually.'); return; }
      try {
        jsQR = (await import('jsqr')).default;
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = videoRef.current;
        v.srcObject = stream; v.setAttribute('playsinline', 'true');
        await v.play();
        setReady(true);
        const loop = () => {
          if (stopped) return;
          raf = requestAnimationFrame(loop);
          tick += 1;
          if (tick % 3 !== 0 || pausedRef.current || v.readyState < 2) return;   // ~20 fps decode budget
          const c = canvasRef.current; if (!c) return;
          const scale = Math.min(1, 640 / (v.videoWidth || 640));
          c.width = Math.floor(v.videoWidth * scale); c.height = Math.floor(v.videoHeight * scale);
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(v, 0, 0, c.width, c.height);
          const img = ctx.getImageData(0, 0, c.width, c.height);
          const hit = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
          if (hit?.data) {
            const now = Date.now();
            if (hit.data === last.current.text && now - last.current.at < cooldownMs) return;
            last.current = { text: hit.data, at: now };
            cb.current?.(hit.data);
          }
        };
        raf = requestAnimationFrame(loop);
      } catch (e) {
        setError(e?.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in your browser settings, or enter the code manually.' : 'Could not start the camera. Enter the code manually.');
      }
    })();
    return () => { stopped = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, [cooldownMs]);

  if (error) return (
    <div className="rounded-2xl bg-[#F1F5F9] border border-[#E2E8F0] p-6 text-center">
      <CameraOff size={28} strokeWidth={1.5} className="mx-auto text-[#94A3B8]" />
      <p className="text-[#475569] text-[13px] mt-2 leading-snug">{error}</p>
    </div>
  );
  return (
    <div className="relative rounded-2xl overflow-hidden bg-black aspect-square max-w-[420px] mx-auto">
      <video ref={videoRef} muted playsInline className="w-full h-full object-cover" />
      <canvas ref={canvasRef} className="hidden" />
      <div className="absolute inset-[12%] rounded-2xl border-2 border-white/80 pointer-events-none shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
      {!ready && <div className="absolute inset-0 flex items-center justify-center text-white/80 text-[13px]">Starting camera…</div>}
    </div>
  );
}
