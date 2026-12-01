import { Nav } from '@/components/Nav';
import { requireAdmin } from '@/lib/admin';
import { signOut } from '../login/actions';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { user, role } = await requireAdmin();
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col bg-brand-darker p-4">
        <div className="mb-6 px-3 text-xl font-extrabold text-white">Sifu<span className="text-gold">Finds</span> <span className="text-xs font-medium text-green-200">admin</span></div>
        <div className="flex-1 overflow-y-auto"><Nav /></div>
        <div className="mt-4 border-t border-white/10 px-3 pt-4 text-xs text-green-100">
          <div className="truncate" title={user.email}>{user.email}</div>
          <div className="mt-0.5 font-semibold uppercase tracking-wide text-gold">{role.replace('_', ' ')}</div>
          <form action={signOut}><button className="mt-3 cursor-pointer text-green-200 underline hover:text-white">Sign out</button></form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-8">{children}</main>
    </div>
  );
}
