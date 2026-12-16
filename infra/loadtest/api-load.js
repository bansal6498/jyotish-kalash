// k6 load test: ~200 people using the app at once, doing what most of them do on a normal day.
// Each virtual user (VU) is one person: daily horoscope and Panchang on Home, their cached Kundli, the shop, and
// consultation slots, with a few seconds of reading in between. See README.md for how to run it.
//
//   BASE_URL       API origin, e.g. http://host.docker.internal:5090 (required)
//   REFRESH_TOKEN  a test user's refresh token (optional; without it the Kundli step is skipped)
//   PROFILE_ID     that user's birth profile with a cached Kundli (with REFRESH_TOKEN)
//   PEAK_VUS       peak concurrent users (default 200)
import http from "k6/http";
import { check, group, sleep } from "k6";

const BASE = `${__ENV.BASE_URL.replace(/\/$/, "")}/api/v1`;
const PEAK = Number(__ENV.PEAK_VUS || 200);

// A handful of cities, as real traffic is: the Panchang cache is per place and date.
const PLACES = [
  { lat: 28.65, long: 77.23 }, // Delhi
  { lat: 19.07, long: 72.88 }, // Mumbai
  { lat: 25.32, long: 82.97 }, // Varanasi
  { lat: 26.91, long: 75.79 }, // Jaipur
  { lat: 22.57, long: 88.36 }, // Kolkata
];

export const options = {
  scenarios: {
    daily_use: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: "1m", target: PEAK },
        { duration: "3m", target: PEAK },
        { duration: "30s", target: 0 },
      ],
      gracefulRampDown: "30s",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{endpoint:horoscope}": ["p(95)<500"],
    "http_req_duration{endpoint:panchang}": ["p(95)<800"],
    "http_req_duration{endpoint:kundli}": ["p(95)<500"],
    "http_req_duration{endpoint:products}": ["p(95)<500"],
    "http_req_duration{endpoint:product}": ["p(95)<500"],
    "http_req_duration{endpoint:slots}": ["p(95)<500"],
  },
};

const json = {
  headers: { Accept: "application/json", "Accept-Encoding": "br, gzip" },
};

function istToday() {
  return new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
}

export function setup() {
  const catalog = http.get(`${BASE}/consultations/types`, json).json();
  const products = http
    .get(`${BASE}/shop/products?page=1&pageSize=20`, json)
    .json();
  let accessToken = null;
  if (__ENV.REFRESH_TOKEN) {
    const res = http.post(
      `${BASE}/auth/refresh`,
      JSON.stringify({ refreshToken: __ENV.REFRESH_TOKEN }),
      { headers: { "Content-Type": "application/json" } },
    );
    check(res, { "refresh ok": (r) => r.status === 200 });
    accessToken = res.status === 200 ? res.json("accessToken") : null;
  }
  return {
    typeIds: ((catalog && catalog.types) || []).map((t) => t.id),
    productIds: (products.items || []).map((p) => p.id),
    accessToken,
    profileId: __ENV.PROFILE_ID || null,
  };
}

const think = (min, max) => sleep(min + Math.random() * (max - min));
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export default function (data) {
  group("home", () => {
    const today = istToday();
    const h = http.get(`${BASE}/horoscopes/daily?date=${today}`, {
      ...json,
      tags: { endpoint: "horoscope" },
    });
    check(h, { "horoscope 200": (r) => r.status === 200 });
    const p = pick(PLACES);
    const pan = http.get(
      `${BASE}/panchang?date=${today}&lat=${p.lat}&long=${p.long}&tz=Asia/Kolkata`,
      {
        ...json,
        tags: { endpoint: "panchang" },
      },
    );
    check(pan, { "panchang 200": (r) => r.status === 200 });
  });
  think(2, 5);

  if (data.accessToken && data.profileId) {
    group("kundli", () => {
      const k = http.get(`${BASE}/me/birth-profiles/${data.profileId}/kundli`, {
        headers: {
          ...json.headers,
          Authorization: `Bearer ${data.accessToken}`,
        },
        tags: { endpoint: "kundli" },
      });
      check(k, { "kundli 200": (r) => r.status === 200 });
    });
    think(3, 8);
  }

  group("shop", () => {
    const list = http.get(`${BASE}/shop/products?page=1&pageSize=20`, {
      ...json,
      tags: { endpoint: "products" },
    });
    check(list, { "products 200": (r) => r.status === 200 });
    if (data.productIds.length > 0) {
      think(1, 3);
      const one = http.get(`${BASE}/shop/products/${pick(data.productIds)}`, {
        ...json,
        tags: { endpoint: "product" },
      });
      check(one, { "product 200": (r) => r.status === 200 });
    }
  });
  think(2, 5);

  if (data.typeIds.length > 0) {
    group("consult", () => {
      const s = http.get(
        `${BASE}/consultations/slots?typeId=${pick(data.typeIds)}`,
        {
          ...json,
          tags: { endpoint: "slots" },
        },
      );
      check(s, { "slots 200": (r) => r.status === 200 });
    });
    think(2, 5);
  }
}
