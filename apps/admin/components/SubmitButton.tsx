'use client';
import type { ReactNode } from 'react';
import { useFormStatus } from 'react-dom';

const TONE = {
  primary: 'bg-brand text-white hover:bg-brand-dark',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  ghost: 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50',
};

export function SubmitButton({ children, tone = 'primary', small, confirm }: { children: ReactNode; tone?: keyof typeof TONE; small?: boolean; confirm?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      onClick={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}
      className={`${TONE[tone]} ${small ? 'px-2.5 py-1 text-xs' : 'px-4 py-2 text-sm'} cursor-pointer rounded-lg font-semibold transition-colors disabled:cursor-wait disabled:opacity-60`}
    >
      {pending ? 'Working…' : children}
    </button>
  );
}
