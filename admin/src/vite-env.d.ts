/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** API origin, e.g. https://api.jyotishkalash.com. Empty in dev (Vite proxies /api). */
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_APP_ENV?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
