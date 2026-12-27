// My QR code, Muted words and Screen time.
import { useState } from 'react';
import QrImage from '../../components/commerce/QrImage';
import { useAuth } from '../../context/AuthContext';
import { APP_LINK_HOST, getMutedWords, addMutedWord, removeMutedWord, getUsage, getDailyLimit, setDailyLimit, dayKey } from '../../lib/tools';
import ToolShell, { Note, card, input, button } from './ToolShell';

export function MyQr() {
  const { profile } = useAuth();
  const [msg, setMsg] = useState('');
  if (!profile?.username) return <ToolShell title="My QR code"><Note>Finish your profile first.</Note></ToolShell>;
  const url = `https://${APP_LINK_HOST}/profile/${encodeURIComponent(profile.username)}`;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'My B-Link profile', url });
      else { await navigator.clipboard.writeText(url); setMsg('Link copied'); }
    } catch { /* cancelled */ }
  };
  return (
    <ToolShell title="My QR code">
      <div className={`${card} flex flex-col items-center gap-3`}>
        <QrImage text={url} size={220} label="QR code for my profile" />
        <p className="font-bold text-[#111827]">@{profile.username}</p>
        <p className="text-[12px] text-[#64748B] text-center">Friends scan this with their phone camera to open your profile.</p>
        <button className={`${button} w-full`} onClick={share}>Share profile</button>
        <p aria-live="polite" className="text-[12px] text-emerald-700">{msg}</p>
      </div>
    </ToolShell>
  );
}

export function MutedWords() {
  const [words, setWords] = useState(getMutedWords());
  const [value, setValue] = useState('');
  const add = (e) => { e.preventDefault(); setWords(addMutedWord(value)); setValue(''); };
  return (
    <ToolShell title="Muted words">
      <form onSubmit={add} className={`${card} flex gap-2`}>
        <input className={input} value={value} onChange={(e) => setValue(e.target.value)} placeholder="Word or phrase" aria-label="Word or phrase to mute" maxLength={40} />
        <button className={button} disabled={value.trim().length < 2}>Mute</button>
      </form>
      <Note>Posts containing these are hidden on this phone. Your own posts are never hidden.</Note>
      {words.map((w) => (
        <div key={w} className={`${card} flex items-center justify-between`}>
          <span className="text-[14px] text-[#111827] break-all">{w}</span>
          <button className="text-[#6D28D9] font-bold text-[13px] min-h-[36px]" onClick={() => setWords(removeMutedWord(w))}>Unmute</button>
        </div>
      ))}
    </ToolShell>
  );
}

export function ScreenTime() {
  const usage = getUsage();
  const [limit, setLimit] = useState(getDailyLimit());
  const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (6 - i)); return d; });
  const mins = days.map((d) => Math.round((usage[dayKey(d)] || 0) / 60));
  const max = Math.max(...mins, 1);
  return (
    <ToolShell title="Screen time">
      <div className={card}>
        <p className="text-[#64748B] text-[12px]">Today on this phone</p>
        <p className="text-3xl font-black text-[#111827]">{mins[6]} min</p>
        <div className="flex items-end gap-2 h-28 mt-4">
          {days.map((d, i) => (
            <div key={dayKey(d)} className="flex-1 h-full flex flex-col justify-end items-center gap-1">
              <div title={`${mins[i]} minutes`} className="w-full rounded-t-md bg-[#7C3AED]" style={{ height: `${(mins[i] / max) * 80}%` }} />
              <span className="text-[10px] text-[#64748B]">{d.toLocaleDateString('en-KE', { weekday: 'narrow' })}</span>
            </div>
          ))}
        </div>
      </div>
      <label className={`${card} block text-[14px] font-semibold text-[#111827]`}>
        Daily break reminder
        <select className={`${input} mt-2`} value={limit} onChange={(e) => { const v = Number(e.target.value); setLimit(v); setDailyLimit(v); }}>
          <option value={0}>Off</option>
          {[30, 60, 90, 120, 180].map((m) => <option key={m} value={m}>{m} minutes</option>)}
        </select>
      </label>
    </ToolShell>
  );
}
