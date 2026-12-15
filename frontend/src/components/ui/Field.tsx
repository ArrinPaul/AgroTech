import { useId, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes, type ReactNode } from "react";

interface FieldProps {
  label: string;
  htmlFor?: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, required, hint, error, children }: FieldProps) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="block text-xs font-medium text-[var(--text-secondary)]"
      >
        {label}
        {required && (
          <span className="ml-0.5 text-[var(--status-danger-text)]" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-[var(--status-danger-text)]">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-[var(--text-muted)]">{hint}</p>
      ) : null}
    </div>
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Input({ label, error, hint, id, className = "", required, ...rest }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const control = (
    <input
      id={inputId}
      required={required}
      aria-invalid={error ? true : undefined}
      className={`input ${error ? "input-error" : ""} ${className}`}
      {...rest}
    />
  );

  if (!label) return control;
  return (
    <Field label={label} htmlFor={inputId} required={required} error={error} hint={hint}>
      {control}
    </Field>
  );
}

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}

export function Select({ label, error, hint, id, className = "", required, children, ...rest }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const control = (
    <select
      id={selectId}
      required={required}
      aria-invalid={error ? true : undefined}
      className={`input ${error ? "input-error" : ""} ${className}`}
      {...rest}
    >
      {children}
    </select>
  );

  if (!label) return control;
  return (
    <Field label={label} htmlFor={selectId} required={required} error={error} hint={hint}>
      {control}
    </Field>
  );
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export function Textarea({ label, error, hint, id, className = "", required, ...rest }: TextareaProps) {
  const autoId = useId();
  const areaId = id ?? autoId;
  const control = (
    <textarea
      id={areaId}
      required={required}
      aria-invalid={error ? true : undefined}
      className={`input ${error ? "input-error" : ""} ${className}`}
      {...rest}
    />
  );

  if (!label) return control;
  return (
    <Field label={label} htmlFor={areaId} required={required} error={error} hint={hint}>
      {control}
    </Field>
  );
}
