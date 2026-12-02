
import { useState } from 'react';

import type {
  InputHTMLAttributes,
  ReactNode,
} from 'react';

import { InputField } from '../InputField/InputField';

import './PasswordField.css';

interface PasswordFieldProps
  extends Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type'
  > {
  label: string;
  error?: string;
  hint?: string;
  leftIcon?: ReactNode;
}

export function PasswordField({
  id,
  name,
  label,
  error,
  hint,
  leftIcon,
  disabled,
  ...rest
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);

  return (
    <InputField
      {...rest}
      id={id}
      name={name}
      label={label}
      error={error}
      hint={hint}
      leftIcon={
        leftIcon ?? (
          <span className="material-symbols-outlined">
            lock
          </span>
        )
      }
      type={visible ? 'text' : 'password'}
      disabled={disabled}
      rightAction={
        <button
          type="button"
          className="ui-password-toggle"
          aria-label={
            visible
              ? `Ocultar ${label.toLowerCase()}`
              : `Mostrar ${label.toLowerCase()}`
          }
          aria-pressed={visible}
          disabled={disabled}
          onClick={() => {
            setVisible((valor) => !valor);
          }}
        >
          <span
            className="material-symbols-outlined"
            aria-hidden="true"
          >
            {visible ? 'visibility_off' : 'visibility'}
          </span>
        </button>
      }
    />
  );
}
