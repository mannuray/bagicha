import { NavLink } from 'react-router';
import { useTranslation } from 'react-i18next';
import { Icon } from './Icon';
import { cx } from './cx';
import { useNavTabs } from './nav-tabs';

/** Glass bottom navigation, 85% opaque so page text does not compete with the labels; the active tab is a forest-gradient pebble. */
export function BottomNav() {
  const { t } = useTranslation();
  const tabs = useNavTabs();
  return (
    <nav
      aria-label={t('nav.label')}
      className="glass-panel fixed bottom-0 left-1/2 z-50 w-full max-w-[480px] -translate-x-1/2 rounded-t-[1.75rem] border-t border-outline-variant/30 bg-surface-bright/85 px-3 pb-1.5 pt-1 shadow-[0_-8px_24px_rgba(28,28,25,0.08)]"
    >
      <ul className="flex items-center justify-around">
        {tabs.map((tab) => (
          <li key={tab.to}>
            <NavLink
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                cx(
                  'flex min-h-11 flex-col items-center justify-center rounded-[1.5rem] px-4 py-0.5 transition-colors',
                  isActive ? 'bg-primary-gradient text-on-primary shadow-lg' : 'text-primary/60',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon name={tab.icon} filled={isActive} className="text-[22px]" />
                  <span className="font-label text-[10px] font-semibold uppercase tracking-widest">{t(tab.labelKey)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
