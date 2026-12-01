'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const ITEMS: [string, string][] = [
  ['/', 'Dashboard'], ['/predictions', 'Predictions'], ['/accumulators', 'Accumulators'], ['/fixtures', 'Fixtures'], ['/odds', 'Odds'],
  ['/sports', 'Sports & competitions'], ['/bookmakers', 'Bookmakers'], ['/affiliates', 'Affiliates'], ['/ads', 'Advertising'],
  ['/notifications', 'Notifications'], ['/users', 'Users'], ['/performance', 'Performance'], ['/integrations', 'Integrations & jobs'],
  ['/settings', 'Settings & models'], ['/audit', 'Audit log'],
];

export function Nav() {
  const path = usePathname();
  return (
    <nav aria-label="Admin" className="flex flex-col gap-0.5">
      {ITEMS.map(([href, label]) => {
        const active = href === '/' ? path === '/' : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={active ? 'page' : undefined}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${active ? 'bg-white/15 text-white' : 'text-green-100 hover:bg-white/10 hover:text-white'}`}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
