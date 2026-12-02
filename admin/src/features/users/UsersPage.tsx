import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { Pagination } from '@/components/common/Pagination';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { UserStatusBadge } from '@/features/users/UserStatusBadge';
import { USERS_PAGE_SIZE, useUsers } from '@/features/users/api';
import { formatDateTime, formatPhone } from '@/lib/format';
import { useDebouncedValue } from '@/lib/useDebouncedValue';

export function UsersPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get('page')) || 1);
  const [search, setSearch] = useState(params.get('q') ?? '');
  const debounced = useDebouncedValue(search.trim());

  // Keep the search in the URL (shareable, survives back/forward); a new search starts at page 1.
  useEffect(() => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if ((current.get('q') ?? '') === debounced) return current;
        if (debounced) next.set('q', debounced);
        else next.delete('q');
        next.delete('page');
        return next;
      },
      { replace: true },
    );
  }, [debounced, setParams]);

  const users = useUsers(params.get('q') ?? '', page);

  const goToPage = (next: number) => {
    setParams((current) => {
      const updated = new URLSearchParams(current);
      updated.set('page', String(next));
      return updated;
    });
  };

  return (
    <>
      <PageHeader title={t('users.title')} description={t('users.description')} />
      <Card>
        <CardContent>
          <div className="relative mb-4 max-w-sm">
            <Search className="absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
              }}
              placeholder={t('users.searchPlaceholder')}
              aria-label={t('users.searchPlaceholder')}
              className="pl-8"
              maxLength={100}
            />
          </div>

          {users.isPending ? (
            <LoadingBlock rows={6} />
          ) : users.isError ? (
            <ErrorState error={users.error} onRetry={() => void users.refetch()} />
          ) : users.data.items.length === 0 ? (
            <EmptyState>{debounced ? t('users.noResults') : t('users.empty')}</EmptyState>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('users.columns.name')}</TableHead>
                    <TableHead>{t('users.columns.phone')}</TableHead>
                    <TableHead>{t('users.columns.status')}</TableHead>
                    <TableHead className="hidden md:table-cell">
                      {t('users.columns.joined')}
                    </TableHead>
                    <TableHead className="hidden md:table-cell">
                      {t('users.columns.lastLogin')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.data.items.map((user) => (
                    <TableRow
                      key={user.id}
                      className="cursor-pointer"
                      onClick={() => void navigate(`/users/${user.id}`)}
                    >
                      <TableCell className="font-medium">
                        <Link
                          to={`/users/${user.id}`}
                          className="hover:underline"
                          onClick={(e) => {
                            e.stopPropagation();
                          }}
                        >
                          {user.name ?? t('users.noName')}
                        </Link>
                      </TableCell>
                      <TableCell className="tabular-nums">
                        {formatPhone(user.phoneNumber)}
                      </TableCell>
                      <TableCell>
                        <UserStatusBadge status={user.status} />
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {formatDateTime(user.createdAt)}
                      </TableCell>
                      <TableCell className="hidden md:table-cell">
                        {formatDateTime(user.lastLoginAt)}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Pagination
                page={page}
                pageSize={USERS_PAGE_SIZE}
                totalCount={users.data.totalCount}
                onPageChange={goToPage}
              />
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}
