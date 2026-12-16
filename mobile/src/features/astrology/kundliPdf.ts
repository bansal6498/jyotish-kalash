import type { TFunction } from 'i18next';
import { avakahada, nakshatraLord } from '@/features/astrology/avakahada';
import { basicBirthRows, birthPanchangRows } from '@/features/astrology/birthRows';
import {
  CHART_DIAMOND,
  CHART_LAGNA_HOUSE,
  northIndianLabels,
} from '@/features/astrology/northIndianLayout';
import {
  currentChain,
  formatDegrees,
  wallDate,
  type BirthInput,
  type ChartResult,
  type DashaPeriod,
  type KundliResponse,
  type Nakshatra,
  type Panchang,
  type Planet,
  type Varga,
  type ZodiacSign,
} from '@/features/astrology/types';
import { formatDisplayDate, formatShortDate, toIsoDate } from '@/lib/dates';
import { colors } from '@/theme';

// The downloadable Kundli: one HTML document printed to an A4 PDF by expo-print. Sections, in
// order: birth details with the birth-day Panchang, Avakahada Chakra, D1 and D9 charts, planet
// positions, Chandra and Navamsha charts, Vimshottari dasha, Pratyantara dasha.

/** A4 at 72 dpi, the page size handed to expo-print. */
export const PDF_PAGE = { width: 595, height: 842 } as const;

/** "Kundli-Ravi-Sharma.pdf": letters, digits and dashes only (Hindi names keep their letters). */
export function pdfFileName(name: string): string {
  const slug = name
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `Kundli${slug ? `-${slug}` : ''}.pdf`;
}

export const escape = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export interface Row {
  label: string;
  value: string;
}

export function detailTable(title: string, rows: readonly Row[]): string {
  return `<div class="block">
  <h3>${escape(title)}</h3>
  <table class="detail">${rows
    .map((r) => `<tr><th>${escape(r.label)}</th><td>${escape(r.value)}</td></tr>`)
    .join('')}</table>
</div>`;
}

export function dataTable(
  head: readonly string[],
  rows: readonly (readonly string[])[],
  cls = '',
): string {
  return `<table class="data ${cls}"><thead><tr>${head
    .map((h) => `<th>${escape(h)}</th>`)
    .join('')}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`)
    .join('')}</tbody></table>`;
}

export function chartSvgCore(
  lagna: ZodiacSign,
  placements: { planet: Planet; sign: ZodiacSign }[],
  retrograde: Set<Planet>,
  caption: string,
  t: TFunction,
): string {
  const labels = northIndianLabels({ lagna, placements, retrograde, markAscendant: true, t });
  const fill = (kind: string) =>
    kind === 'sign' ? colors.goldText : kind === 'asc' ? colors.saffron : colors.navy;
  return `<figure class="chart">
  <svg viewBox="0 0 400 400" xmlns="http://www.w3.org/2000/svg">
    <polygon points="${CHART_DIAMOND}" fill="${colors.gold}" fill-opacity="0.06"/>
    <polygon points="${CHART_LAGNA_HOUSE}" fill="${colors.gold}" fill-opacity="0.22"/>
    <g stroke="${colors.antiqueGold}" fill="none">
      <rect x="2" y="2" width="396" height="396" rx="8" stroke-width="2"/>
      <g stroke-width="1.7">
        <line x1="2" y1="2" x2="398" y2="398"/>
        <line x1="398" y1="2" x2="2" y2="398"/>
        <polygon points="${CHART_DIAMOND}"/>
      </g>
    </g>
    ${labels
      .map(
        (l) =>
          `<text x="${String(l.x)}" y="${String(l.y)}" text-anchor="middle" font-size="${String(
            l.fontSize,
          )}" font-weight="700" fill="${fill(l.kind)}">${escape(l.text)}</text>`,
      )
      .join('')}
  </svg>
  <figcaption>${escape(caption)}</figcaption>
</figure>`;
}

function chartSvg(chart: ChartResult, varga: Varga, t: TFunction): string {
  const data = chart.vargas.find((v) => v.varga === varga);
  if (!data) return '';
  const retrograde = new Set(chart.planets.filter((p) => p.isRetrograde).map((p) => p.planet));
  return chartSvgCore(data.lagna, data.planets, retrograde, t(`kundli.chartTypes.${varga}`), t);
}

function moonChartSvg(chart: ChartResult, t: TFunction): string {
  const d1 = chart.vargas.find((v) => v.varga === 'd1');
  const moonSign = chart.planets.find((p) => p.planet === 'moon')?.sign;
  if (!d1 || !moonSign) return '';
  const retrograde = new Set(chart.planets.filter((p) => p.isRetrograde).map((p) => p.planet));
  return chartSvgCore(moonSign, d1.planets, retrograde, t('kundli.chartTypes.moon'), t);
}

export function section(title: string, body: string, cls = ''): string {
  return `<section class="${cls}"><h2>${escape(title)}</h2>${body}</section>`;
}

export interface KundliPdfInput {
  kundli: KundliResponse;
  birth: BirthInput;
  /** Panchang of the Vedic day the birth falls in (see panchangAtBirth). */
  panchang: Panchang;
  t: TFunction;
  language: string;
  now?: Date;
}

export function kundliPdfHtml({
  kundli,
  birth,
  panchang,
  t,
  language,
  now = new Date(),
}: KundliPdfInput): string {
  const { chart } = kundli;
  const date = (iso: string) => escape(formatShortDate(wallDate(iso), language));
  const sign = (s: ZodiacSign) => t(`astro.sign.${s}`);
  const planet = (p: Planet) => t(`astro.planet.${p}`);
  const nakshatraPada = (n: Nakshatra, pada: number) =>
    t('kundli.padaValue', { nakshatra: t(`astro.nakshatra.${n}`), pada });

  // 1. Birth details and the Panchang of that day
  const birthRows = basicBirthRows(t, language).map((r) => ({
    label: r.label,
    value: r.value(birth),
  }));
  const panchangRows = birthPanchangRows({ birth, chart, panchang, t, language }).map((r) => ({
    label: r.label,
    value: r.values[0] ?? '',
  }));
  const birthSection = section(
    t('kundli.tabBirth'),
    `<div class="pair">${detailTable(t('kundli.groupBasic'), birthRows)}${detailTable(
      t('kundli.groupPanchang'),
      panchangRows,
    )}</div>`,
  );

  // 2. Avakahada Chakra
  const a = avakahada(chart);
  const avakahadaRows: Row[] = [
    { label: t('kundliPdf.field.lagna'), value: sign(chart.lagna.sign) },
    { label: t('kundliPdf.field.lagnaLord'), value: planet(a.lagnaLord) },
    { label: t('kundliPdf.field.rashi'), value: sign(chart.moonSign) },
    { label: t('kundliPdf.field.rashiLord'), value: planet(a.signLord) },
    {
      label: t('kundliPdf.field.nakshatra'),
      value: nakshatraPada(chart.moonNakshatra, chart.moonPada),
    },
    { label: t('kundliPdf.field.nakshatraLord'), value: planet(a.nakshatraLord) },
    {
      label: t('kundliPdf.field.syllable'),
      value: language === 'hi' ? a.syllable.hi : a.syllable.en,
    },
    { label: t('kundliPdf.field.varna'), value: t(`astro.varnaValue.${a.varna}`) },
    { label: t('kundliPdf.field.vashya'), value: t(`astro.vashyaValue.${a.vashya}`) },
    { label: t('kundliPdf.field.yoni'), value: t(`astro.yoniValue.${a.yoni}`) },
    { label: t('kundliPdf.field.gana'), value: t(`astro.ganaValue.${a.gana}`) },
    { label: t('kundliPdf.field.nadi'), value: t(`astro.nadiValue.${a.nadi}`) },
    { label: t('kundliPdf.field.tatva'), value: t(`kundliPdf.tatva.${a.tatva}`) },
    { label: t('kundliPdf.field.yunja'), value: t(`kundliPdf.yunja.${a.yunja}`) },
    ...(a.paya ? [{ label: t('kundliPdf.field.paya'), value: t(`kundliPdf.paya.${a.paya}`) }] : []),
  ];
  const half = Math.ceil(avakahadaRows.length / 2);
  const avakahadaSection = section(
    t('kundliPdf.avakahada'),
    `<div class="pair">${detailTable('', avakahadaRows.slice(0, half))}${detailTable(
      '',
      avakahadaRows.slice(half),
    )}</div>`,
  );

  // 3. D1 and D9
  const chartsSection = section(
    t('kundliPdf.charts'),
    `<div class="charts">${chartSvg(chart, 'd1', t)}${chartSvg(chart, 'd9', t)}</div>
     <p class="note">${escape(t('kundli.retrogradeNote'))}</p>`,
    'page',
  );

  // 4. Planet positions (the ascendant first)
  const status = (p: ChartResult['planets'][number]) =>
    [p.isRetrograde && t('kundli.retrograde'), p.isCombust && t('kundli.combust')]
      .filter(Boolean)
      .join(', ') || '–';
  const planetRows: string[][] = [
    [
      `<b>${escape(t('kundli.ascendant'))}</b>`,
      escape(sign(chart.lagna.sign)),
      escape(formatDegrees(chart.lagna.degreeInSign)),
      escape(nakshatraPada(chart.lagna.nakshatra, chart.lagna.pada)),
      escape(planet(nakshatraLord(chart.lagna.nakshatra))),
      '1',
      '–',
      '–',
    ],
    ...chart.planets.map((p) => [
      `<b>${escape(planet(p.planet))}</b>`,
      escape(sign(p.sign)),
      escape(formatDegrees(p.degreeInSign)),
      escape(nakshatraPada(p.nakshatra, p.pada)),
      escape(planet(p.nakshatraLord)),
      String(p.house),
      // Rahu and Ketu have no dignity of their own in this chart.
      p.planet === 'rahu' || p.planet === 'ketu' ? '–' : escape(t(`astro.dignity.${p.dignity}`)),
      escape(status(p)),
    ]),
  ];
  const planetsSection = section(
    t('kundli.planetsTitle'),
    dataTable(
      [
        t('kundliPdf.col.planet'),
        t('kundliPdf.col.sign'),
        t('kundliPdf.col.degree'),
        t('kundliPdf.col.nakshatra'),
        t('kundliPdf.col.nakshatraLord'),
        t('kundliPdf.col.house'),
        t('kundliPdf.col.dignity'),
        t('kundliPdf.col.status'),
      ],
      planetRows,
    ),
  );

  // 5. Vimshottari dasha: mahadashas, then the antardashas of each
  const running = new Set(currentChain(chart.dasha, now));
  const years = (p: DashaPeriod) =>
    ((Date.parse(p.end) - Date.parse(p.start)) / (365.2425 * 24 * 3600 * 1000)).toFixed(1);
  const mark = (p: DashaPeriod, text: string) =>
    running.has(p) ? `<b>${text}</b> <span class="now">${escape(t('kundli.now'))}</span>` : text;
  const mahaTable = dataTable(
    [
      t('kundliPdf.col.mahadasha'),
      t('kundliPdf.col.start'),
      t('kundliPdf.col.end'),
      t('kundliPdf.col.years'),
    ],
    chart.dasha.map((p) => [mark(p, escape(planet(p.lord))), date(p.start), date(p.end), years(p)]),
  );
  const antarBoxes = chart.dasha
    .filter((maha) => maha.subPeriods.length > 0)
    .map(
      (maha) => `<div class="antar">
  <h4>${escape(t('kundli.mahadasha', { lord: planet(maha.lord) }))}</h4>
  <table>${maha.subPeriods
    .map(
      (antar) =>
        `<tr class="${running.has(antar) ? 'current' : ''}"><td>${escape(
          t('kundli.pairName', {
            maha: t(`astro.planetShort.${maha.lord}`),
            antar: t(`astro.planetShort.${antar.lord}`),
          }),
        )}</td><td>${date(antar.start)}</td><td>${date(antar.end)}</td></tr>`,
    )
    .join('')}</table>
</div>`,
    )
    .join('');
  const dashaSection = section(
    t('kundli.dashaTitle'),
    `${mahaTable}${
      antarBoxes
        ? `<h3 class="sub">${escape(t('kundliPdf.antarTable'))}</h3><div class="antars">${antarBoxes}</div>`
        : ''
    }`,
    'page',
  );

  // 6. Chandra (Moon) and Navamsha charts
  const chandraSection = section(
    t('kundliPdf.chandraCharts'),
    `<div class="charts">${moonChartSvg(chart, t)}${chartSvg(chart, 'd9', t)}</div>`,
    'page',
  );

  // 7. Pratyantara dasha: sub-sub-periods of the running mahadasha's antardashas
  const runningMaha = chart.dasha.find(
    (p) => Date.parse(p.start) <= now.getTime() && now.getTime() < Date.parse(p.end),
  );
  const pratyantarBoxes =
    runningMaha?.subPeriods
      .filter((antar) => antar.subPeriods.length > 0)
      .map(
        (antar) => `<div class="antar">
  <h4>${escape(t('kundli.pairName', { maha: t(`astro.planetShort.${runningMaha.lord}`), antar: t(`astro.planetShort.${antar.lord}`) }))}</h4>
  <table>${antar.subPeriods
    .map(
      (prat) =>
        `<tr class="${running.has(prat) ? 'current' : ''}"><td>${escape(
          planet(prat.lord),
        )}</td><td>${date(prat.start)}</td><td>${date(prat.end)}</td></tr>`,
    )
    .join('')}</table>
</div>`,
      )
      .join('') ?? '';
  const pratyantarSection = pratyantarBoxes
    ? section(
        t('kundliPdf.pratyantarTitle'),
        `<div class="antars">${pratyantarBoxes}</div>`,
        'page',
      )
    : '';

  const notes = [
    chart.timeUnknown ? t('kundli.timeUnknown') : null,
    kundli.isStale ? t('kundli.stale') : null,
  ].filter((n): n is string => n !== null);

  return `<!DOCTYPE html>
<html lang="${language === 'hi' ? 'hi' : 'en'}">
<head>
<meta charset="utf-8"/>
<title>${escape(`${t('kundliPdf.reportTitle')} – ${kundli.name}`)}</title>
<style>${STYLES}</style>
</head>
<body>
<header class="cover">
  <div>
    <div class="brand">${escape(t('common.appName'))}</div>
    <h1>${escape(t('kundliPdf.reportTitle'))}</h1>
  </div>
  <div class="who">
    <div class="name">${escape(kundli.name)}</div>
    <div>${escape(t('kundliPdf.preparedOn', { date: formatDisplayDate(toIsoDate(now), language) }))}</div>
  </div>
</header>
${notes.map((n) => `<p class="warn">${escape(n)}</p>`).join('')}
${birthSection}
${avakahadaSection}
${chartsSection}
${planetsSection}
${chandraSection}
${dashaSection}
${pratyantarSection}
<footer>${escape(t('kundliPdf.footer'))} · ${escape(t('common.appName'))}</footer>
</body>
</html>`;
}

export const STYLES = `
@page { size: A4; margin: 14mm 12mm; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body {
  margin: 0;
  font-family: 'Noto Sans', 'Noto Sans Devanagari', Roboto, sans-serif;
  font-size: 9.5px;
  line-height: 1.35;
  color: ${colors.ink};
}
h1, h2, h3, h4 { font-family: 'Noto Serif', 'Noto Serif Devanagari', Georgia, serif; margin: 0; font-weight: 700; }
.cover {
  display: flex; justify-content: space-between; align-items: flex-end;
  background: ${colors.navy}; color: ${colors.ivory};
  border-radius: 12px; padding: 14px 18px; margin-bottom: 12px;
  border-bottom: 3px solid ${colors.gold};
}
.brand { color: ${colors.gold}; font-size: 9px; letter-spacing: 2px; text-transform: uppercase; font-weight: 700; }
.cover h1 { font-size: 22px; color: ${colors.ivory}; margin-top: 2px; }
.who { text-align: right; color: ${colors.lavender}; }
.who .name { font-size: 14px; font-weight: 700; color: ${colors.ivory}; }
section { margin-bottom: 14px; }
section.page { break-before: page; page-break-before: always; }
/* Short sections stay whole, so a heading never ends a page alone. */
section:not(.page) { break-inside: avoid; page-break-inside: avoid; }
h2 { break-after: avoid; page-break-after: avoid; }
h2 {
  font-size: 14px; color: ${colors.navy};
  border-bottom: 1.5px solid ${colors.gold}; padding-bottom: 3px; margin-bottom: 8px;
}
h3 { font-size: 10px; color: ${colors.goldDeep}; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 4px; font-family: inherit; }
h3:empty { display: none; }
/* Letter-spacing breaks up Devanagari conjuncts. */
html[lang='hi'] .brand, html[lang='hi'] h3 { letter-spacing: 0; }
h3.sub { margin: 12px 0 6px; }
.pair { display: flex; gap: 10px; align-items: flex-start; }
.pair > .block { flex: 1; min-width: 0; }
.block, table, .antar, figure { break-inside: avoid; page-break-inside: avoid; }
table { width: 100%; border-collapse: collapse; }
table.detail { border: 1px solid ${colors.cardBorder}; }
table.detail th, table.detail td { padding: 4px 7px; text-align: left; vertical-align: top; border-bottom: 1px solid ${colors.rowDivider}; }
table.detail th { width: 44%; font-weight: 500; color: ${colors.inkMuted}; }
table.detail td { font-weight: 700; }
table.detail tr:nth-child(even) { background: ${colors.rowStripe}; }
table.data { border: 1px solid ${colors.cardBorder}; }
table.data th { background: ${colors.navy}; color: ${colors.gold}; text-align: left; padding: 5px 6px; font-weight: 700; }
table.data td { padding: 4px 6px; border-bottom: 1px solid ${colors.rowDivider}; vertical-align: top; }
table.data tbody tr:nth-child(even) { background: ${colors.rowStripe}; }
.now { background: ${colors.navy}; color: ${colors.gold}; border-radius: 6px; padding: 0 5px; font-size: 8px; font-weight: 700; }
.charts { display: flex; gap: 14px; justify-content: space-between; }
figure.chart { flex: 1; margin: 0; text-align: center; }
figure.chart svg { width: 100%; height: auto; font-family: 'Noto Sans', 'Noto Sans Devanagari', sans-serif; }
figcaption { margin-top: 4px; font-weight: 700; color: ${colors.goldDeep}; font-size: 10.5px; }
.note { color: ${colors.inkMuted}; font-size: 8.5px; margin: 6px 0 0; }
.antars { display: flex; flex-wrap: wrap; gap: 8px; }
.antar { width: calc((100% - 16px) / 3); border: 1px solid ${colors.cardBorder}; border-radius: 6px; overflow: hidden; }
.antar h4 { background: ${colors.goldWash}; color: ${colors.navy}; font-size: 9.5px; padding: 4px 6px; }
.antar td { padding: 2px 6px; font-size: 8.5px; border-top: 1px solid ${colors.rowDivider}; }
.antar tr.current td { background: ${colors.navy}; color: ${colors.ivory}; font-weight: 700; }
.warn { background: ${colors.goldWash}; border-left: 3px solid ${colors.gold}; padding: 6px 8px; margin: 0 0 10px; }
footer { margin-top: 16px; text-align: center; color: ${colors.inkMuted}; font-size: 8px; border-top: 1px solid ${colors.cardBorder}; padding-top: 6px; }
`;
