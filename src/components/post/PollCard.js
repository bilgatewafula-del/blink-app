import { useState, useEffect } from 'react';
import { Check, BarChart3, Loader2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';

// Accepts both response shapes: total_votes/my_vote/results and total/mine/counts.
const read = (d, n) => {
  const raw = d.results ?? d.counts;
  let counts = null;
  if (raw) {
    counts = Array(n).fill(0);
    Object.entries(raw).forEach(([k, v]) => {
      const obj = v && typeof v === 'object';
      const i = Number(obj ? v.option_index ?? v.option ?? k : k);
      if (i >= 0 && i < n) counts[i] = Number(obj ? v.votes ?? v.count ?? v.total ?? 0 : v) || 0;
    });
  }
  const mine = d.my_vote ?? d.mine ?? null;
  return { counts, mine, total: Number(d.total_votes ?? d.total ?? 0) };
};

export default function PollCard({ postId, poll }) {
  const [res, setRes] = useState(null);
  const [pick, setPick] = useState(null);
  const [err, setErr] = useState('');
  const [tick, setTick] = useState(0);
  const n = poll.options.length;

  useEffect(() => {
    let live = true;
    setRes(null); setPick(null); setErr('');
    supabase.rpc('poll_results', { p_post_id: postId }).then(({ data, error }) => {
      if (!live) return;
      if (error) setErr('Could not load this poll.');
      else if (!data) setErr('This poll is not available.');
      else setRes(read(data, n));
    });
    return () => { live = false; };
  }, [postId, n, tick]);

  const vote = async (i) => {
    setPick(i); setErr('');
    const { data, error } = await supabase.rpc('vote_post_poll', { p_post_id: postId, p_option: i });
    setPick(null);
    if (error || !data) setErr(error?.message || 'Your vote was not saved. Try again.');
    else setRes(read(data, n));
  };

  const voted = res?.mine != null;
  return (
    <div className="mx-3 my-3 p-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC]">
      <p className="flex items-start gap-2 text-[15px] font-bold text-[#111827] mb-2"><BarChart3 size={18} className="text-[#7C3AED] shrink-0 mt-0.5" />{poll.question}</p>
      {poll.options.map((o, i) => {
        const pct = res?.counts && res.total ? Math.round((res.counts[i] / res.total) * 100) : 0;
        const on = res?.mine === i || pick === i;
        return (
          <button key={i} type="button" onClick={() => vote(i)} disabled={!res || voted || pick !== null} aria-pressed={on}
            className={'relative w-full min-h-[44px] mb-2 overflow-hidden rounded-xl border text-left bg-white ' + (on ? 'border-[#7C3AED]' : 'border-[#E2E8F0]')}>
            {res?.counts && <span className="absolute inset-y-0 left-0 bg-[#7C3AED]/15" style={{ width: pct + '%' }} />}
            <span className="relative flex items-center gap-2 px-3 py-2 text-[14px] font-semibold text-[#111827]">
              {pick === i ? <Loader2 size={16} className="animate-spin" /> : on && <Check size={16} className="text-[#7C3AED]" />}
              <span className="flex-1 break-words">{o}</span>
              {res?.counts && <span>{pct}% ({res.counts[i]})</span>}
            </span>
          </button>
        );
      })}
      <p className="text-[12px] text-[#64748B]" role="status">
        {err || (!res ? 'Loading poll...' : (voted ? 'Vote recorded. ' : '') + res.total + (res.total === 1 ? ' vote' : ' votes'))}
        {err && !res && <button type="button" onClick={() => setTick((t) => t + 1)} className="ml-2 font-bold text-[#7C3AED]">Retry</button>}
      </p>
    </div>
  );
}
