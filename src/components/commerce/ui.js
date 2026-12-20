// src/components/commerce/ui.js
// Shared presentation primitives for the business and revenue screens.
// Uses the existing B-Link palette (page #E6E9F6, header #11152E, brand #7C3AED) and lucide line icons.
import { useEffect } from 'react';
import { ArrowLeft, X, Info, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { statusMeta } from '../../utils/commerceUtils';

const TONES = {
  green: 'bg-green-500/12 text-green-700 border-green-600/20',
  amber: 'bg-amber-500/12 text-amber-700 border-amber-600/25',
  red:   'bg-red-500/10 text-red-600 border-red-500/25',
  blue:  'bg-sky-500/10 text-sky-700 border-sky-600/20',
  slate: 'bg-slate-500/10 text-slate-600 border-slate-400/30',
};

export function Page({ children, narrow = true }) {
  return (
    <div className="min-h-screen bg-[#E6E9F6] pb-24" style={{ paddingBottom: 'max(96px, env(safe-area-inset-bottom))' }}>
      <div className={`${narrow ? 'max-w-[720px]' : 'max-w-[1100px]'} mx-auto`}>{children}</div>
    </div>
  );
}

export function PageHeader({ title, subtitle, onBack, action }) {
  return (
    <div className="sticky top-0 z-20 bg-[#11152E] px-4 py-3 flex items-center gap-3" style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}>
      {onBack && (
        <button onClick={onBack} aria-label="Back" className="text-[#CBD5E1] hover:text-white p-1 -ml-1 active:scale-95"><ArrowLeft size={22} strokeWidth={1.75} /></button>
      )}
      <div className="flex-1 min-w-0">
        <h1 className="text-white font-bold text-[15px] leading-tight truncate">{title}</h1>
        {subtitle && <p className="text-[#CBD5E1] text-xs mt-0.5 truncate">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Card({ children, className = '', onClick, as: Tag = 'div' }) {
  const interactive = !!onClick;
  return (
    <Tag
      onClick={onClick}
      className={`bg-white border border-[#E2E8F0] rounded-2xl ${interactive ? 'text-left w-full active:scale-[0.99] hover:border-[#C4B5FD] transition-all cursor-pointer' : ''} ${className}`}
    >{children}</Tag>
  );
}

export function SectionTitle({ children, action }) {
  return (
    <div className="flex items-center justify-between px-1 mb-2 mt-5">
      <h2 className="text-[#64748B] text-[11px] font-bold uppercase tracking-wider">{children}</h2>
      {action}
    </div>
  );
}

export function StatusBadge({ status, label }) {
  const m = statusMeta(status);
  return (
    <span className={`inline-flex items-center text-[10.5px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap ${TONES[m.tone]}`}>
      {label || m.label}
    </span>
  );
}

export function Pill({ tone = 'slate', children }) {
  return <span className={`inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-0.5 rounded-full border ${TONES[tone]}`}>{children}</span>;
}

export function StatCard({ label, value, hint, Icon }) {
  return (
    <Card className="p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-[#64748B] text-[11px] font-semibold uppercase tracking-wide">{label}</p>
        {Icon && <Icon size={16} strokeWidth={1.75} className="text-[#7C3AED] flex-shrink-0" />}
      </div>
      <p className="text-[#111827] font-black text-[22px] leading-none mt-2 tabular-nums">{value}</p>
      {hint && <p className="text-[#94A3B8] text-[11px] mt-1.5">{hint}</p>}
    </Card>
  );
}

export function EmptyState({ Icon, title, text, action }) {
  return (
    <Card className="p-8 text-center">
      {Icon && (
        <div className="w-12 h-12 rounded-xl bg-[#7C3AED]/10 flex items-center justify-center mx-auto mb-3">
          <Icon size={22} strokeWidth={1.75} className="text-[#6D28D9]" />
        </div>
      )}
      <p className="text-[#111827] font-bold text-[15px]">{title}</p>
      {text && <p className="text-[#64748B] text-[13px] mt-1 max-w-[320px] mx-auto leading-snug">{text}</p>}
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </Card>
  );
}

export function Notice({ tone = 'blue', children, className = '' }) {
  const Icon = tone === 'red' ? AlertTriangle : tone === 'green' ? CheckCircle2 : Info;
  return (
    <div role={tone === 'red' ? 'alert' : 'status'} className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-[12.5px] leading-snug ${TONES[tone]} ${className}`}>
      <Icon size={16} strokeWidth={1.75} className="flex-shrink-0 mt-0.5" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

const BTN = {
  primary:   'bg-[#7C3AED] text-white shadow-[0_6px_18px_rgba(124,58,237,0.28)] hover:bg-[#6D28D9]',
  secondary: 'bg-[#7C3AED]/10 text-[#6D28D9] hover:bg-[#7C3AED]/15',
  outline:   'bg-white text-[#111827] border border-[#E2E8F0] hover:border-[#C4B5FD]',
  danger:    'bg-red-600 text-white hover:bg-red-700',
  ghost:     'text-[#64748B] hover:bg-black/5',
};
export function Button({ variant = 'primary', loading, disabled, full, size = 'md', children, className = '', Icon, ...rest }) {
  const pad = size === 'sm' ? 'px-3 py-2 text-[12.5px] rounded-lg' : 'px-4 py-3 text-[14px] rounded-xl';
  return (
    <button
      disabled={disabled || loading}
      className={`${pad} ${BTN[variant]} ${full ? 'w-full' : ''} font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-55 disabled:cursor-not-allowed ${className}`}
      {...rest}
    >
      {loading ? <span className="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin" /> : Icon ? <Icon size={16} strokeWidth={1.75} /> : null}
      {children}
    </button>
  );
}

export function Field({ label, error, hint, required, children, htmlFor }) {
  return (
    <div className="mb-4">
      <label htmlFor={htmlFor} className="block text-[#64748B] text-[11px] font-bold uppercase tracking-wider mb-1.5">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
      {error ? <p className="text-red-600 text-[11.5px] mt-1.5" role="alert">{error}</p>
        : hint ? <p className="text-[#94A3B8] text-[11.5px] mt-1.5">{hint}</p> : null}
    </div>
  );
}

const INPUT = 'w-full bg-[#F1F5F9] border border-[#E2E8F0] rounded-xl px-3.5 py-3 text-[15px] text-[#111827] placeholder-[#94A3B8] focus:outline-none focus:border-[#7C3AED]/60 focus:bg-white disabled:opacity-60';
export const TextInput = ({ invalid, className = '', ...p }) => <input className={`${INPUT} ${invalid ? '!border-red-400' : ''} ${className}`} {...p} />;
export const TextArea = ({ invalid, className = '', ...p }) => <textarea rows={4} className={`${INPUT} resize-none ${invalid ? '!border-red-400' : ''} ${className}`} {...p} />;
export const SelectInput = ({ invalid, className = '', children, ...p }) => (
  <select className={`${INPUT} appearance-none ${invalid ? '!border-red-400' : ''} ${className}`} {...p}>{children}</select>
);

export function Tabs({ tabs, value, onChange, badge = {} }) {
  return (
    <div className="flex gap-1 overflow-x-auto scrollbar-none bg-white border border-[#E2E8F0] rounded-xl p-1" role="tablist">
      {tabs.map(([key, label]) => (
        <button
          key={key} role="tab" aria-selected={value === key} onClick={() => onChange(key)}
          className={`flex-shrink-0 px-3.5 py-2 rounded-lg text-[12.5px] font-bold transition-all flex items-center gap-1.5 ${value === key ? 'bg-[#7C3AED] text-white' : 'text-[#64748B] hover:bg-black/5'}`}
        >
          {label}
          {badge[key] > 0 && <span className={`text-[10px] px-1.5 rounded-full ${value === key ? 'bg-white/25' : 'bg-[#7C3AED]/12 text-[#6D28D9]'}`}>{badge[key]}</span>}
        </button>
      ))}
    </div>
  );
}

export function SkeletonRows({ n = 3, h = 'h-24' }) {
  return <div className="space-y-3">{Array.from({ length: n }).map((_, i) => <div key={i} className={`${h} rounded-2xl bg-white/70 animate-pulse`} />)}</div>;
}

export function Sheet({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey); };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/55" onClick={onClose} />
      <div className="relative bg-white w-full sm:max-w-[480px] max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-2xl" style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}>
        <div className="sticky top-0 bg-white px-5 pt-4 pb-3 flex items-center justify-between border-b border-[#E2E8F0] z-10">
          <h3 className="text-[#111827] font-bold text-[16px]">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="text-[#64748B] p-1 active:scale-95"><X size={20} strokeWidth={1.75} /></button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="px-5 pb-5">{footer}</div>}
      </div>
    </div>
  );
}

export function BusinessAvatar({ business, size = 44 }) {
  const initials = (business?.business_name || '?').split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  return business?.logo_url
    ? <img src={business.logo_url} alt="" width={size} height={size} loading="lazy" className="rounded-xl object-cover bg-[#F1F5F9] flex-shrink-0" style={{ width: size, height: size }} />
    : <div className="rounded-xl bg-[#7C3AED]/10 text-[#6D28D9] font-black flex items-center justify-center flex-shrink-0" style={{ width: size, height: size, fontSize: size * 0.34 }}>{initials}</div>;
}
