import { useId } from 'react';
import type { SelectHTMLAttributes, ReactNode } from 'react';
import './SelectField.css';
interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> { label: string; error?: string; hint?: string; children: ReactNode; }
export function SelectField({ label, error, hint, children, id, required, ...rest }: SelectFieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  return <div className="ui-select-field"><label htmlFor={fieldId}>{label}{required && ' *'}</label>
    <select {...rest} id={fieldId} required={required} aria-invalid={!!error} aria-describedby={[hint ? `${fieldId}-hint` : '', error ? `${fieldId}-error` : ''].filter(Boolean).join(' ') || undefined}>{children}</select>
    {hint && <small id={`${fieldId}-hint`}>{hint}</small>}{error && <small className="ui-select-error" id={`${fieldId}-error`}>{error}</small>}
  </div>;
}
