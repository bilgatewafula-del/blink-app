// src/pages/growth/Shop.js
// Cosmetics shop: frames, name styles, themes, badges, chat bubbles, story backgrounds and premium usernames.
// Prices, ownership and the "equipped" state all come from the server.
import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, ShoppingBag, AtSign, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import useLoad from '../../hooks/useLoad';
import { invalidateCosmetics } from '../../hooks/useCosmetics';
import { getCosmeticsCatalog, buyCosmetic, equipCosmetic, unequipCosmetic, quotePremiumUsername, claimPremiumUsername } from '../../lib/growthApi';
import { COSMETIC_KINDS, safeTokens, themeGradient, bubbleStyle, storyGradient } from '../../lib/cosmeticsLib';
import { formatMoney } from '../../utils/commerceUtils';
import { Page, PageHeader, Card, Button, Notice, Field, TextInput, Pill } from '../../components/commerce/ui';
import Avatar from '../../components/Avatar';
import CheckoutSheet from '../../components/commerce/CheckoutSheet';
import ViewState from '../../components/growth/ViewState';
import { AvatarFrame, NameText, BadgeIcon } from '../../components/growth/Cosmetic';
import { useAction } from '../../components/commerce/hooks';

function Preview({ kind, tokens, profile }) {
  const box = 'h-[92px] rounded-xl flex items-center justify-center overflow-hidden';
  if (kind === 'avatar_frame') return <div className={`${box} bg-[#F1F5F9]`}><AvatarFrame tokens={tokens}><Avatar url={profile?.avatar_url} name={profile?.display_name} size={14} /></AvatarFrame></div>;
  if (kind === 'name_style') return <div className={`${box} bg-[#F1F5F9]`}><NameText tokens={tokens} className="font-extrabold text-[19px] px-2 truncate">{profile?.display_name || 'Your name'}</NameText></div>;
  if (kind === 'profile_theme') return <div className={box} style={{ background: themeGradient(tokens) }}><Avatar url={profile?.avatar_url} name={profile?.display_name} size={12} /></div>;
  if (kind === 'profile_badge') return <div className={`${box} bg-[#F1F5F9]`}><BadgeIcon tokens={tokens} size={40} /></div>;
  if (kind === 'chat_bubble') return <div className={`${box} bg-[#EEF2FF] justify-end pr-3`}><span className="px-3 py-2 text-[13px] font-semibold" style={{ ...bubbleStyle(tokens), borderRadius: '16px 16px 4px 16px' }}>Hey there</span></div>;
  return <div className={`${box} text-white font-black text-[26px]`} style={{ background: storyGradient(tokens) }}>Aa</div>;
}

function UsernameTab({ onPay }) {
  const [name, setName] = useState('');
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState('');
  const [run, busy] = useAction();
  const check = (e) => { e.preventDefault(); run(async () => { setError(''); setQuote(null); try { setQuote(await quotePremiumUsername(name)); } catch (ex) { setError(ex.message); } }); };
  const claim = () => run(async () => { setError(''); try { const r = await claimPremiumUsername(name); onPay(r.intent_id, `Username @${name.trim().replace(/^@/, '').toLowerCase()}`); } catch (ex) { setError(ex.message); } });
  return (
    <Card className="p-4">
      <p className="text-[#111827] font-bold text-[15px] flex items-center gap-2"><AtSign size={17} className="text-[#7C3AED]" />Premium username</p>
      <p className="text-[#64748B] text-[12.5px] mt-1 mb-4">Short, memorable usernames are sold at a price set by B-Link. Your current username changes only after payment is confirmed.</p>
      <form onSubmit={check}>
        <Field label="Username you want" htmlFor="pu" hint="3–30 letters, numbers, dots or underscores.">
          <div className="flex gap-2">
            <TextInput id="pu" value={name} onChange={(e) => { setName(e.target.value); setQuote(null); }} placeholder="@yourname" autoCapitalize="none" autoCorrect="off" maxLength={31} />
            <Button type="submit" Icon={Search} loading={busy} disabled={name.trim().length < 3} aria-label="Check availability" />
          </div>
        </Field>
      </form>
      {error && <Notice tone="red" className="mt-1">{error}</Notice>}
      {quote && (quote.available
        ? <div className="mt-2"><Notice tone="green">@{name.trim().replace(/^@/, '').toLowerCase()} is available{quote.tier ? ` · ${quote.tier}` : ''}.</Notice>
            {quote.amount != null && <p className="text-[#6D28D9] font-extrabold text-[20px] mt-3">{formatMoney(quote.amount)}</p>}
            <Button full className="mt-3" loading={busy} onClick={claim}>Claim this username</Button></div>
        : <Notice tone="amber" className="mt-2">{quote.reason || 'That username is not available.'}</Notice>)}
    </Card>
  );
}

export default function Shop() {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { data, loading, error, unavailable, reload } = useLoad(getCosmeticsCatalog, []);
  const [tab, setTab] = useState('avatar_frame');
  const [pay, setPay] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busyId, setBusyId] = useState('');
  const [run] = useAction();

  const items = useMemo(() => (data || []).map((i) => ({ ...i, t: safeTokens(i.kind, i.tokens) })).filter((i) => i.t), [data]);
  const shown = items.filter((i) => i.kind === tab);
  const refresh = () => { invalidateCosmetics(profile?.id); reload(); };

  const act = (item, fn) => run(async () => {
    setErr(''); setMsg(''); setBusyId(item.id);
    try { await fn(); } catch (e) { setErr(e.message); }
    setBusyId('');
  });
  const buy = (item) => act(item, async () => { const r = await buyCosmetic(item.id); setPay({ id: r.intent_id, title: item.name }); });
  const equip = (item) => act(item, async () => { await equipCosmetic(item.id); setMsg(`${item.name} is now active.`); refresh(); });
  const unequip = (item) => act(item, async () => { await unequipCosmetic(item.kind); setMsg(`${item.name} removed.`); refresh(); });

  return (
    <Page>
      <PageHeader title="Shop" subtitle="Make your profile stand out" onBack={() => goBack(navigate, '/commerce')} />
      <div className="bg-[#E6E9F6] px-4 pt-3 pb-2">
        <div className="flex gap-2 overflow-x-auto pb-1" style={{ scrollbarWidth: 'none' }} role="tablist" aria-label="Shop categories">
          {[...COSMETIC_KINDS.map((k) => [k.kind, k.label]), ['username', 'Usernames']].map(([k, l]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`px-3.5 py-2 rounded-full text-[12.5px] font-bold whitespace-nowrap flex-shrink-0 border ${tab === k ? 'bg-[#7C3AED] border-[#7C3AED] text-white' : 'bg-white border-[#E2E8F0] text-[#475569]'}`}>{l}</button>
          ))}
        </div>
      </div>
      <div className="px-4 pt-2 pb-6">
        {msg && <Notice tone="green" className="mb-3">{msg}</Notice>}
        {err && <Notice tone="red" className="mb-3">{err}</Notice>}
        {tab === 'username' ? <UsernameTab onPay={(id, title) => setPay({ id, title })} /> : (
          <ViewState loading={loading} error={error} unavailable={unavailable} onRetry={reload} rows={4} unavailableText="The shop is being stocked. Check back soon.">
            {shown.length === 0 ? (
              <Card className="p-8 text-center"><ShoppingBag size={30} className="mx-auto text-[#94A3B8] mb-2" strokeWidth={1.5} /><p className="text-[#111827] font-bold">Nothing here yet</p><p className="text-[#64748B] text-[13px]">New items arrive often.</p></Card>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                {shown.map((it) => (
                  <Card key={it.id} className="p-3 flex flex-col">
                    <Preview kind={it.kind} tokens={it.t} profile={profile} />
                    <p className="text-[#111827] font-bold text-[13.5px] mt-2.5 truncate">{it.name}</p>
                    <p className="text-[#6D28D9] font-extrabold text-[13px] mb-2.5">{it.owned ? 'Owned' : Number(it.price_kes) === 0 ? 'Free' : formatMoney(it.price_kes)}</p>
                    <div className="mt-auto">
                      {!it.owned ? <Button full size="sm" loading={busyId === it.id} onClick={() => buy(it)}>Buy</Button>
                        : it.equipped ? <Button full size="sm" variant="outline" Icon={Check} loading={busyId === it.id} onClick={() => unequip(it)}>Equipped</Button>
                        : <Button full size="sm" variant="secondary" loading={busyId === it.id} onClick={() => equip(it)}>Use</Button>}
                    </div>
                  </Card>
                ))}
              </div>
            )}
          </ViewState>
        )}
        <p className="text-center text-[#94A3B8] text-[11.5px] mt-5 flex items-center justify-center gap-1.5"><Pill tone="slate">Safe</Pill>You pay through M-Pesa. Items activate once payment is confirmed.</p>
      </div>
      <CheckoutSheet intentId={pay?.id} title={pay?.title} onClose={() => setPay(null)} onPaid={() => { setMsg('Payment confirmed. Your purchase is being added.'); refresh(); }} />
    </Page>
  );
}
