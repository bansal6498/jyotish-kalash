import { ArrowLeft, Ban, CheckCircle2, Sparkles, Star, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { UserStatusBadge } from '@/features/users/UserStatusBadge';
import { useAdmin } from '@/features/auth/authContext';
import {
  openItemsFrom,
  useDeleteUser,
  useSetUserBlocked,
  useUser,
  type OpenItem,
  type UserDetail,
} from '@/features/users/api';
import { errorMessage } from '@/lib/errors';
import { formatDateTime, formatLocalDate, formatPhone } from '@/lib/format';

function Detail({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

export function UserDetailPage() {
  const { t } = useTranslation();
  const { id = '' } = useParams();
  const user = useUser(id);

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link to="/users">
          <ArrowLeft />
          {t('users.backToList')}
        </Link>
      </Button>
      {user.isPending ? (
        <LoadingBlock rows={6} />
      ) : user.isError ? (
        <ErrorState error={user.error} onRetry={() => void user.refetch()} />
      ) : (
        <UserDetailView user={user.data} />
      )}
    </>
  );
}

function UserDetailView({ user }: { user: UserDetail }) {
  const { t } = useTranslation();
  const setBlocked = useSetUserBlocked(user.id);
  const blocked = user.status === 'blocked';

  const admin = useAdmin();
  const navigate = useNavigate();
  const deleteUser = useDeleteUser(user.id);
  const [openItems, setOpenItems] = useState<OpenItem[] | null>(null);

  const remove = () => {
    deleteUser.mutate(undefined, {
      onSuccess: () => {
        toast.success(t('users.deleted'));
        void navigate('/users');
      },
      onError: (error) => {
        const items = openItemsFrom(error);
        if (items) setOpenItems(items);
        else toast.error(errorMessage(t, error));
      },
    });
  };

  const toggle = () => {
    setBlocked.mutate(!blocked, {
      onSuccess: () => toast.success(blocked ? t('users.unblocked') : t('users.blocked')),
      onError: (error) => toast.error(errorMessage(t, error)),
    });
  };

  return (
    <>
      <PageHeader
        title={
          <span className="flex items-center gap-3">
            {user.name ?? t('users.noName')}
            <UserStatusBadge status={user.status} />
          </span>
        }
        description={formatPhone(user.phoneNumber)}
        actions={
          <div className="flex flex-wrap gap-2">
            {admin.role === 'owner' && (
              <ConfirmDialog
                trigger={
                  <Button variant="outline" disabled={deleteUser.isPending}>
                    <Trash2 />
                    {t('users.delete')}
                  </Button>
                }
                title={t('users.deleteTitle')}
                description={t('users.deleteDescription')}
                confirmLabel={t('users.delete')}
                destructive
                onConfirm={remove}
              />
            )}
            <ConfirmDialog
              trigger={
                <Button
                  variant={blocked ? 'outline' : 'destructive'}
                  disabled={setBlocked.isPending}
                >
                  {blocked ? <CheckCircle2 /> : <Ban />}
                  {blocked ? t('users.unblock') : t('users.block')}
                </Button>
              }
              title={blocked ? t('users.unblockTitle') : t('users.blockTitle')}
              description={blocked ? t('users.unblockDescription') : t('users.blockDescription')}
              confirmLabel={blocked ? t('users.unblock') : t('users.block')}
              destructive={!blocked}
              onConfirm={toggle}
            />
          </div>
        }
      />

      {openItems && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm"
        >
          <p className="font-medium text-destructive">{t('users.openItemsTitle')}</p>
          <p className="mt-1 text-muted-foreground">{t('users.openItems')}</p>
          <ul className="mt-2 list-inside list-disc">
            {openItems.map((item) => (
              <li key={`${item.type}-${item.id}`}>
                {t(`users.openItemType.${item.type}`)} {item.number}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle>{t('users.profile')}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3">
              <Detail label={t('users.fields.email')}>{user.email ?? '—'}</Detail>
              <Detail label={t('users.fields.gender')}>
                {user.gender ? t(`gender.${user.gender}`) : '—'}
              </Detail>
              <Detail label={t('users.fields.language')}>
                {t(`languages.${user.preferredLanguage}`)}
              </Detail>
              <Detail label={t('users.columns.joined')}>{formatDateTime(user.createdAt)}</Detail>
              <Detail label={t('users.columns.lastLogin')}>
                {formatDateTime(user.lastLoginAt)}
              </Detail>
            </dl>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>
                {t('users.birthProfiles', { count: user.birthProfiles.length })}
              </CardTitle>
            </CardHeader>
            <CardContent>
              {user.birthProfiles.length === 0 ? (
                <EmptyState>{t('users.noBirthProfiles')}</EmptyState>
              ) : (
                <ul className="divide-y">
                  {user.birthProfiles.map((p) => (
                    <li key={p.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium">{p.name}</span>
                        <Badge variant="outline">{p.label}</Badge>
                        {p.isPrimary && (
                          <Badge variant="secondary">
                            <Star />
                            {t('users.primary')}
                          </Badge>
                        )}
                        <Button asChild variant="outline" size="xs" className="ml-auto">
                          <Link to={`/users/${user.id}/kundli/${p.id}`}>
                            <Sparkles />
                            {t('kundli.view')}
                          </Link>
                        </Button>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {t(`gender.${p.gender}`)} · {formatLocalDate(p.birthDate)} ·{' '}
                        {p.timeUnknown || !p.birthTime
                          ? t('users.timeUnknown')
                          : p.birthTime.slice(0, 5)}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {p.placeName} ({p.latitude.toFixed(4)}, {p.longitude.toFixed(4)},{' '}
                        {p.timeZoneId})
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t('users.addresses', { count: user.addresses.length })}</CardTitle>
            </CardHeader>
            <CardContent>
              {user.addresses.length === 0 ? (
                <EmptyState>{t('users.noAddresses')}</EmptyState>
              ) : (
                <ul className="grid gap-3 sm:grid-cols-2">
                  {user.addresses.map((a) => (
                    <li key={a.id} className="rounded-lg border p-3 text-sm">
                      <div className="mb-1 flex items-center gap-2">
                        <span className="font-medium">{a.name}</span>
                        {a.isDefault && <Badge variant="secondary">{t('users.default')}</Badge>}
                      </div>
                      <p className="text-muted-foreground">
                        {[a.line1, a.line2, a.landmark].filter(Boolean).join(', ')}
                      </p>
                      <p className="text-muted-foreground">
                        {a.city}, {a.state} {a.pincode}
                      </p>
                      <p className="text-muted-foreground tabular-nums">{formatPhone(a.phone)}</p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
