import { ChevronDown, ChevronRight, X } from 'lucide-react';
import { Fragment, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { Field } from '@/components/common/Field';
import { Pagination } from '@/components/common/Pagination';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState, ErrorState, LoadingBlock } from '@/components/common/states';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  AUDIT_PAGE_SIZE,
  useAuditFilterOptions,
  useAuditLog,
  type AuditEntry,
  type AuditFilters,
} from '@/features/audit/api';
import { formatDateTime } from '@/lib/format';

const ALL = '__all__';
const FILTER_KEYS = ['action', 'entityType', 'fromDate', 'toDate'] as const;

export function AuditPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const filters: AuditFilters = {
    action: params.get('action') ?? '',
    entityType: params.get('entityType') ?? '',
    fromDate: params.get('fromDate') ?? '',
    toDate: params.get('toDate') ?? '',
    page: Math.max(1, Number(params.get('page')) || 1),
  };
  const log = useAuditLog(filters);
  const options = useAuditFilterOptions();
  const hasFilters = FILTER_KEYS.some((key) => filters[key] !== '');

  const setFilter = (key: (typeof FILTER_KEYS)[number] | 'page', value: string) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value) next.set(key, value);
      else next.delete(key);
      if (key !== 'page') next.delete('page');
      return next;
    });
  };

  return (
    <>
      <PageHeader title={t('audit.title')} description={t('audit.description')} />
      <Card>
        <CardContent>
          <div className="mb-4 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_auto_auto_auto]">
            <Field id="audit-action" label={t('audit.columns.action')}>
              <Select
                value={filters.action || ALL}
                onValueChange={(value) => {
                  setFilter('action', value === ALL ? '' : value);
                }}
              >
                <SelectTrigger id="audit-action" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t('audit.allActions')}</SelectItem>
                  {options.data?.actions.map((action) => (
                    <SelectItem key={action} value={action}>
                      {action}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id="audit-entity" label={t('audit.columns.entity')}>
              <Select
                value={filters.entityType || ALL}
                onValueChange={(value) => {
                  setFilter('entityType', value === ALL ? '' : value);
                }}
              >
                <SelectTrigger id="audit-entity" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>{t('audit.allEntities')}</SelectItem>
                  {options.data?.entityTypes.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field id="audit-from" label={t('audit.from')}>
              <Input
                id="audit-from"
                type="date"
                value={filters.fromDate}
                max={filters.toDate || undefined}
                onChange={(e) => {
                  setFilter('fromDate', e.target.value);
                }}
              />
            </Field>
            <Field id="audit-to" label={t('audit.to')}>
              <Input
                id="audit-to"
                type="date"
                value={filters.toDate}
                min={filters.fromDate || undefined}
                onChange={(e) => {
                  setFilter('toDate', e.target.value);
                }}
              />
            </Field>
            <Button
              variant="ghost"
              disabled={!hasFilters}
              onClick={() => {
                setParams(new URLSearchParams());
              }}
            >
              <X />
              {t('audit.clear')}
            </Button>
          </div>

          {log.isPending ? (
            <LoadingBlock rows={8} />
          ) : log.isError ? (
            <ErrorState error={log.error} onRetry={() => void log.refetch()} />
          ) : log.data.items.length === 0 ? (
            <EmptyState>{t('audit.empty')}</EmptyState>
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-8" />
                    <TableHead>{t('audit.columns.time')}</TableHead>
                    <TableHead>{t('audit.columns.actor')}</TableHead>
                    <TableHead>{t('audit.columns.action')}</TableHead>
                    <TableHead className="hidden md:table-cell">
                      {t('audit.columns.entity')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {log.data.items.map((entry) => (
                    <AuditRow key={entry.id} entry={entry} />
                  ))}
                </TableBody>
              </Table>
              <Pagination
                page={filters.page}
                pageSize={AUDIT_PAGE_SIZE}
                totalCount={log.data.totalCount}
                onPageChange={(page) => {
                  setFilter('page', String(page));
                }}
              />
            </>
          )}
        </CardContent>
      </Card>
    </>
  );
}

function prettyJson(json: string): string {
  try {
    return JSON.stringify(JSON.parse(json), null, 2);
  } catch {
    return json;
  }
}

function AuditRow({ entry }: { entry: AuditEntry }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const expandable = entry.dataJson !== null || entry.entityId !== null;
  const actor =
    entry.actorName ??
    (entry.actorType === 'system' ? t('audit.system') : t(`audit.actor.${entry.actorType}`));

  return (
    <Fragment>
      <TableRow>
        <TableCell>
          {expandable && (
            <Button
              variant="ghost"
              size="icon-xs"
              aria-expanded={open}
              aria-label={open ? t('audit.hideDetails') : t('audit.showDetails')}
              onClick={() => {
                setOpen((v) => !v);
              }}
            >
              {open ? <ChevronDown /> : <ChevronRight />}
            </Button>
          )}
        </TableCell>
        <TableCell className="whitespace-nowrap tabular-nums">
          {formatDateTime(entry.createdAt)}
        </TableCell>
        <TableCell>{actor}</TableCell>
        <TableCell>
          <code className="rounded bg-muted px-1.5 py-0.5 text-xs">{entry.action}</code>
        </TableCell>
        <TableCell className="hidden md:table-cell">{entry.entityType}</TableCell>
      </TableRow>
      {open && (
        <TableRow className="hover:bg-transparent">
          <TableCell />
          <TableCell colSpan={4} className="whitespace-normal">
            <dl className="grid gap-2 py-1 text-xs">
              {entry.entityId && (
                <div>
                  <dt className="text-muted-foreground">{t('audit.entityId')}</dt>
                  <dd className="font-mono break-all">{entry.entityId}</dd>
                </div>
              )}
              {entry.dataJson && (
                <div>
                  <dt className="text-muted-foreground">{t('audit.details')}</dt>
                  <dd>
                    <pre className="max-h-80 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs">
                      {prettyJson(entry.dataJson)}
                    </pre>
                  </dd>
                </div>
              )}
            </dl>
          </TableCell>
        </TableRow>
      )}
    </Fragment>
  );
}
