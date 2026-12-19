import { PanchangPager } from '@/features/panchang/PanchangPager';

/** Opened from Home's "Choghadiya now" card; swipe for the full Panchang. */
export default function ChoghadiyaScreen() {
  return <PanchangPager initial="choghadiya" />;
}
