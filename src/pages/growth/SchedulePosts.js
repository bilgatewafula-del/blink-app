// src/pages/growth/SchedulePosts.js — schedule a post for later (Pro and above; the server enforces plan and limits).
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, Trash2, Lock } from 'lucide-react';
import { goBack } from '../../lib/nav';
import useLoad from '../../hooks/useLoad';
import { schedulePost, myScheduledPosts, cancelScheduledPost } from '../../lib/growthApi';
import { validateScheduled } from '../../lib/growthLib';
import { useEntitlements } from '../../hooks/useEntitlements';
import { formatDate } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, SectionTitle, Field, TextArea, TextInput, Button, Notice, StatusBadge } from '../../components/commerce/ui';
import { GalleryField } from '../../components/commerce/ImageField';
import ViewState from '../../components/growth/ViewState';
import { useAction } from '../../components/commerce/hooks';

export default function SchedulePosts() {
  const navigate = useNavigate();
  const ent = useEntitlements();
  const list = useLoad(myScheduledPosts, []);
  const [v, setV] = useState({ caption: '', media_urls: [], publish_at: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [run, busy] = useAction();
  const blocked = ent && ent.scheduling === false;

  const submit = () => run(async () => {
    setError(''); setMsg('');
    const e = validateScheduled(v); setErrors(e);
    if (Object.keys(e).length) return;
    try { await schedulePost({ caption: v.caption, mediaUrls: v.media_urls, publishAt: v.publish_at }); setV({ caption: '', media_urls: [], publish_at: '' }); setMsg('Scheduled. It will publish automatically.'); list.reload(); }
    catch (ex) { setError(ex.message); }
  });
  const cancel = (id) => run(async () => { setError(''); try { await cancelScheduledPost(id); list.reload(); } catch (ex) { setError(ex.message); } });

  return (
    <Page>
      <PageHeader title="Schedule posts" subtitle="Publish at the perfect time" onBack={() => goBack(navigate, '/perks')} />
      <div className="px-4 pt-4 pb-8">
        {blocked ? (
          <Card className="p-8 text-center"><Lock size={28} className="mx-auto text-[#94A3B8] mb-2" strokeWidth={1.5} /><p className="text-[#111827] font-bold">Scheduling is a Pro perk</p><p className="text-[#64748B] text-[13px] mt-1">Upgrade to plan your posts ahead.</p><Button className="mt-4 mx-auto" onClick={() => navigate('/subscription')}>See plans</Button></Card>
        ) : (
          <>
            {error && <Notice tone="red" className="mb-3">{error}</Notice>}
            {msg && <Notice tone="green" className="mb-3">{msg}</Notice>}
            <Card className="p-4">
              <Field label="What do you want to say?" htmlFor="sp-c" error={errors.caption}><TextArea id="sp-c" rows={5} maxLength={2000} value={v.caption} onChange={(e) => setV({ ...v, caption: e.target.value })} /></Field>
              <GalleryField label="Photos (optional)" values={v.media_urls} onChange={(m) => setV({ ...v, media_urls: m })} max={4} />
              <Field label="Publish at" htmlFor="sp-t" required error={errors.publish_at}><TextInput id="sp-t" type="datetime-local" value={v.publish_at} onChange={(e) => setV({ ...v, publish_at: e.target.value })} /></Field>
              <Button full Icon={CalendarClock} loading={busy} onClick={submit}>Schedule post</Button>
            </Card>
            <SectionTitle>Scheduled</SectionTitle>
            <ViewState loading={list.loading} error={list.error} unavailable={list.unavailable} onRetry={list.reload} rows={2} unavailableText="Scheduling is being switched on. Check back shortly.">
              {(list.data || []).length === 0 ? <p className="text-center text-[#64748B] text-[13px] py-5">Nothing scheduled yet.</p> : (
                <div className="space-y-2.5">{list.data.map((p) => (
                  <Card key={p.id} className="p-3.5 flex items-start gap-3">
                    <div className="min-w-0 flex-1"><p className="text-[#111827] text-[13.5px] line-clamp-2 break-words">{p.caption || 'Photo post'}</p><p className="text-[#64748B] text-[12px] mt-1">{formatDate(p.publish_at, true)}</p></div>
                    <StatusBadge status={p.status} />
                    {p.status === 'scheduled' && <button onClick={() => cancel(p.id)} aria-label="Cancel scheduled post" className="text-red-600 p-1"><Trash2 size={17} /></button>}
                  </Card>))}</div>
              )}
            </ViewState>
          </>
        )}
      </div>
    </Page>
  );
}
