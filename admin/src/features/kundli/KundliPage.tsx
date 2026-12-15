import { AlertTriangle, ArrowLeft } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router';
import { PageHeader } from '@/components/common/PageHeader';
import { ErrorState, LoadingBlock } from '@/components/common/states';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import { useUserKundli } from '@/features/kundli/api';
import { NorthIndianChart } from '@/features/kundli/NorthIndianChart';
import {
  currentChain,
  type DashaPeriod,
  type KundliResponse,
  type Planet,
  type Varga,
} from '@/features/kundli/types';
import { useUser, type BirthProfile } from '@/features/users/api';
import { formatDate, formatDateTime, formatLocalDate } from '@/lib/format';
import { cn } from '@/lib/utils';

export function KundliPage() {
  const { t } = useTranslation();
  const { id = '', profileId = '' } = useParams();
  const location = useLocation();
  const kundli = useUserKundli(id, profileId);
  const user = useUser(id);
  const profile = user.data?.birthProfiles.find((p) => p.id === profileId);
  // Opened from a booking: go back to that consultations view (drawer included), not the user.
  const state = location.state as { backTo?: unknown } | null;
  const backTo =
    typeof state?.backTo === 'string' && state.backTo.startsWith('/consultations')
      ? state.backTo
      : null;

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
        <Link to={backTo ?? `/users/${id}`}>
          <ArrowLeft />
          {backTo ? t('kundli.backToConsultations') : t('kundli.back')}
        </Link>
      </Button>
      {kundli.isPending ? (
        <LoadingBlock rows={8} />
      ) : kundli.isError ? (
        <ErrorState error={kundli.error} onRetry={() => void kundli.refetch()} />
      ) : (
        <KundliView kundli={kundli.data} profile={profile} />
      )}
    </>
  );
}

function Detail({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-sm">{children}</dd>
    </div>
  );
}

/** 12.3456 → 12°20′ */
function dms(degrees: number) {
  const whole = Math.floor(degrees);
  const minutes = Math.floor((degrees - whole) * 60);
  return `${String(whole)}°${String(minutes).padStart(2, '0')}′`;
}

function KundliView({
  kundli,
  profile,
}: {
  kundli: KundliResponse;
  profile: BirthProfile | undefined;
}) {
  const { t } = useTranslation();
  const { chart, settings } = kundli;
  const [varga, setVarga] = useState<Varga>('d1');
  const shown = chart.vargas.find((v) => v.varga === varga) ?? chart.vargas[0];
  const navamsha = chart.vargas.find((v) => v.varga === 'd9');
  const retrograde = new Set<Planet>(
    chart.planets.filter((p) => p.isRetrograde).map((p) => p.planet),
  );
  const nakshatra = (n: string, pada: number) =>
    t('kundli.padaValue', {
      nakshatra: t(`astro.nakshatra.${n}` as 'astro.nakshatra.ashwini'),
      pada,
    });

  return (
    <>
      <PageHeader
        title={t('kundli.title', { name: kundli.name })}
        description={t('kundli.settings', {
          provider: kundli.provider,
          ayanamsa: settings.ayanamsa,
          node: settings.nodeType,
          years: settings.dasaYearConvention,
        })}
      />

      {(chart.timeUnknown || kundli.isStale) && (
        <div className="mb-4 flex flex-col gap-2">
          {[chart.timeUnknown && 'kundli.timeUnknown', kundli.isStale && 'kundli.stale']
            .filter((k): k is 'kundli.timeUnknown' | 'kundli.stale' => Boolean(k))
            .map((key) => (
              <p
                key={key}
                role="status"
                className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm"
              >
                <AlertTriangle className="size-4 shrink-0 text-amber-600" />
                {t(key)}
              </p>
            ))}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{kundli.name}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
              {profile && (
                <>
                  <Detail label={t('kundli.dateOfBirth')}>
                    {formatLocalDate(profile.birthDate)}
                  </Detail>
                  <Detail label={t('kundli.timeOfBirth')}>
                    {profile.timeUnknown || !profile.birthTime
                      ? t('users.timeUnknown')
                      : profile.birthTime.slice(0, 5)}
                  </Detail>
                  <Detail label={t('kundli.placeOfBirth')}>
                    {profile.placeName}
                    <span className="block text-xs text-muted-foreground">
                      {profile.latitude.toFixed(4)}, {profile.longitude.toFixed(4)} ·{' '}
                      {profile.timeZoneId}
                    </span>
                  </Detail>
                </>
              )}
              <Detail label={t('kundli.lagna')}>
                {t(`astro.sign.${chart.lagna.sign}`)} {dms(chart.lagna.degreeInSign)}
              </Detail>
              <Detail label={t('kundli.moonSign')}>{t(`astro.sign.${chart.moonSign}`)}</Detail>
              <Detail label={t('kundli.nakshatra')}>
                {nakshatra(chart.moonNakshatra, chart.moonPada)}
              </Detail>
              <Detail label={t('kundli.manglik')}>
                <span className="flex flex-col gap-0.5">
                  <span>
                    <Badge variant={chart.manglik.isManglik ? 'destructive' : 'secondary'}>
                      {chart.manglik.isManglik
                        ? t('kundli.yes')
                        : chart.manglik.isAnshikMangal
                          ? t('kundli.anshikMangal')
                          : t('kundli.no')}
                    </Badge>
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {t('kundli.manglikDetail', {
                      lagna: chart.manglik.marsHouseFromLagna,
                      moon: chart.manglik.marsHouseFromMoon,
                    })}
                  </span>
                  {chart.manglik.providerScore !== null && (
                    <span className="text-xs text-muted-foreground">
                      {t('kundli.providerScore', { score: chart.manglik.providerScore })}
                    </span>
                  )}
                </span>
              </Detail>
              <Detail label={t('kundli.calculatedAt')}>
                {formatDateTime(kundli.calculatedAt)}
              </Detail>
            </dl>
          </CardContent>
        </Card>

        <Card className="xl:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle>{t('kundli.charts')}</CardTitle>
            <Select
              value={varga}
              onValueChange={(value) => {
                setVarga(value as Varga);
              }}
            >
              <SelectTrigger className="w-48" aria-label={t('kundli.charts')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {chart.vargas.map((v) => (
                  <SelectItem key={v.varga} value={v.varga}>
                    {t(`astro.varga.${v.varga}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardHeader>
          <CardContent className="grid gap-6 md:grid-cols-2">
            {shown && (
              <figure className="flex flex-col items-center gap-2">
                <NorthIndianChart
                  lagna={shown.lagna}
                  placements={shown.planets}
                  retrograde={retrograde}
                  label={t('kundli.chartAria', { varga: t(`astro.varga.${shown.varga}`) })}
                />
                <figcaption className="text-sm text-muted-foreground">
                  {t(`astro.varga.${shown.varga}`)}
                </figcaption>
              </figure>
            )}
            {navamsha && varga !== 'd9' && (
              <figure className="flex flex-col items-center gap-2">
                <NorthIndianChart
                  lagna={navamsha.lagna}
                  placements={navamsha.planets}
                  retrograde={retrograde}
                  label={t('kundli.chartAria', { varga: t('astro.varga.d9') })}
                />
                <figcaption className="text-sm text-muted-foreground">
                  {t('astro.varga.d9')}
                </figcaption>
              </figure>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader>
            <CardTitle>{t('kundli.planets')}</CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('kundli.planet')}</TableHead>
                  <TableHead>{t('kundli.sign')}</TableHead>
                  <TableHead className="text-right">{t('kundli.degree')}</TableHead>
                  <TableHead className="text-right">{t('kundli.house')}</TableHead>
                  <TableHead>{t('kundli.nakshatra')}</TableHead>
                  <TableHead>{t('kundli.dignity')}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {chart.planets.map((p) => (
                  <TableRow key={p.planet}>
                    <TableCell className="font-medium">
                      {t(`astro.planet.${p.planet}`)}
                      {p.isRetrograde && (
                        <span className="ml-1 text-muted-foreground" title={t('kundli.retrograde')}>
                          {t('astro.retrogradeShort')}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{t(`astro.sign.${p.sign}`)}</TableCell>
                    <TableCell className="text-right tabular-nums">{dms(p.degreeInSign)}</TableCell>
                    <TableCell className="text-right tabular-nums">{p.house}</TableCell>
                    <TableCell>{nakshatra(p.nakshatra, p.pada)}</TableCell>
                    <TableCell>{t(`astro.dignity.${p.dignity}`)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        <DashaCard periods={chart.dasha} />
      </div>
    </>
  );
}

function DashaCard({ periods }: { periods: DashaPeriod[] }) {
  const { t } = useTranslation();
  const chain = currentChain(periods);
  const [selected, setSelected] = useState(chain[0]?.start ?? periods[0]?.start ?? '');
  const maha = periods.find((p) => p.start === selected);
  const range = (p: DashaPeriod) =>
    t('kundli.periodRange', { from: formatDate(p.start), to: formatDate(p.end) });

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('kundli.dasha')}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <section>
          <h3 className="mb-2 text-xs font-medium text-muted-foreground">
            {t('kundli.mahadasha')}
          </h3>
          <ul className="flex flex-col gap-1">
            {periods.map((p) => {
              const current = chain.includes(p);
              return (
                <li key={p.start}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(p.start);
                    }}
                    aria-pressed={p.start === selected}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-sm hover:bg-muted',
                      p.start === selected && 'bg-muted',
                    )}
                  >
                    <span className="flex items-center gap-2 font-medium">
                      {t(`astro.planet.${p.lord}`)}
                      {current && <Badge>{t('kundli.current')}</Badge>}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">{range(p)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
        {maha && maha.subPeriods.length > 0 && (
          <section>
            <h3 className="mb-2 text-xs font-medium text-muted-foreground">
              {t('kundli.antardasha', { lord: t(`astro.planet.${maha.lord}`) })}
            </h3>
            <ul className="flex flex-col gap-1">
              {maha.subPeriods.map((a) => {
                const current = chain.includes(a);
                const pratyantar = current ? chain[2] : undefined;
                return (
                  <li
                    key={a.start}
                    className={cn('rounded-md px-2 py-1 text-sm', current && 'bg-primary/10')}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2">
                        {t(`astro.planet.${a.lord}`)}
                        {current && <Badge variant="secondary">{t('kundli.current')}</Badge>}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">{range(a)}</span>
                    </div>
                    {pratyantar && (
                      <p className="mt-1 text-xs text-muted-foreground">
                        {t(`astro.planet.${pratyantar.lord}`)} · {range(pratyantar)}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </CardContent>
    </Card>
  );
}
