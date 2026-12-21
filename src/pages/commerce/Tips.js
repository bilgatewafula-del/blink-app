// src/pages/commerce/Tips.js
// Find a creator by username and tip them. The same sheet is available from creator profiles.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Gift } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { findCreator } from '../../lib/commerceModulesApi';
import { Page, PageHeader, Card, Field, TextInput, Button, Notice, EmptyState } from '../../components/commerce/ui';
import TipSheet from '../../components/commerce/TipSheet';
import { useAction } from '../../components/commerce/hooks';

export default function Tips() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [name, setName] = useState('');
  const [creator, setCreator] = useState(null);
  const [searched, setSearched] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [run, busy] = useAction();

  const search = (e) => { e.preventDefault(); run(async () => {
    setError(''); setCreator(null); setSearched(false);
    try { setCreator(await findCreator(name)); } catch (ex) { setError(ex.message); }
    setSearched(true);
  }); };
  const self = creator && creator.id === user?.id;

  return (
    <Page>
      <PageHeader title="Creator tips" subtitle="Say thanks with a tip" onBack={() => goBack(navigate, '/commerce')} />
      <div className="px-4 pt-4">
        <form onSubmit={search}>
          <Field label="Creator username" htmlFor="tip-user" hint="You can also tip from any creator’s profile.">
            <div className="flex gap-2">
              <TextInput id="tip-user" value={name} onChange={(e) => setName(e.target.value)} placeholder="@username" autoCapitalize="none" autoCorrect="off" maxLength={31} />
              <Button type="submit" Icon={Search} loading={busy} disabled={name.trim().length < 2} aria-label="Search" />
            </div>
          </Field>
        </form>
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        {creator && (
          <Card className="p-4 flex items-center gap-3">
            {creator.avatar_url ? <img src={creator.avatar_url} alt="" className="w-12 h-12 rounded-full object-cover" /> : <div className="w-12 h-12 rounded-full bg-[#7C3AED]/10 text-[#6D28D9] font-black flex items-center justify-center">{(creator.display_name || creator.username || '?')[0].toUpperCase()}</div>}
            <div className="min-w-0 flex-1"><p className="text-[#111827] font-bold text-[14.5px] truncate">{creator.display_name || creator.username}</p><p className="text-[#64748B] text-[12.5px] truncate">@{creator.username}</p></div>
            <Button size="sm" Icon={Gift} disabled={self} onClick={() => setOpen(true)}>{self ? 'You' : 'Tip'}</Button>
          </Card>
        )}
        {searched && !creator && !error && <EmptyState Icon={Search} title="No creator found" text="Check the username and try again." />}
      </div>
      <TipSheet creator={open ? creator : null} onClose={() => setOpen(false)} />
    </Page>
  );
}
