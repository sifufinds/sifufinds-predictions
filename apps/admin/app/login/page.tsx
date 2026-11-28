import { Field, Flash } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { signIn } from './actions';

export default async function Login({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return (
    <main className="flex min-h-screen items-center justify-center bg-brand-darker px-4">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-xl">
        <div className="mb-6 text-center">
          <div className="text-2xl font-extrabold text-brand-dark">Sifu<span className="text-gold">Finds</span></div>
          <p className="mt-1 text-sm text-gray-500">Predictions admin</p>
        </div>
        <Flash sp={sp} />
        <form action={signIn} className="space-y-4">
          <Field label="Email" name="email" type="email" required />
          <Field label="Password" name="password" type="password" required />
          <div className="pt-2"><SubmitButton>Sign in</SubmitButton></div>
        </form>
        <p className="mt-6 text-xs text-gray-400">Access is limited to accounts listed in admin_users. Every change is written to the audit log.</p>
      </div>
    </main>
  );
}
