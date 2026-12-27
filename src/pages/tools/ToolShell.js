import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { goBack } from '../../lib/nav';

export const card = 'bg-white border border-[#E2E8F0] rounded-2xl p-4';
export const input = 'w-full min-h-[44px] rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-[14px] text-[#111827] outline-none focus:border-[#7C3AED]';
export const button = 'min-h-[44px] rounded-xl bg-[#7C3AED] text-white font-bold text-[14px] px-4 disabled:opacity-60';

export default function ToolShell({ title, children }) {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-[#E6E9F6] pb-24">
      <div className="sticky top-0 z-20 bg-[#11152E] px-4 py-3 flex items-center gap-3">
        <button onClick={() => goBack(navigate, '/')} aria-label="Back" className="text-[#CBD5E1]"><ArrowLeft size={22} /></button>
        <h1 className="text-white font-bold text-[16px]">{title}</h1>
      </div>
      <div className="max-w-[640px] mx-auto p-3 space-y-3">{children}</div>
    </div>
  );
}

export const Note = ({ children }) => <p className={`${card} text-center text-[13px] text-[#64748B]`}>{children}</p>;
