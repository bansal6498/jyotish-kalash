import type { TFunction } from 'i18next';
import { basicBirthRows } from '@/features/astrology/birthRows';
import { kootaValueLabel } from '@/features/astrology/labels';
import { STYLES, chartSvgCore, dataTable, escape, section } from '@/features/astrology/kundliPdf';
import {
  manglikStatus,
  manglikStatusKey,
  type BirthInput,
  type ChartResult,
  type MatchReport,
} from '@/features/astrology/types';
import { formatDisplayDate, formatShortDate, toIsoDate } from '@/lib/dates';
import { colors } from '@/theme';

// The downloadable match report: one HTML document printed to an A4 PDF. Sections follow the
// screen's tabs: Ashtakoota (points, doshas, Manglik), Chart (D1 of both), Birth details.

/** "Match-Ravi-and-Sita.pdf": letters, digits and dashes only (Hindi names keep their letters). */
export function matchPdfFileName(boy: string, girl: string): string {
  const slug = `${boy} ${girl}`
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `Match${slug ? `-${slug}` : ''}.pdf`;
}

export interface MatchPdfInput {
  report: MatchReport;
  /** Charts of the boy and the girl; missing when the report has no birth details. */
  charts: { boy: ChartResult; girl: ChartResult } | null;
  t: TFunction;
  language: string;
  now?: Date;
}

function d1Figure(chart: ChartResult, caption: string, t: TFunction): string {
  const d1 = chart.vargas.find((v) => v.varga === 'd1');
  if (!d1) return '';
  const retrograde = new Set(chart.planets.filter((p) => p.isRetrograde).map((p) => p.planet));
  return chartSvgCore(d1.lagna, d1.planets, retrograde, caption, t);
}

export function matchPdfHtml({
  report,
  charts,
  t,
  language,
  now = new Date(),
}: MatchPdfInput): string {
  const { result } = report;
  const boyLabel = t('matching.boy');
  const girlLabel = t('matching.girl');
  const verdict = t(`matching.verdict.${result.verdict}`);
  const score = t('matching.score', { total: result.total, max: result.max });

  // 1. Ashtakoota: the 8 kootas, then doshas and Manglik
  const kootaRows = result.kootas.map((k, i) => [
    String(i + 1),
    `<b>${escape(t(`astro.koota.${k.koota}`))}</b><br/><span class="muted">${escape(
      t(`astro.kootaMeaning.${k.koota}`),
    )}</span>`,
    escape(kootaValueLabel(t, k.koota, k.boyValue)),
    escape(kootaValueLabel(t, k.koota, k.girlValue)),
    `<b>${escape(t('matching.pointsValue', { obtained: k.obtained, max: k.max }))}</b>`,
  ]);
  const kootaTable = dataTable(
    ['#', t('matching.koota'), boyLabel, girlLabel, t('matching.points')],
    [
      ...kootaRows,
      [
        '',
        `<b>${escape(t('matching.gunas'))}</b>`,
        '',
        '',
        `<b>${escape(t('matching.pointsValue', { obtained: result.total, max: result.max }))}</b>`,
      ],
    ],
    'koota',
  );

  const isCancelled = (dosha: 'nadi' | 'bhakoot') =>
    result.cancellations.some((c) => c.dosha === dosha);
  const doshaStatus = (present: boolean, cancelled: boolean) =>
    t(
      !present
        ? 'matching.doshaAbsent'
        : cancelled
          ? 'matching.doshaCancelled'
          : 'matching.doshaPresent',
    );
  const doshaRows = [
    [
      escape(t('matching.nadiLabel')),
      `<b>${escape(doshaStatus(result.nadiDosha, isCancelled('nadi')))}</b>`,
      result.nadiDosha ? escape(t('matching.nadiDosha')) : '',
    ],
    [
      escape(t('matching.bhakootLabel')),
      `<b>${escape(doshaStatus(result.bhakootDosha, isCancelled('bhakoot')))}</b>`,
      result.bhakootDosha ? escape(t('matching.bhakootDosha')) : '',
    ],
  ];
  const cancellations = result.cancellations
    .map(
      (c) =>
        `<p class="note">${escape(
          t('matching.cancelled', { rule: t(`matching.rule.${c.rule}`) }),
        )}</p>`,
    )
    .join('');
  const doshaBlock = `<div class="block"><h3>${escape(t('matching.doshas'))}</h3>${dataTable(
    ['', '', ''],
    doshaRows,
    'plain',
  )}${cancellations}<p class="note">${escape(t('matching.scoreNote'))}</p></div>`;

  const { boy, girl } = result;
  const manglikSummary =
    boy.manglik.isManglik && girl.manglik.isManglik
      ? t('matching.manglikBoth')
      : result.manglikMismatch
        ? t('matching.manglikMismatch')
        : t('matching.manglikNone');
  const manglikBlock = `<div class="block"><h3>${escape(t('matching.manglikTitle'))}</h3>
  <p class="lead">${escape(manglikSummary)}</p>${dataTable(
    ['', ''],
    [
      [
        escape(`${boy.name} (${boyLabel})`),
        `<b>${escape(t(manglikStatusKey[manglikStatus(boy.manglik)]))}</b>`,
      ],
      [
        escape(`${girl.name} (${girlLabel})`),
        `<b>${escape(t(manglikStatusKey[manglikStatus(girl.manglik)]))}</b>`,
      ],
    ],
    'plain',
  )}</div>`;

  const ashtakoota = section(
    t('matching.kootaTable'),
    `<p class="lead">${escape(
      t('matching.breakdownSub', { count: result.kootas.length, max: result.max }),
    )}</p>${kootaTable}<div class="pair">${doshaBlock}${manglikBlock}</div>`,
  );

  // 2. Chart: Lagna chart (D1) of both
  const chartSection =
    charts && report.boy && report.girl
      ? section(
          t('matching.chart'),
          `<div class="charts">${d1Figure(
            charts.boy,
            `${boyLabel}: ${t('matching.chartTitle', { name: report.boy.name })}`,
            t,
          )}${d1Figure(
            charts.girl,
            `${girlLabel}: ${t('matching.chartTitle', { name: report.girl.name })}`,
            t,
          )}</div><p class="note">${escape(t('kundli.retrogradeNote'))}</p>`,
        )
      : '';

  // 3. Birth details: entered details, then the calculated facts, one column per person
  const birthSection =
    report.boy && report.girl
      ? birthDetailsSection(report.boy, report.girl, report, t, language)
      : '';

  return `<!DOCTYPE html>
<html lang="${language === 'hi' ? 'hi' : 'en'}">
<head>
<meta charset="utf-8"/>
<title>${escape(`${t('matchPdf.reportTitle')} – ${boy.name} & ${girl.name}`)}</title>
<style>${STYLES}${EXTRA_STYLES}</style>
</head>
<body>
<header class="cover">
  <div>
    <div class="brand">${escape(t('common.appName'))}</div>
    <h1>${escape(t('matchPdf.reportTitle'))}</h1>
  </div>
  <div class="who">
    <div class="name">${escape(t('matching.listItem', { boy: boy.name, girl: girl.name }))}</div>
    <div>${escape(
      t('matching.matchedOn', {
        date: formatShortDate(report.createdAt.slice(0, 10), language),
      }),
    )}</div>
    <div>${escape(t('kundliPdf.preparedOn', { date: formatDisplayDate(toIsoDate(now), language) }))}</div>
  </div>
</header>
<div class="verdict">
  <span class="score">${escape(score)}</span>
  <span>${escape(t('matching.gunas'))}</span>
  <span class="tag">${escape(verdict)}</span>
</div>
${ashtakoota}
${chartSection}
${birthSection}
<footer>${escape(t('matchPdf.footer'))} · ${escape(t('common.appName'))}</footer>
</body>
</html>`;
}

function birthDetailsSection(
  boy: BirthInput,
  girl: BirthInput,
  report: MatchReport,
  t: TFunction,
  language: string,
): string {
  const { result } = report;
  const head = ['', t('matching.boy'), t('matching.girl')];
  const basic = basicBirthRows(t, language).map((r) => [
    escape(r.label),
    `<b>${escape(r.value(boy))}</b>`,
    `<b>${escape(r.value(girl))}</b>`,
  ]);
  const person = (p: typeof result.boy) => [
    escape(t(`astro.sign.${p.moonSign}`)),
    escape(t('kundli.padaValue', { nakshatra: t(`astro.nakshatra.${p.nakshatra}`), pada: p.pada })),
    escape(t(manglikStatusKey[manglikStatus(p.manglik)])),
  ];
  const b = person(result.boy);
  const g = person(result.girl);
  const labels = [t('kundli.moonSign'), t('kundli.nakshatra'), t('kundli.manglik')];
  const astro = labels.map((label, i) => [
    escape(label),
    `<b>${b[i] ?? ''}</b>`,
    `<b>${g[i] ?? ''}</b>`,
  ]);
  const block = (title: string, rows: string[][]) =>
    `<div class="block"><h3>${escape(title)}</h3>${dataTable(head, rows, 'plain labels')}</div>`;
  return section(
    t('matching.birthDetails'),
    block(t('kundli.groupBasic'), basic) + block(t('kundli.groupChart'), astro),
  );
}

const EXTRA_STYLES = `
.muted { color: ${colors.inkMuted}; font-size: 8.5px; }
.lead { margin: 0 0 6px; font-size: 10px; }
.verdict { display: flex; align-items: baseline; gap: 8px; margin-bottom: 12px; font-size: 11px; }
.verdict .score { font-family: 'Noto Serif', Georgia, serif; font-size: 20px; font-weight: 700; color: ${colors.navy}; }
.verdict .tag { background: ${colors.goldWash}; border: 1px solid ${colors.gold}; border-radius: 10px; padding: 1px 9px; font-weight: 700; color: ${colors.goldDeep}; }
table.koota td:first-child { width: 22px; font-weight: 700; color: ${colors.goldDeep}; }
table.plain thead { display: none; }
table.plain.labels thead { display: table-header-group; }
table.plain.labels td:first-child { color: ${colors.inkMuted}; width: 34%; }
.block { margin-bottom: 10px; }
`;
