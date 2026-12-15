import { createBrowserRouter, Outlet } from 'react-router';
import { AppLayout } from '@/components/layout/AppLayout';
import { RequireAuth, RequireRole } from '@/components/layout/guards';
import { AdminsPage } from '@/features/admins/AdminsPage';
import { AstrologerPage } from '@/features/astrologer/AstrologerPage';
import { AuditPage } from '@/features/audit/AuditPage';
import { AuthProvider } from '@/features/auth/AuthProvider';
import { ConsultationsPage } from '@/features/consultations/ConsultationsPage';
import { HoroscopeDayPage } from '@/features/horoscopes/HoroscopeDayPage';
import { HoroscopesPage } from '@/features/horoscopes/HoroscopesPage';
import { KundliPage } from '@/features/kundli/KundliPage';
import { AnnouncementsPage } from '@/features/announcements/AnnouncementsPage';
import { PaymentsPage } from '@/features/payments/PaymentsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { PoojaPage } from '@/features/pooja/PoojaPage';
import { ShopPage } from '@/features/shop/ShopPage';
import { UserDetailPage } from '@/features/users/UserDetailPage';
import { UsersPage } from '@/features/users/UsersPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { LoginPage } from '@/pages/LoginPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

const OWNER = ['owner'] as const;

export const router = createBrowserRouter([
  {
    element: (
      <AuthProvider>
        <Outlet />
      </AuthProvider>
    ),
    children: [
      { path: '/login', element: <LoginPage /> },
      {
        element: (
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        ),
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'users', element: <UsersPage /> },
          { path: 'users/:id', element: <UserDetailPage /> },
          { path: 'users/:id/kundli/:profileId', element: <KundliPage /> },
          { path: 'horoscopes', element: <HoroscopesPage /> },
          { path: 'horoscopes/:date', element: <HoroscopeDayPage /> },
          { path: 'astrologer', element: <AstrologerPage /> },
          { path: 'consultations', element: <ConsultationsPage /> },
          { path: 'shop', element: <ShopPage /> },
          { path: 'pooja', element: <PoojaPage /> },
          { path: 'payments', element: <PaymentsPage /> },
          {
            path: 'announcements',
            element: (
              <RequireRole roles={OWNER}>
                <AnnouncementsPage />
              </RequireRole>
            ),
          },
          {
            path: 'settings',
            element: (
              <RequireRole roles={OWNER}>
                <SettingsPage />
              </RequireRole>
            ),
          },
          {
            path: 'admins',
            element: (
              <RequireRole roles={OWNER}>
                <AdminsPage />
              </RequireRole>
            ),
          },
          {
            path: 'audit',
            element: (
              <RequireRole roles={OWNER}>
                <AuditPage />
              </RequireRole>
            ),
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
]);
