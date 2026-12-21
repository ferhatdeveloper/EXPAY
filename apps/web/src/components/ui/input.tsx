import * as React from 'react';
import { Calendar } from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatTemporalInput } from '@/lib/format';

const INPUT_CLASS =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base text-foreground ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 sm:text-sm';

function isTemporalType(type: React.HTMLInputTypeAttribute | undefined): type is 'date' | 'datetime-local' | 'time' | 'month' {
  return type === 'date' || type === 'datetime-local' || type === 'time' || type === 'month';
}

const TemporalInput = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type = 'date', value, defaultValue, onChange, disabled, ...props }, ref) => {
    const isControlled = value !== undefined;
    const [inner, setInner] = React.useState(String(defaultValue ?? ''));
    const innerRef = React.useRef<HTMLInputElement | null>(null);
    const current = isControlled ? String(value ?? '') : inner;
    const display = formatTemporalInput(String(type), current);
    const widthClass = className
      ?.split(/\s+/)
      .filter((token) => /^(?:w-|min-w-|max-w-)/.test(token))
      .join(' ');

    const setRefs = React.useCallback(
      (node: HTMLInputElement | null) => {
        innerRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref],
    );

    React.useLayoutEffect(() => {
      if (isControlled) return;
      const next = innerRef.current?.value ?? '';
      if (next && next !== inner) setInner(next);
    });

    return (
      <span className={cn('relative block h-10', widthClass || 'w-full')}>
        <span
          aria-hidden
          className={cn(
            INPUT_CLASS,
            'pointer-events-none h-10 items-center justify-between gap-2 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100',
            className,
            disabled && 'opacity-50',
          )}
        >
          <span className="min-w-0 whitespace-nowrap tabular-nums">{display}</span>
          <Calendar className="h-4 w-4 shrink-0 text-slate-400 dark:text-slate-300" />
        </span>
        <input
          ref={setRefs}
          type={type}
          value={isControlled ? current : undefined}
          defaultValue={isControlled ? undefined : defaultValue}
          disabled={disabled}
          onChange={(event) => {
            if (!isControlled) setInner(event.target.value);
            onChange?.(event);
          }}
          className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          {...props}
        />
      </span>
    );
  },
);
TemporalInput.displayName = 'TemporalInput';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, type, ...props }, ref) => {
    if (isTemporalType(type)) {
      return <TemporalInput ref={ref} type={type} className={className} {...props} />;
    }
    return <input ref={ref} type={type} className={cn(INPUT_CLASS, className)} {...props} />;
  },
);
Input.displayName = 'Input';
