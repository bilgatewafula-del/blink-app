// src/components/commerce/QrImage.js
// Renders a QR code locally in the browser (nothing is sent to a third-party QR service).
import { useEffect, useState } from 'react';

export default function QrImage({ text, size = 240, label = 'QR code' }) {
  const [src, setSrc] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let off = false;
    setSrc(''); setFailed(false);
    if (!text) return undefined;
    import('qrcode').then((m) => (m.default || m).toDataURL(text, { errorCorrectionLevel: 'M', margin: 2, width: size * 2, color: { dark: '#0B1020', light: '#FFFFFF' } }))
      .then((url) => { if (!off) setSrc(url); })
      .catch(() => { if (!off) setFailed(true); });
    return () => { off = true; };
  }, [text, size]);

  return (
    <div className="bg-white rounded-2xl border border-[#E2E8F0] p-3 inline-flex items-center justify-center" style={{ width: size + 24, height: size + 24 }}>
      {src ? <img src={src} alt={label} width={size} height={size} style={{ imageRendering: 'pixelated' }} draggable={false} />
        : failed ? <span className="text-[12px] text-red-600 text-center px-3">Could not draw the QR code.</span>
        : <div className="w-7 h-7 border-[3px] border-[#7C3AED]/25 border-t-[#7C3AED] rounded-full animate-spin" />}
    </div>
  );
}
