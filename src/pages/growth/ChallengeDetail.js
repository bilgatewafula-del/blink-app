// src/pages/growth/ChallengeDetail.js — one live challenge: join by posting with its hashtag.
import { useNavigate, useParams } from 'react-router-dom';
import { Trophy, Hash, Clock, PenSquare, Eye, ScrollText } from 'lucide-react';
import { goBack } from '../../lib/nav';
import useLoad from '../../hooks/useLoad';
import { challengeDetail } from '../../lib/growthApi';
import { formatDate, formatCompact } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, Button, Notice } from '../../components/commerce/ui';
import ViewState from '../../components/growth/ViewState';

export default function ChallengeDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: c, loading, error, unavailable, reload } = useLoad(() => challengeDetail(id), [id]);
  const ended = c?.ends_at && new Date(c.ends_at) < new Date();
  return (
    <Page>
      <PageHeader title={c?.title || 'Challenge'} subtitle={c?.sponsor_name ? `Sponsored by ${c.sponsor_name}` : 'Sponsored challenge'} onBack={() => goBack(navigate, '/challenges')} />
      <div className="px-4 pt-4 pb-6">
        <ViewState loading={loading} error={error} unavailable={unavailable} onRetry={reload} rows={2}>
          {!c ? <Notice tone="amber">This challenge could not be found. It may have ended.</Notice> : (
            <>
              {c.cover_url && <img src={c.cover_url} alt="" className="w-full max-h-[240px] object-cover rounded-2xl mb-4 bg-[#F1F5F9]" />}
              <Card className="p-4">
                <p className="text-[#64748B] text-[10.5px] font-bold uppercase tracking-wider">Sponsored{c.sponsor_name ? ` · ${c.sponsor_name}` : ''}</p>
                <h2 className="text-[#111827] font-extrabold text-[19px] leading-snug mt-0.5 break-words">{c.title}</h2>
                <div className="flex flex-wrap gap-2 mt-2.5">
                  <span className="inline-flex items-center gap-1 bg-[#7C3AED]/10 text-[#6D28D9] font-bold text-[12.5px] rounded-full px-3 py-1"><Hash size={12} />{c.hashtag}</span>
                  {c.ends_at && <span className="inline-flex items-center gap-1 bg-[#F1F5F9] text-[#475569] font-semibold text-[12.5px] rounded-full px-3 py-1"><Clock size={12} />{ended ? 'Ended' : 'Ends'} {formatDate(c.ends_at)}</span>}
                  {c.entries_count != null && <span className="inline-flex items-center gap-1 bg-[#F1F5F9] text-[#475569] font-semibold text-[12.5px] rounded-full px-3 py-1">{formatCompact(c.entries_count)} entries</span>}
                </div>
                <p className="text-[#111827] text-[14px] leading-relaxed mt-4 whitespace-pre-line break-words">{c.description}</p>
                {c.prize_description && <p className="text-[#111827] text-[14px] mt-3 flex items-start gap-2"><Trophy size={16} className="text-amber-600 mt-0.5 flex-shrink-0" /><span><strong>Prize:</strong> {c.prize_description}</span></p>}
                {c.rules && <div className="mt-4"><p className="text-[#64748B] text-[11px] font-bold uppercase tracking-wider mb-1 flex items-center gap-1.5"><ScrollText size={12} />Rules</p><p className="text-[#475569] text-[13.5px] leading-relaxed whitespace-pre-line break-words">{c.rules}</p></div>}
              </Card>
              <div className="mt-4 space-y-2.5">
                <Button full Icon={PenSquare} disabled={ended} onClick={() => navigate(`/create?prefill=${encodeURIComponent(`#${c.hashtag} `)}`)}>{ended ? 'Challenge ended' : 'Join the challenge'}</Button>
                <Button full variant="outline" Icon={Eye} onClick={() => navigate(`/hashtag/${c.hashtag}`)}>See entries</Button>
              </div>
            </>
          )}
        </ViewState>
      </div>
    </Page>
  );
}
