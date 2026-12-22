import { ArrowUp, ArrowDown, Trash2, Plus } from 'lucide-react';

export const MAX_CLIPS = 4;
export const NO_ADJUST = { brightness: 0, contrast: 0, saturation: 0 };
export const clipLength = (c) => Math.max(0, c.end - c.start);

// Extra clips are joined after the main video, each filled to the same 9:16 frame.
export const spliceParts = (clips, transition) => clips.flatMap((c) => [
  'fl_splice' + (transition ? ':transition_(name_' + transition + ';du_0.5)' : '') + ',l_video:' + c.publicId.replace(/\//g, ':'), 'c_fill,w_720,h_1280',
  'so_' + c.start.toFixed(2) + ',eo_' + c.end.toFixed(2), 'fl_layer_apply',
]);
export const adjustParts = (a) => Object.entries(a).filter(([, v]) => v).map(([k, v]) => 'e_' + k + ':' + v);
export const adjustCss = (a) => ['brightness', 'contrast', 'saturation']
  .map((k) => (k === 'saturation' ? 'saturate' : k) + '(' + (100 + a[k]) + '%)').join(' ');

const num = 'w-16 rounded-lg border border-[#E2E8F0] px-2 py-1.5 text-[13px] text-[#111827]';
const tool = 'w-10 h-10 flex items-center justify-center text-[#64748B] disabled:opacity-30';

export function ClipsPanel({ clips, onChange, onAdd }) {
  const patch = (i, v) => onChange(clips.map((c, n) => (n === i ? { ...c, ...v } : c)));
  const move = (i, d) => { const a = [...clips]; [a[i], a[i + d]] = [a[i + d], a[i]]; onChange(a); };
  // splitting makes two pieces of one file, so either half can be moved or removed
  const split = (i) => { const c = clips[i], mid = Math.round((c.start + c.end) * 5) / 10; onChange([...clips.slice(0, i), { ...c, end: mid }, { ...c, start: mid }, ...clips.slice(i + 1)]); };
  return (
    <div className="px-4 flex flex-col gap-2">
      {clips.map((c, i) => (
        <div key={i} className="rounded-xl border border-[#E2E8F0] p-2">
          <p className="text-[13px] font-semibold text-[#111827] truncate">{i + 2}. {c.file.name}</p>
          <div className="flex items-center gap-1 text-[12px] text-[#64748B]">
            {['start', 'end'].map((k) => (
              <input key={k} aria-label={'Clip ' + k + ' seconds'} type="number" step="0.5" min="0" max={c.duration} value={c[k]} className={num}
                onChange={(e) => { const v = Math.min(c.duration, Math.max(0, Number(e.target.value))); if (k === 'start' ? v < c.end : v > c.start) patch(i, { [k]: v }); }} />
            ))}
            <button className="px-2 h-10 font-bold text-[#7C3AED] disabled:opacity-30" disabled={clips.length >= MAX_CLIPS || clipLength(c) < 2} onClick={() => split(i)}>Split</button>
            <button aria-label="Move earlier" className={tool} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
            <button aria-label="Move later" className={tool} disabled={i === clips.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
            <button aria-label="Remove clip" className={tool} onClick={() => onChange(clips.filter((_, n) => n !== i))}><Trash2 size={16} /></button>
          </div>
        </div>
      ))}
      {clips.length < MAX_CLIPS && (
        <label className="h-11 rounded-full bg-[#7C3AED] text-white text-[13px] font-bold flex items-center justify-center gap-2">
          <Plus size={16} />Add clip
          <input type="file" accept="video/*" className="sr-only" onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) onAdd(f); }} />
        </label>
      )}
      <p className="text-[11px] text-[#64748B]">Clips play after your main video. You will see them joined after publishing.</p>
    </div>
  );
}

export function AdjustPanel({ value, onChange, fade, onFade }) {
  return (
    <div className="px-5 flex flex-col gap-2">
      {Object.keys(NO_ADJUST).map((k) => (
        <label key={k} className="flex items-center gap-3 text-[13px] font-bold capitalize text-[#111827]">
          <span className="w-20">{k}</span>
          <input type="range" min="-50" max="50" step="5" value={value[k]} onChange={(e) => onChange({ ...value, [k]: Number(e.target.value) })} className="flex-1 accent-[#7C3AED]" />
        </label>
      ))}
      <label className="flex items-center gap-2 text-[13px] font-bold text-[#111827]"><input type="checkbox" checked={fade} onChange={(e) => onFade(e.target.checked)} />Fade in and out</label>
    </div>
  );
}
