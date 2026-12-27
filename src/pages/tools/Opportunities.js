// Jobs, internships, scholarships and gigs. Posts are reviewed before others see them.
// Needs public.opportunities (see docs/DATABASE_HANDOFF.txt). RLS enforces who may do what.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import { safeUrl, dayKey } from '../../lib/tools';
import ToolShell, { Note, card, input, button } from './ToolShell';

const CATEGORIES = ['job', 'internship', 'scholarship', 'gig', 'event'];
const EMPTY = { title: '', organisation: '', category: 'internship', location: '', apply_url: '', deadline: '', description: '' };

export default function Opportunities() {
  const { user, profile } = useAuth();
  const moderator = ['blink', 'admin', 'moderator'].includes(profile?.role);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState(null);
  const [form, setForm] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setRows(null);
    let q = supabase.from('opportunities').select('*').order('created_at', { ascending: false }).limit(100);
    if (tab === 'mine') q = q.eq('user_id', user.id);
    else if (tab === 'review') q = q.eq('status', 'pending');
    else {
      q = q.eq('status', 'approved').or(`deadline.is.null,deadline.gte.${dayKey()}`);
      if (tab !== 'all') q = q.eq('category', tab);
    }
    const { data, error } = await q;
    if (error) setMsg('Opportunities are not available yet. Please try again later.');
    setRows(data || []);
  }, [tab, user.id]);
  useEffect(() => { load(); }, [load]);

  const submit = async (e) => {
    e.preventDefault();
    const url = safeUrl(form.apply_url);
    if (!url) { setMsg('Enter a full https:// application link.'); return; }
    setBusy(true);
    const { error } = await supabase.from('opportunities').insert({ ...form, apply_url: url, deadline: form.deadline || null, user_id: user.id });
    setBusy(false);
    if (error) { setMsg('Could not submit. Check the fields and try again.'); return; }
    setForm(null); setMsg('Submitted for review.'); setTab('mine'); if (tab === 'mine') load();
  };

  const change = async (row, status) => {
    const q = status ? supabase.from('opportunities').update({ status }) : supabase.from('opportunities').delete();
    const { data, error } = await q.eq('id', row.id).select('id');
    if (error || !data?.length) setMsg('That action was not allowed.'); else load();
  };

  const field = (key, label, props = {}) => (
    <input className={input} aria-label={label} placeholder={label} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />
  );
  const tabs = ['all', ...CATEGORIES, 'mine', ...(moderator ? ['review'] : [])];
  const shown = (rows || []).filter((r) => `${r.title} ${r.organisation} ${r.location}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <ToolShell title="Opportunities">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => { setMsg(''); setTab(t); }}
            className={`capitalize whitespace-nowrap rounded-full px-4 min-h-[36px] text-[13px] font-bold ${tab === t ? 'bg-[#7C3AED] text-white' : 'bg-white text-[#475569]'}`}>{t}</button>
        ))}
      </div>
      <input className={input} value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search title, organisation or place" aria-label="Search opportunities" />
      <button className={`${button} w-full`} onClick={() => setForm(form ? null : EMPTY)}>{form ? 'Cancel' : 'Post an opportunity'}</button>
      {form && (
        <form onSubmit={submit} className={`${card} space-y-2`}>
          {field('title', 'Title', { required: true, minLength: 5, maxLength: 120 })}
          {field('organisation', 'Organisation', { required: true, minLength: 2, maxLength: 120 })}
          <select className={`${input} capitalize`} aria-label="Category" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          {field('location', 'Location or Remote', { maxLength: 80 })}
          {field('apply_url', 'Application link (https://)', { required: true, type: 'url', maxLength: 500 })}
          {field('deadline', 'Deadline', { type: 'date', min: dayKey() })}
          <textarea className={`${input} py-2`} rows={4} required minLength={20} maxLength={2000} aria-label="Description" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <button className={`${button} w-full`} disabled={busy}>{busy ? 'Submitting…' : 'Submit for review'}</button>
        </form>
      )}
      {msg && <p role="status" className="text-[13px] font-semibold text-[#6D28D9] text-center">{msg}</p>}
      <p className="text-[12px] text-amber-700 text-center">Never pay to apply. Check the organisation before sending personal details.</p>
      {!rows ? <Note>Loading…</Note> : !shown.length ? <Note>Nothing here yet.</Note> : shown.map((r) => {
        const url = safeUrl(r.apply_url);
        return (
          <article key={r.id} className={card}>
            <p className="text-[11px] font-bold uppercase text-[#6D28D9]">{r.category}{tab === 'mine' ? ` · ${r.status}` : ''}</p>
            <h2 className="font-bold text-[#111827] text-[15px] break-words">{r.title}</h2>
            <p className="text-[12px] text-[#64748B]">{[r.organisation, r.location, r.deadline && `Apply by ${r.deadline}`].filter(Boolean).join(' · ')}</p>
            <p className="text-[13px] text-[#475569] mt-2 whitespace-pre-wrap break-words">{r.description}</p>
            <div className="flex flex-wrap gap-2 mt-3">
              {url && <a className={`${button} inline-flex items-center`} href={url} target="_blank" rel="noopener noreferrer">Apply</a>}
              {tab === 'review' && <>
                <button className="rounded-xl px-4 min-h-[44px] bg-emerald-600 text-white font-bold text-[13px]" onClick={() => change(r, 'approved')}>Approve</button>
                <button className="rounded-xl px-4 min-h-[44px] bg-[#F1F5F9] font-bold text-[13px]" onClick={() => change(r, 'rejected')}>Reject</button>
              </>}
              {(r.user_id === user.id || moderator) && <button className="text-red-600 font-bold text-[13px] px-3 min-h-[44px]" onClick={() => { if (window.confirm('Delete this opportunity?')) change(r); }}>Delete</button>}
            </div>
          </article>
        );
      })}
    </ToolShell>
  );
}
