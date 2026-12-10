import {
  CalendarClock,
  CreditCard,
  Flame,
  LayoutDashboard,
  Megaphone,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { ParseKeys } from 'i18next';
import type { AdminRole } from '@/features/auth/types';

export interface NavItem {
  to: string;
  label: ParseKeys;
  icon: LucideIcon;
  /** Roles that see the item; all admins when omitted. */
  roles?: readonly AdminRole[];
  /** Built in a later sub-phase: shown greyed out. */
  disabled?: boolean;
}

const OWNER: readonly AdminRole[] = ['owner'];

export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'nav.dashboard', icon: LayoutDashboard },
  { to: '/users', label: 'nav.users', icon: Users },
  { to: '/astrologer', label: 'nav.astrologer', icon: UserRound },
  { to: '/horoscopes', label: 'nav.horoscopes', icon: Sparkles },
  { to: '/consultations', label: 'nav.consultations', icon: CalendarClock },
  { to: '/shop', label: 'nav.shop', icon: ShoppingBag, disabled: true },
  { to: '/pooja', label: 'nav.pooja', icon: Flame, disabled: true },
  { to: '/payments', label: 'nav.payments', icon: CreditCard },
  { to: '/announcements', label: 'nav.announcements', icon: Megaphone, roles: OWNER },
  { to: '/settings', label: 'nav.settings', icon: Settings, roles: OWNER },
  { to: '/admins', label: 'nav.admins', icon: ShieldCheck, roles: OWNER },
  { to: '/audit', label: 'nav.audit', icon: ScrollText, roles: OWNER },
];
