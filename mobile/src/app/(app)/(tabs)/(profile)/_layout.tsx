import { TabStack } from '@/components/TabStack';

// Opening a deep link here still leaves the tab's first screen underneath, for Back.
export const unstable_settings = { initialRouteName: 'profile' };

export default TabStack;
