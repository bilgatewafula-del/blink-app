// Settings > About B-Link > Android app updates.
import { useState } from 'react';
import { AlertTriangle, CheckCircle2, CloudOff, Download, Info, RefreshCw, ShieldAlert, Smartphone, Sparkles } from 'lucide-react';
import { useUpdate, checkForUpdate, openAppHub, snoozeUpdate } from '../lib/updateChecker';
import { ReleaseDetails } from './UpdateGate';

const TONES = {
  ok: 'bg-emerald-500/10 text-emerald-700',
  info: 'bg-[#7C3AED]/10 text-[#6D28D9]',
  warn: 'bg-amber-500/10 text-amber-700',
  bad: 'bg-red-500/10 text-red-700',
};

function describe(status, latest) {
  switch (status) {
    case 'up-to-date': return ['ok', CheckCircle2, 'You’re up to date'];
    case 'available': return ['info', Sparkles, `Version ${latest.version} is available`];
    case 'required': return ['bad', ShieldAlert, `Update to ${latest.version} is required`];
    case 'newer': return ['ok', Info, 'Your build is newer than the published one'];
    case 'none': return ['info', Info, 'No published update right now'];
    case 'offline': return ['warn', CloudOff, 'You’re offline. Connect and try again.'];
    case 'unverified': return ['warn', ShieldAlert, 'Can’t verify the required update yet. Retry when online.'];
    case 'error': return ['warn', AlertTriangle, 'Couldn’t check for updates. Try again.'];
    default: return null;
  }
}

export default function UpdateCard() {
  const { status, latest, installed, checking } = useUpdate();
  const [later, setLater] = useState(false);
  const view = describe(status, latest);
  const hasUpdate = status === 'available' || status === 'required';

  return (
    <section aria-labelledby="android-update-title">
      <p id="android-update-title" className="text-[#64748B] text-[11px] font-bold uppercase tracking-widest mb-2">Android app updates</p>
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-[#7C3AED]/10 flex items-center justify-center flex-shrink-0"><Smartphone size={18} className="text-[#6D28D9]" /></span>
          <div className="min-w-0">
            <p className="text-[#111827] font-bold text-[14px]">Installed version {installed?.version || '—'}</p>
            <p className="text-[#64748B] text-[12px]">Build {installed?.code ?? '—'}</p>
          </div>
        </div>

        <div aria-live="polite">
          {checking ? (
            <p className="mt-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold flex items-center gap-2 bg-[#F1F5F9] text-[#475569]"><RefreshCw size={15} className="animate-spin" /> Checking for updates…</p>
          ) : view && (() => {
            const [tone, Icon, label] = view;
            return <p className={`mt-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold flex items-center gap-2 ${TONES[tone]}`}><Icon size={15} className="flex-shrink-0" /> {label}</p>;
          })()}
        </div>

        {hasUpdate && <ReleaseDetails release={latest} />}

        <div className="mt-3 flex flex-col gap-2">
          {hasUpdate && (
            <button className="w-full min-h-[46px] rounded-xl bg-[#7C3AED] text-white font-bold text-[14px] flex items-center justify-center gap-2 active:opacity-90" onClick={openAppHub}>
              <Download size={16} /> Update now
            </button>
          )}
          {status === 'available' && !later && (
            <button className="w-full min-h-[40px] rounded-xl text-[#475569] font-semibold text-[13px] active:bg-[#F1F5F9]" onClick={() => { snoozeUpdate(); setLater(true); }}>Maybe later</button>
          )}
          {later && status === 'available' && <p className="text-[#64748B] text-[12px] text-center">We won’t prompt you again for 24 hours.</p>}
          <button
            className="w-full min-h-[44px] rounded-xl border border-[#E2E8F0] text-[#111827] font-semibold text-[14px] flex items-center justify-center gap-2 active:bg-[#F1F5F9] disabled:opacity-60"
            disabled={checking} onClick={() => { setLater(false); checkForUpdate({ manual: true }); }}
          >
            <RefreshCw size={15} /> Check for updates
          </button>
        </div>
      </div>
    </section>
  );
}
