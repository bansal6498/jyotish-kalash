import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router';
import { cn } from 'cn';
import { NAV_ITEMS } from '@/components/layout/nav';
import { hasRole, useAdmin } from '@/features/auth/authContext';

/** Role-aware menu. Items for later sub-phases are shown disabled with a "Soon" tag. */
export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { t } = useTranslation();
  const admin = useAdmin();

  return (
    <nav aria-label={t('nav.menu')} className="flex flex-col gap-0.5 p-3">
      {NAV_ITEMS.filter((item) => hasRole(admin, item.roles)).map((item) => {
        const Icon = item.icon;
        if (item.disabled) {
          return (
            <span
              key={item.to}
              aria-disabled="true"
              className="flex h-9 cursor-not-allowed items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground/60"
            >
              <Icon className="size-4" />
              <span className="flex-1">{t(item.label)}</span>
              <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium">
                {t('nav.soon')}
              </span>
            </span>
          );
        }
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                  : 'text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground',
              )
            }
          >
            <Icon className="size-4" />
            {t(item.label)}
          </NavLink>
        );
      })}
    </nav>
  );
}

export function Brand() {
  const { t } = useTranslation();
  return (
    <div className="flex h-14 items-center gap-2 border-b px-5">
      <img src="/favicon.svg" alt="" className="size-6" />
      <span className="font-heading text-sm font-semibold">{t('common.appName')}</span>
    </div>
  );
}
