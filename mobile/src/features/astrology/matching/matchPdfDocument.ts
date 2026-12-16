import type { QueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { birthChartQuery } from '@/features/astrology/api';
import { matchPdfHtml } from '@/features/astrology/matching/matchPdf';
import type { MatchReport } from '@/features/astrology/types';

/** Loads both charts (cached after the Chart tab) and returns the report's HTML (native and web). */
export async function buildMatchPdfHtml(
  queryClient: QueryClient,
  report: MatchReport,
  t: TFunction,
  language: string,
): Promise<string> {
  // Matches cached before birth details were part of the report have no charts to show.
  const charts =
    report.boy && report.girl
      ? await Promise.all([
          queryClient.fetchQuery(birthChartQuery(report.boy)),
          queryClient.fetchQuery(birthChartQuery(report.girl)),
        ]).then(([boy, girl]) => ({ boy: boy.chart, girl: girl.chart }))
      : null;
  return matchPdfHtml({ report, charts, t, language });
}
