import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import type { UserStatus } from '@/features/users/api';

export function UserStatusBadge({ status }: { status: UserStatus }) {
  const { t } = useTranslation();
  return (
    <Badge variant={status === 'blocked' ? 'destructive' : 'secondary'}>
      {t(`users.status.${status}`)}
    </Badge>
  );
}
