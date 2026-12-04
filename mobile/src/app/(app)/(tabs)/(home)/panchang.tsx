import { PanchangPager } from '@/features/panchang/PanchangPager';

/** Opened from Home's Panchang link; swipe for the Chogadia table. */
export default function PanchangScreen() {
  return <PanchangPager initial="panchang" />;
}
