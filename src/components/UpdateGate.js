// App-wide update UI: optional prompt, required-update screen, "cannot verify" notice.
// Also owns app launch/resume checks and the Android hardware Back button.
import { useEffect, useRef } from 'react';
import { App as NativeApp } from '@capacitor/app';
import { Download, RefreshCw, ShieldAlert, Sparkles, X } from 'lucide-react';
import {
  useUpdate, checkForUpdate, snoozeUpdate, dismissNotice, openAppHub, getUpdateState, isAndroidApp,
} from '../lib/updateChecker';

export function ReleaseDetails({ release }) {
  if (!release.update_message && !release.release_notes) return null;
  return (
    <div className="mt-3 text-left">
      {release.update_message && <p className="text-[#111827] text-[14px] font-semibold leading-snug">{release.update_message}</p>}
      {release.release_notes && (
        <div className="mt-2 rounded-2xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 max-h-40 overflow-y-auto">
          <p className="text-[#64748B] text-[11px] font-bold uppercase tracking-widest mb-1">What’s new</p>
          <p className="text-[#475569] text-[13px] leading-relaxed whitespace-pre-wrap break-words">{release.release_notes}</p>
        </div>
      )}
    </div>
  );
}

const primary = 'w-full min-h-[48px] rounded-2xl bg-[#7C3AED] text-white font-bold text-[15px] flex items-center justify-center gap-2 active:opacity-90 disabled:opacity-60';
const secondary = 'w-full min-h-[44px] rounded-2xl text-[#475569] font-semibold text-[14px] active:bg-[#F1F5F9] disabled:opacity-60';

function Dialog({ titleId, children, onEscape, center, z }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.querySelector('[data-autofocus]')?.focus(); }, []);
  const onKeyDown = (e) => {
    if (e.key === 'Escape' && onEscape) { onEscape(); return; }
    if (e.key !== 'Tab') return;
    const items = ref.current.querySelectorAll('button:not([disabled])');
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  return (
    <div className={`fixed inset-0 flex justify-center ${center ? 'items-center px-5 bg-[#11152E]' : 'items-end bg-black/60'}`} style={{ zIndex: z }}>
      <div
        ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKeyDown}
        className={`w-full bg-white max-h-[92vh] overflow-y-auto p-5 ${center ? 'max-w-[420px] rounded-3xl' : 'max-w-[540px] rounded-t-3xl'}`}
        style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }}
      >
        {children}
      </div>
    </div>
  );
}

function Heading({ icon: Icon, id, title, sub }) {
  return (
    <div className="flex flex-col items-center text-center">
      <span className="w-14 h-14 rounded-2xl bg-[#7C3AED]/10 flex items-center justify-center mb-3"><Icon size={26} className="text-[#6D28D9]" /></span>
      <h2 id={id} className="text-[#111827] font-black text-xl">{title}</h2>
      {sub && <p className="text-[#64748B] text-[13px] mt-1">{sub}</p>}
    </div>
  );
}

export default function UpdateGate() {
  const { status, latest, installed, promptOpen, noticeOpen, checking } = useUpdate();

  useEffect(() => {
    if (!isAndroidApp()) return undefined;
    checkForUpdate();
    const handles = [
      NativeApp.addListener('appStateChange', ({ isActive }) => { if (isActive) checkForUpdate(); }),
      NativeApp.addListener('backButton', ({ canGoBack }) => {
        const s = getUpdateState();
        if (s.status === 'required') NativeApp.minimizeApp();
        else if (s.promptOpen) snoozeUpdate();
        else if (s.noticeOpen) dismissNotice();
        else if (canGoBack) window.history.back();
        else NativeApp.minimizeApp();
      }),
    ];
    const online = () => checkForUpdate();
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('online', online);
      handles.forEach((h) => Promise.resolve(h).then((x) => x?.remove()));
    };
  }, []);

  if (status === 'required' && latest) {
    return (
      <Dialog titleId="update-required-title" center z={300}>
        <Heading icon={ShieldAlert} id="update-required-title" title="Update required"
          sub={`Version ${installed?.version} is no longer supported. Install version ${latest.version} to continue.`} />
        <ReleaseDetails release={latest} />
        <div className="mt-5 space-y-1">
          <button data-autofocus className={primary} onClick={openAppHub}><Download size={18} /> Update now</button>
          <button className={secondary} disabled={checking} onClick={() => checkForUpdate({ manual: true })}>{checking ? 'Checking…' : 'Check again'}</button>
        </div>
        <p className="text-[#94A3B8] text-[11px] text-center mt-3">Android will ask you to approve the installation. Your account stays on this phone when you install over the current app.</p>
      </Dialog>
    );
  }

  if (promptOpen && status === 'available' && latest) {
    return (
      <Dialog titleId="update-available-title" onEscape={snoozeUpdate} z={210}>
        <Heading icon={Sparkles} id="update-available-title" title="Update available" sub={`B-Link ${latest.version} is ready to download.`} />
        <ReleaseDetails release={latest} />
        <div className="mt-5 space-y-1">
          <button data-autofocus className={primary} onClick={() => { snoozeUpdate(); openAppHub(); }}><Download size={18} /> Update now</button>
          <button className={secondary} onClick={snoozeUpdate}>Maybe later</button>
        </div>
      </Dialog>
    );
  }

  if (noticeOpen) {
    return (
      <div role="alert" className="fixed left-3 right-3 bottom-24 mx-auto max-w-[520px] bg-white border border-amber-500/40 rounded-2xl shadow-xl p-4" style={{ zIndex: 210 }}>
        <div className="flex gap-3">
          <ShieldAlert size={20} className="text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-[#111827] font-bold text-[14px]">Can’t verify the required update</p>
            <p className="text-[#64748B] text-[12px] mt-0.5">Reconnect and retry. You can keep using B-Link for now.</p>
            <button className="mt-2 text-[#6D28D9] font-bold text-[13px] flex items-center gap-1.5 min-h-[36px]" disabled={checking} onClick={() => checkForUpdate({ manual: true })}>
              <RefreshCw size={14} className={checking ? 'animate-spin' : ''} /> Retry
            </button>
          </div>
          <button aria-label="Dismiss" className="text-[#64748B] p-1 self-start" onClick={dismissNotice}><X size={18} /></button>
        </div>
      </div>
    );
  }

  return null;
}
