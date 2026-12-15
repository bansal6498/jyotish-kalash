import type { Href } from 'expo-router';

// Where a tapped notification goes. The API puts an Expo Router path in the notification data
// ("path"). Only the paths below are opened: anything else (an unknown or malformed path, another
// app's link) is ignored, so a notification can never push the app to an arbitrary screen.

const ID = '[0-9a-fA-F-]{32,36}';
const CONSULTATION = new RegExp(`^/consultations/(${ID})$`);
const PAYMENT = new RegExp(`^/payments/(${ID})$`);
const SHOP_ORDER = new RegExp(`^/shop/orders/(${ID})$`);
const POOJA_BOOKING = new RegExp(`^/pooja/bookings/(${ID})$`);

/** The screen for a notification path, or null when the path is not one the app opens. */
export function notificationTarget(path: string | null | undefined): Href | null {
  if (!path) return null;
  const consultation = CONSULTATION.exec(path);
  if (consultation?.[1]) return { pathname: '/consult/[id]', params: { id: consultation[1] } };
  const payment = PAYMENT.exec(path);
  if (payment?.[1]) return { pathname: '/payments/[id]', params: { id: payment[1] } };
  const order = SHOP_ORDER.exec(path);
  if (order?.[1]) return { pathname: '/shop/orders/[id]', params: { id: order[1] } };
  const pooja = POOJA_BOOKING.exec(path);
  if (pooja?.[1]) return { pathname: '/pooja/bookings/[id]', params: { id: pooja[1] } };
  if (path === '/notifications') return '/notifications';
  return null;
}
