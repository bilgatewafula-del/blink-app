// src/components/growth/ViewState.js
// One consistent loading / "being enabled" / error treatment for every growth screen.
import { Hourglass, RefreshCw } from 'lucide-react';
import { SkeletonRows, Notice, Button, Card } from '../commerce/ui';

export function Unavailable({ title = 'Coming online', text = 'This feature is being switched on. Please check back shortly.', onRetry }) {
  return (
    <Card className="p-8 text-center">
      <div className="w-14 h-14 rounded-2xl bg-[#7C3AED]/10 text-[#6D28D9] flex items-center justify-center mx-auto mb-3"><Hourglass size={26} strokeWidth={1.5} /></div>
      <p className="text-[#111827] font-bold text-[15px]">{title}</p>
      <p className="text-[#64748B] text-[13px] mt-1 leading-snug">{text}</p>
      {onRetry && <Button size="sm" variant="outline" Icon={RefreshCw} className="mt-4 mx-auto" onClick={onRetry}>Try again</Button>}
    </Card>
  );
}

export default function ViewState({ loading, error, unavailable, onRetry, rows = 3, children, unavailableText }) {
  if (loading) return <SkeletonRows n={rows} />;
  if (unavailable) return <Unavailable text={unavailableText} onRetry={onRetry} />;
  if (error) return (
    <div>
      <Notice tone="red" className="mb-3">{error}</Notice>
      {onRetry && <Button full variant="outline" Icon={RefreshCw} onClick={onRetry}>Try again</Button>}
    </div>
  );
  return children;
}
