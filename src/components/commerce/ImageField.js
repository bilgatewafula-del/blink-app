// src/components/commerce/ImageField.js
// Image upload controls (single image or small gallery) built on the existing Cloudinary uploader.
import { useState } from 'react';
import { ImagePlus, Trash2, Plus } from 'lucide-react';
import { uploadToCloudinary } from '../../lib/upload';
import { Field } from './ui';

const OK_TYPES = /^image\/(jpeg|png|webp)$/;
const MAX_BYTES = 5 * 1024 * 1024;

function useUploader(onUrl) {
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!OK_TYPES.test(file.type)) { setError('Use a JPG, PNG or WebP image.'); return; }
    if (file.size > MAX_BYTES) { setError('Image must be under 5 MB.'); return; }
    setError(''); setProgress(1);
    try { const r = await uploadToCloudinary(file, 'image', (p) => setProgress(Math.max(1, p))); onUrl(r.secure_url); }
    catch (ex) { setError(ex?.message || 'Upload failed. Please try again.'); }
    setProgress(0);
  };
  return { progress, error, pick };
}

export function ImageField({ label, value, onChange, hint, ratio = '1.91/1', disabled }) {
  const up = useUploader(onChange);
  return (
    <Field label={label} hint={hint} error={up.error}>
      <div className="relative w-full rounded-xl bg-[#F1F5F9] border border-dashed border-[#CBD5E1] overflow-hidden flex items-center justify-center" style={{ aspectRatio: ratio }}>
        {value ? <img src={value} alt="" className="w-full h-full object-cover" /> : <ImagePlus size={26} strokeWidth={1.5} className="text-[#94A3B8]" />}
        {up.progress > 0 && <div className="absolute inset-0 bg-white/80 flex items-center justify-center font-bold text-[#6D28D9]">{Math.round(up.progress)}%</div>}
      </div>
      {!disabled && (
        <div className="flex items-center gap-3 mt-2">
          <label className="cursor-pointer"><span className="inline-flex px-3 py-2 rounded-lg text-[12.5px] font-bold bg-[#7C3AED]/10 text-[#6D28D9]">{value ? 'Replace image' : 'Upload image'}</span>
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={up.pick} disabled={up.progress > 0} /></label>
          {value && <button type="button" onClick={() => onChange('')} className="text-[12px] text-red-600 font-semibold flex items-center gap-1"><Trash2 size={13} /> Remove</button>}
        </div>
      )}
    </Field>
  );
}

export function GalleryField({ label, values = [], onChange, max = 6, hint, disabled }) {
  const up = useUploader((url) => onChange([...values, url].slice(0, max)));
  return (
    <Field label={label} hint={hint} error={up.error}>
      <div className="grid grid-cols-3 gap-2">
        {values.map((u, i) => (
          <div key={u} className="relative aspect-square rounded-xl overflow-hidden bg-[#F1F5F9]">
            <img src={u} alt="" className="w-full h-full object-cover" loading="lazy" />
            {!disabled && <button type="button" aria-label="Remove image" onClick={() => onChange(values.filter((_, j) => j !== i))} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center"><Trash2 size={12} /></button>}
          </div>
        ))}
        {!disabled && values.length < max && (
          <label className="aspect-square rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] flex flex-col items-center justify-center cursor-pointer text-[#64748B]">
            {up.progress > 0 ? <span className="font-bold text-[#6D28D9] text-[13px]">{Math.round(up.progress)}%</span> : <><Plus size={20} strokeWidth={1.75} /><span className="text-[11px] mt-0.5 font-semibold">Add</span></>}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={up.pick} disabled={up.progress > 0} />
          </label>
        )}
      </div>
    </Field>
  );
}
