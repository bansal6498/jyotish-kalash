import { CheckCircle2, UserX } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorState, LoadingBlock } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { AddAdminDialog, ResetPasswordDialog } from '@/features/admins/AdminDialogs';
import { useAdminAccounts, useSetAdminActive, type AdminAccount } from '@/features/admins/api';
import { useAdmin } from '@/features/auth/authContext';
import { errorMessage } from '@/lib/errors';
import { formatDateTime } from '@/lib/format';

export function AdminsPage() {
  const { t } = useTranslation();
  const accounts = useAdminAccounts();

  return (
    <>
      <PageHeader
        title={t('admins.title')}
        description={t('admins.description')}
        actions={<AddAdminDialog />}
      />
      <Card>
        <CardContent>
          {accounts.isPending ? (
            <LoadingBlock rows={3} />
          ) : accounts.isError ? (
            <ErrorState error={accounts.error} onRetry={() => void accounts.refetch()} />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('admins.columns.name')}</TableHead>
                  <TableHead>{t('admins.columns.role')}</TableHead>
                  <TableHead>{t('admins.columns.status')}</TableHead>
                  <TableHead className="hidden md:table-cell">
                    {t('admins.columns.lastLogin')}
                  </TableHead>
                  <TableHead className="text-right">{t('admins.columns.actions')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {accounts.data.map((account) => (
                  <AdminRow key={account.id} account={account} />
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function AdminRow({ account }: { account: AdminAccount }) {
  const { t } = useTranslation();
  const me = useAdmin();
  const setActive = useSetAdminActive();
  const isMe = account.id === me.id;

  const toggle = () => {
    setActive.mutate(
      { id: account.id, active: !account.isActive },
      {
        onSuccess: () =>
          toast.success(
            account.isActive
              ? t('admins.deactivated', { name: account.name })
              : t('admins.activated', { name: account.name }),
          ),
        onError: (error) => toast.error(errorMessage(t, error)),
      },
    );
  };

  return (
    <TableRow className={account.isActive ? undefined : 'text-muted-foreground'}>
      <TableCell>
        <div className="font-medium">
          {account.name}
          {isMe && <span className="ml-2 text-xs text-muted-foreground">({t('admins.you')})</span>}
        </div>
        <div className="text-xs text-muted-foreground">{account.email}</div>
      </TableCell>
      <TableCell>{t(`roles.${account.role}`)}</TableCell>
      <TableCell>
        <Badge variant={account.isActive ? 'secondary' : 'outline'}>
          {account.isActive ? t('admins.active') : t('admins.inactive')}
        </Badge>
      </TableCell>
      <TableCell className="hidden md:table-cell">{formatDateTime(account.lastLoginAt)}</TableCell>
      <TableCell>
        <div className="flex flex-wrap justify-end gap-2">
          <ResetPasswordDialog account={account} />
          {!isMe && (
            <ConfirmDialog
              trigger={
                <Button
                  variant={account.isActive ? 'destructive' : 'outline'}
                  size="sm"
                  disabled={setActive.isPending}
                >
                  {account.isActive ? <UserX /> : <CheckCircle2 />}
                  {account.isActive ? t('admins.deactivate') : t('admins.activate')}
                </Button>
              }
              title={
                account.isActive
                  ? t('admins.deactivateTitle', { name: account.name })
                  : t('admins.activateTitle', { name: account.name })
              }
              description={
                account.isActive
                  ? t('admins.deactivateDescription')
                  : t('admins.activateDescription')
              }
              confirmLabel={account.isActive ? t('admins.deactivate') : t('admins.activate')}
              destructive={account.isActive}
              onConfirm={toggle}
            />
          )}
        </div>
      </TableCell>
    </TableRow>
  );
}
