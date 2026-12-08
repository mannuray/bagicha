import { NavLink, Outlet, useNavigate } from 'react-router';
import icon from '../assets/budtale-icon.webp';
import { useAdminSession } from '../lib/session';
import { Button, Icon, cx } from '../ui';

const SECTIONS = [
  { to: '/', label: 'Dashboard', icon: 'dashboard', end: true },
  { to: '/users', label: 'Gardeners', icon: 'group', end: false },
  { to: '/plants', label: 'Plants', icon: 'potted_plant', end: false },
  { to: '/operations', label: 'Operations', icon: 'monitoring', end: false },
  { to: '/audit', label: 'Audit log', icon: 'history', end: false },
];

/** Side navigation (top bar on a phone) around every signed-in screen. */
export function Layout() {
  const { admin, session } = useAdminSession();
  const navigate = useNavigate();
  return (
    <div className="flex min-h-dvh flex-col md:flex-row md:items-start">
      <aside className="flex flex-col gap-4 bg-primary p-4 text-on-primary md:sticky md:top-0 md:h-dvh md:w-60 md:shrink-0 md:overflow-y-auto md:p-6">
        <div className="flex items-center gap-3">
          <img src={icon} width={36} height={36} alt="" />
          <span className="font-headline text-lg font-bold">Budtale admin</span>
        </div>
        <nav aria-label="Sections" className="flex gap-1 md:flex-col">
          {SECTIONS.map((s) => (
            <NavLink
              key={s.to}
              to={s.to}
              end={s.end}
              className={({ isActive }) =>
                cx('flex items-center gap-2 rounded-full px-3 py-2 font-label text-sm', isActive ? 'bg-on-primary/15 font-bold' : 'opacity-80')
              }
            >
              <Icon name={s.icon} className="text-[20px]" />
              {s.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex items-center justify-between gap-2 md:flex-col md:items-start">
          <span className="truncate font-body text-xs opacity-80">{admin?.email}</span>
          <Button
            variant="quiet"
            onClick={() => {
              session.signOut();
              navigate('/login', { replace: true });
            }}
          >
            Sign out
          </Button>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:p-8">
        <Outlet />
      </main>
    </div>
  );
}
