// src/pages/commerce/ModuleEditor.js
// Create or edit a draft. Owner and initial status are the only privileged fields written, and the database
// re-checks both. Publishing, featuring, funding and counters are never set from here.
import { useState, useEffect } from 'react';
import { useNavigate, useParams, Navigate } from 'react-router-dom';
import { Save, Send, Upload, Link2, CheckCircle2, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { goBack } from '../../lib/nav';
import { MODULES, emptyValues, valuesFromRow, validateModule } from '../../lib/commerceModules';
import { getItem, saveItem, uploadDeliveryFile, setExternalDeliveryUrl } from '../../lib/commerceModulesApi';
import { getMyBusinesses } from '../../lib/commerceApi';
import { Page, PageHeader, Card, Notice, Button, SkeletonRows, Field, TextInput } from '../../components/commerce/ui';
import FormFields from '../../components/commerce/FormFields';
import { useAction } from '../../components/commerce/hooks';

function DeliveryAsset({ productId, userId }) {
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState('');
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const [run, busy] = useAction();

  const upload = () => run(async () => {
    setError(''); setDone(''); setProgress(1);
    try { await uploadDeliveryFile({ file, productId, userId, onProgress: setProgress }); setDone('Delivery file attached. It is stored privately.'); setFile(null); }
    catch (e) { setError(e.message); }
    setProgress(0);
  });
  const saveUrl = () => run(async () => {
    setError(''); setDone('');
    try { await setExternalDeliveryUrl(productId, url); setDone('External download link saved.'); setUrl(''); }
    catch (e) { setError(e.message); }
  });

  return (
    <Card className="p-4 mt-4">
      <p className="text-[#111827] font-bold text-[14.5px] flex items-center gap-1.5"><Lock size={15} className="text-[#6D28D9]" />Delivery file</p>
      <p className="text-[#64748B] text-[12.5px] mt-0.5 mb-3">Buyers receive this only after payment is confirmed. Files are private and never get a public link. Attach one file <em>or</em> an external link.</p>
      {error && <Notice tone="red" className="mb-3">{error}</Notice>}
      {done && <Notice tone="green" className="mb-3"><span className="flex items-center gap-1.5"><CheckCircle2 size={14} />{done}</span></Notice>}
      <Field label="Upload a file (max 100 MB)" htmlFor="asset-file">
        <input id="asset-file" type="file" disabled={busy} onChange={(e) => setFile(e.target.files?.[0] || null)} className="block w-full text-[13px] text-[#475569] file:mr-3 file:px-3 file:py-2 file:rounded-lg file:border-0 file:bg-[#7C3AED]/10 file:text-[#6D28D9] file:font-bold" />
      </Field>
      {progress > 0 && <div className="h-2 rounded-full bg-[#E2E8F0] overflow-hidden mb-3" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-[#7C3AED] transition-all" style={{ width: `${progress}%` }} /></div>}
      <Button full Icon={Upload} disabled={!file} loading={busy && progress > 0} onClick={upload}>Upload file</Button>
      <p className="text-center text-[#94A3B8] text-[12px] my-3">or</p>
      <Field label="External download link" htmlFor="asset-url"><TextInput id="asset-url" type="url" placeholder="https://" value={url} disabled={busy} onChange={(e) => setUrl(e.target.value)} /></Field>
      <Button full variant="outline" Icon={Link2} disabled={!url.trim()} loading={busy && progress === 0} onClick={saveUrl}>Save link</Button>
    </Card>
  );
}

export default function ModuleEditor() {
  const { module: key, id } = useParams();
  const mod = MODULES[key];
  const navigate = useNavigate();
  const { user } = useAuth();
  const [values, setValues] = useState(null);
  const [status, setStatus] = useState('draft');
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [businesses, setBusinesses] = useState([]);
  const [run, busy] = useAction();
  const [saved, setSaved] = useState('');

  useEffect(() => {
    if (!mod || !user?.id) return undefined;
    let off = false;
    getMyBusinesses(user.id).then((b) => { if (!off) setBusinesses(b); }).catch(() => {});
    if (id) {
      getItem(key, id).then((row) => {
        if (off) return;
        if (!row || row[mod.ownerCol] !== user.id) { setError('You can only edit your own drafts.'); setValues(emptyValues(mod)); return; }
        setStatus(row.status); setValues(valuesFromRow(mod, row));
      }).catch((e) => { if (!off) { setError(e.message); setValues(emptyValues(mod)); } });
    } else setValues(emptyValues(mod));
    return () => { off = true; };
  }, [mod, key, id, user?.id]);

  if (!mod) return <Navigate to="/commerce" replace />;
  const locked = !!id && status !== 'draft';

  const save = (submit) => run(async () => {
    setError(''); setSaved('');
    const e = validateModule(mod, values);
    setErrors(e);
    if (Object.keys(e).length) { setError('Please fix the highlighted fields.'); return; }
    try {
      const row = await saveItem(key, values, user.id, id, { submit });
      if (!id && key === 'digital-products') { navigate(`/commerce/${key}/${row.id}/edit`, { replace: true }); return; }
      if (submit) navigate(`/commerce/${key}/${row.id}`, { replace: true });
      else setSaved('Draft saved.');
    } catch (ex) { setError(ex.message); }
  });

  return (
    <Page>
      <PageHeader title={id ? `Edit ${mod.singular}` : `New ${mod.singular}`} subtitle="Saved as a draft until you submit it for review" onBack={() => goBack(navigate, `/commerce/${key}`)} />
      <div className="px-4 pt-4 pb-8">
        {error && <Notice tone="red" className="mb-3">{error}</Notice>}
        {saved && <Notice tone="green" className="mb-3">{saved}</Notice>}
        {locked && <Notice tone="amber" className="mb-3">This {mod.singular} is no longer a draft, so it cannot be edited here.</Notice>}
        {!values ? <SkeletonRows n={4} h="h-16" /> : (
          <Card className="p-4">
            <FormFields mod={mod} values={values} errors={errors} onChange={setValues} businesses={businesses} disabled={locked || busy} />
            {!locked && (
              <div className="space-y-2.5">
                <Button full Icon={Send} loading={busy} onClick={() => save(true)}>Submit for review</Button>
                <Button full variant="outline" Icon={Save} loading={busy} onClick={() => save(false)}>{id ? 'Save draft' : 'Save as draft'}</Button>
              </div>
            )}
          </Card>
        )}
        {key === 'digital-products' && id && !locked && values && <DeliveryAsset productId={id} userId={user.id} />}
      </div>
    </Page>
  );
}
