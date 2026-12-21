// src/pages/growth/Fees.js — transparent fee schedule, straight from the server's settings.
import { useNavigate } from 'react-router-dom';
import { Percent } from 'lucide-react';
import { goBack } from '../../lib/nav';
import useLoad from '../../hooks/useLoad';
import { feeSchedule } from '../../lib/growthApi';
import { Page, PageHeader, Card, EmptyState } from '../../components/commerce/ui';
import ViewState from '../../components/growth/ViewState';

export default function Fees() {
  const navigate = useNavigate();
  const { data, loading, error, unavailable, reload } = useLoad(feeSchedule, []);
  return (
    <Page>
      <PageHeader title="How fees work" subtitle="Simple, upfront and shown before you pay" onBack={() => goBack(navigate, '/commerce')} />
      <div className="px-4 pt-4 pb-6">
        <p className="text-[#475569] text-[13.5px] leading-relaxed mb-4">B-Link only earns when you earn. These are the shares we keep from sales and support on the platform. Prices you pay are always shown at checkout before you confirm.</p>
        <ViewState loading={loading} error={error} unavailable={unavailable} onRetry={reload} unavailableText="The fee list is being published. Check back shortly.">
          {(data || []).length === 0 ? <EmptyState Icon={Percent} title="No fees listed" text="Nothing to show right now." /> : (
            <Card className="px-4"><ul>{data.map((f) => (
              <li key={f.code} className="flex items-center justify-between gap-3 py-3.5 border-b border-[#F1F5F9] last:border-0">
                <div className="min-w-0"><p className="text-[#111827] font-semibold text-[14px]">{f.label}</p>{f.applies_to && <p className="text-[#94A3B8] text-[11.5px]">{f.applies_to}</p>}</div>
                <span className="text-[#6D28D9] font-extrabold text-[16px] flex-shrink-0">{Number(f.percent)}%</span>
              </li>))}</ul></Card>
          )}
        </ViewState>
      </div>
    </Page>
  );
}
