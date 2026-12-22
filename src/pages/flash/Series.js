import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, ArrowUp, ArrowDown, CheckCircle2, Play, Pencil, GraduationCap } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { uploadImage } from '../../lib/imageUtils';

const BLANK = { title: '', description: '', category: '', language: 'English', visibility: 'public', status: 'draft', cover_url: null };
const field = 'w-full rounded-xl border border-[#E2E8F0] bg-white px-3 py-2.5 text-[14px] text-[#111827]';
const btn = 'rounded-full px-4 py-2.5 text-[13px] font-bold bg-[#7C3AED] text-white disabled:opacity-50';
const icon = 'w-10 h-10 shrink-0 flex items-center justify-center disabled:opacity-30';
const pkey = (uid, id) => 'blink_series_done:' + uid + ':' + id;
const readDone = (k) => { try { return JSON.parse(localStorage.getItem(k)) || []; } catch { return []; } };

export default function Series() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [list, setList] = useState(null);
  const [open, setOpen] = useState(null);
  const [form, setForm] = useState(null);
  const [eps, setEps] = useState([]);
  const [mine, setMine] = useState(null);
  const [now, setNow] = useState(null);
  const [done, setDone] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const owner = open && open.creator_id === user.id;

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('flash_series').select('*').order('updated_at', { ascending: false }).limit(100);
    if (error) setErr('Could not load series.');
    setList(data || []);
  }, []);
  useEffect(() => { load(); }, [load]);

  const loadEps = async (id) => {
    const { data, error } = await supabase.from('flash_series_items')
      .select('id, position, post_id, post:posts(id, caption, video_url, video_thumbnail, status, is_draft)')
      .eq('series_id', id).order('position');
    if (error) setErr('Could not load episodes.');
    setEps((data || []).filter((e) => e.post?.video_url && !e.post.is_draft && !['deleted', 'hidden'].includes(e.post.status)));
  };
  const show = (s) => { setOpen(s); setEps([]); setNow(null); setMine(null); setErr(''); setDone(readDone(pkey(user.id, s.id))); loadEps(s.id); };

  const run = async (query, after) => {
    setBusy(true); setErr('');
    const res = await query;
    setBusy(false);
    if (res.error) { setErr(res.error.message); return null; }
    if (after) await after(res.data);
    return res;
  };

  const submit = () => {
    if (form.title.trim().length < 3) { setErr('The title needs at least 3 characters.'); return; }
    const row = Object.fromEntries(Object.keys(BLANK).map((k) => [k, form[k]]));
    row.title = row.title.trim();
    row.updated_at = new Date().toISOString();
    const t = supabase.from('flash_series');
    const q = form.id ? t.update(row).eq('id', form.id) : t.insert({ ...row, creator_id: user.id });
    run(q.select().single(), (saved) => { setForm(null); show(saved); load(); });
  };

  const cover = async (file) => {
    if (!file) return;
    setBusy(true); setErr('');
    try {
      const r = await uploadImage(file, 'series');
      const url = typeof r === 'string' ? r : r?.url || r?.secure_url;
      setForm((f) => ({ ...f, cover_url: url }));
    } catch (e) { setErr(e.message || 'Cover upload failed.'); }
    setBusy(false);
  };

  const pickVideos = () => run(supabase.from('posts').select('id, caption').eq('user_id', user.id).eq('post_type', 'video')
    .not('video_url', 'is', null).eq('is_draft', false).neq('status', 'deleted').order('created_at', { ascending: false }).limit(100), setMine);

  const add = async (postId) => {
    const last = await supabase.from('flash_series_items').select('position').eq('series_id', open.id).order('position', { ascending: false }).limit(1);
    run(supabase.from('flash_series_items').insert({ series_id: open.id, post_id: postId, position: last.data?.length ? last.data[0].position + 1 : 0 }), () => loadEps(open.id));
  };

  // positions are unique per series, so swap through a spare slot
  const move = async (i, d) => {
    const a = eps[i], b = eps[i + d];
    const set = (id, position) => supabase.from('flash_series_items').update({ position }).eq('id', id);
    setBusy(true); setErr('');
    for (const [id, pos] of [[a.id, 1000000], [b.id, a.position], [a.id, b.position]]) {
      const { error } = await set(id, pos);
      if (error) { setErr('Could not reorder. Try again.'); break; }
    }
    await loadEps(open.id);
    setBusy(false);
  };

  const finish = (id) => {
    const next = [...new Set([...done, id])];
    setDone(next);
    try { localStorage.setItem(pkey(user.id, open.id), JSON.stringify(next)); } catch { /* storage blocked */ }
  };

  const back = () => { if (form) setForm(null); else if (open) { setOpen(null); load(); } else navigate('/flash'); };
  const select = (k, options) => (
    <select aria-label={k} className={field} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })}>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] pb-24">
      <header className="sticky top-0 z-20 bg-[#11152E] text-white flex items-center gap-2 px-2 py-2">
        <button onClick={back} aria-label="Back" className={icon}><ArrowLeft size={22} /></button>
        <h1 className="flex-1 font-extrabold text-[20px] truncate">{form ? 'Series details' : open ? open.title : 'Learning Trails'}</h1>
        {!open && !form && <button onClick={() => { setErr(''); setForm(BLANK); }} className={btn + ' flex items-center gap-1'}><Plus size={16} />New</button>}
        {owner && !form && <button onClick={() => setForm(open)} aria-label="Edit series" className={icon}><Pencil size={18} /></button>}
      </header>
      <main className="max-w-xl mx-auto p-3 flex flex-col gap-3">
        {err && <p role="alert" className="text-[#B91C1C] text-[13px] font-semibold">{err}</p>}

        {form ? (
          <>
            <input aria-label="Title" placeholder="Title" maxLength={100} className={field} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <textarea aria-label="Description" placeholder="What will people learn?" maxLength={1000} rows={3} className={field} value={form.description || ''} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            <input aria-label="Category" placeholder="Category" className={field} value={form.category || ''} onChange={(e) => setForm({ ...form, category: e.target.value })} />
            <input aria-label="Language" placeholder="Language" className={field} value={form.language || ''} onChange={(e) => setForm({ ...form, language: e.target.value })} />
            {select('visibility', ['public', 'followers', 'private'])}
            {select('status', ['draft', 'published', 'archived'])}
            <label className="text-[13px] font-bold text-[#64748B]">Cover image<input type="file" accept="image/*" className={field} onChange={(e) => cover(e.target.files[0])} /></label>
            {form.cover_url && <img src={form.cover_url} alt="Cover" className="w-full aspect-video object-cover rounded-2xl" />}
            <button onClick={submit} disabled={busy} className={btn}>{busy ? 'Please wait...' : 'Save series'}</button>
          </>
        ) : open ? (
          <>
            {now !== null && eps[now] && (
              <div>
                <video key={eps[now].id} src={eps[now].post.video_url} poster={eps[now].post.video_thumbnail || undefined} controls autoPlay playsInline
                  onEnded={() => finish(eps[now].post_id)} className="w-full max-h-[65vh] bg-black rounded-2xl" />
                <div className="flex justify-between mt-2">
                  <button className={btn} disabled={now === 0} onClick={() => setNow(now - 1)}>Previous</button>
                  <button className={btn} disabled={now === eps.length - 1} onClick={() => setNow(now + 1)}>Next</button>
                </div>
              </div>
            )}
            {open.description && <p className="text-[14px] text-[#334155]">{open.description}</p>}
            <p className="text-[12px] text-[#64748B]">{[open.category, open.language, owner && open.status, owner && open.visibility].filter(Boolean).join(' · ')} · {eps.filter((e) => done.includes(e.post_id)).length}/{eps.length} watched</p>
            {eps.map((e, i) => (
              <div key={e.id} className={'flex items-center bg-white rounded-2xl border ' + (now === i ? 'border-[#7C3AED]' : 'border-[#E2E8F0]')}>
                <button onClick={() => setNow(i)} className="flex-1 min-w-0 flex items-center gap-3 p-3 text-left">
                  {done.includes(e.post_id) ? <CheckCircle2 size={18} className="text-[#16A34A] shrink-0" /> : <Play size={18} className="text-[#7C3AED] shrink-0" />}
                  <span className="text-[14px] font-semibold text-[#111827] truncate">{i + 1}. {e.post.caption || 'Untitled video'}</span>
                </button>
                {owner && <>
                  <button aria-label="Move up" className={icon} disabled={busy || i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
                  <button aria-label="Move down" className={icon} disabled={busy || i === eps.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
                  <button aria-label="Remove from series" className={icon} disabled={busy} onClick={() => { setNow(null); run(supabase.from('flash_series_items').delete().eq('id', e.id), () => loadEps(open.id)); }}><Trash2 size={16} /></button>
                </>}
              </div>
            ))}
            {!eps.length && <p className="text-center text-[#64748B] py-6 text-[14px]">No episodes yet.</p>}
            {owner && !mine && <button onClick={pickVideos} disabled={busy} className={btn}>Add videos</button>}
            {owner && mine && mine.filter((p) => !eps.some((e) => e.post_id === p.id)).map((p) => (
              <button key={p.id} onClick={() => add(p.id)} disabled={busy} className={field + ' flex items-center gap-2 text-left'}><Plus size={16} /><span className="truncate">{p.caption || 'Untitled video'}</span></button>
            ))}
            {owner && mine && !mine.length && <p className="text-[13px] text-[#64748B]">Upload a video in B-Flash first.</p>}
          </>
        ) : !list ? <p className="text-center text-[#64748B] py-8">Loading...</p>
          : !list.length ? <p className="text-center text-[#64748B] py-8">No series yet. Create the first one.</p>
          : list.map((s) => (
            <button key={s.id} onClick={() => show(s)} className="bg-white border border-[#E2E8F0] rounded-2xl overflow-hidden text-left">
              {s.cover_url ? <img src={s.cover_url} alt="" loading="lazy" className="w-full aspect-video object-cover" />
                : <div className="w-full h-24 flex items-center justify-center bg-[#EDE9FE]"><GraduationCap size={32} className="text-[#7C3AED]" /></div>}
              <div className="p-3">
                <p className="font-bold text-[#111827]">{s.title}</p>
                <p className="text-[12px] text-[#64748B]">{[s.category, s.language, s.creator_id === user.id && s.status].filter(Boolean).join(' · ')}</p>
              </div>
            </button>
          ))}
      </main>
    </div>
  );
}
