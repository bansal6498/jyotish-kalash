import { PanchangPager } from '@/features/panchang/PanchangPager';

/** Opened from Home's "Chogadia now" card; swipe for the full Panchang. */
export default function ChoghadiyaScreen() {
  return <PanchangPager initial="chogadia" />;
}
