// src/components/commerce/FormFields.js
// Renders the form for a module definition from src/lib/commerceModules.js.
import { Field, TextInput, TextArea, SelectInput } from './ui';
import { ImageField, GalleryField } from './ImageField';

export default function FormFields({ mod, values, errors, onChange, businesses = [], disabled }) {
  const set = (key, val) => onChange({ ...values, [key]: val });
  return (
    <>
      {mod.fields.map((f) => {
        if (f.type === 'fixed') return null;
        const id = `f-${mod.slug}-${f.key}`;
        const err = errors[f.key];
        const common = { id, disabled, invalid: !!err };
        const label = f.label;
        if (f.type === 'image') return <ImageField key={f.key} label={label} value={values[f.key]} onChange={(v) => set(f.key, v)} disabled={disabled} ratio="16/9" />;
        if (f.type === 'images') return <GalleryField key={f.key} label={label} values={values[f.key] || []} onChange={(v) => set(f.key, v)} disabled={disabled} max={6} />;
        if (f.type === 'checkbox') {
          return (
            <label key={f.key} className="flex items-center gap-3 mb-4 cursor-pointer">
              <input type="checkbox" className="w-5 h-5 accent-[#7C3AED]" checked={!!values[f.key]} disabled={disabled} onChange={(e) => set(f.key, e.target.checked)} />
              <span className="text-[#111827] text-[14px] font-semibold">{label}</span>
            </label>
          );
        }
        return (
          <Field key={f.key} label={label} htmlFor={id} required={f.required} error={err} hint={f.hint}>
            {f.type === 'textarea' ? <TextArea {...common} rows={f.key === 'rules' ? 5 : 6} maxLength={f.max} value={values[f.key]} onChange={(e) => set(f.key, e.target.value)} />
              : f.type === 'select' ? (
                <SelectInput {...common} value={values[f.key]} onChange={(e) => set(f.key, e.target.value)}>
                  <option value="">{f.required ? 'Select…' : 'Not specified'}</option>
                  {f.options.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                </SelectInput>
              ) : f.type === 'business' ? (
                <SelectInput {...common} value={values[f.key]} onChange={(e) => set(f.key, e.target.value)}>
                  <option value="">None</option>
                  {businesses.map((b) => <option key={b.id} value={b.id}>{b.business_name}</option>)}
                </SelectInput>
              ) : (
                <TextInput {...common} value={values[f.key]} maxLength={f.max}
                  type={f.type === 'datetime' ? 'datetime-local' : f.type === 'email' ? 'email' : f.type === 'url' ? 'url' : 'text'}
                  inputMode={f.type === 'money' || f.type === 'int' ? 'numeric' : undefined}
                  placeholder={f.type === 'url' ? 'https://' : undefined}
                  onChange={(e) => set(f.key, f.type === 'money' || f.type === 'int' ? e.target.value.replace(/[^\d.]/g, '') : e.target.value)} />
              )}
          </Field>
        );
      })}
    </>
  );
}
