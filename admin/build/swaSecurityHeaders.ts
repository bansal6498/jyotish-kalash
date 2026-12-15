import fs from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

/**
 * Writes the security headers into dist/staticwebapp.config.json at build time. The Content-Security-Policy names
 * the API origin of this build (VITE_API_BASE_URL), so each environment allows only its own API. Scripts come only
 * from this site: an injected script cannot run, and cannot read the refresh token kept in localStorage.
 */
export function contentSecurityPolicy(apiBaseUrl: string | undefined): string {
  const apiOrigin = apiBaseUrl ? new URL(apiBaseUrl).origin : '';
  return [
    "default-src 'self'",
    "script-src 'self'",
    // Radix UI and the toast library set inline styles at runtime.
    "style-src 'self' 'unsafe-inline'",
    // Uploaded images live in Blob Storage / the CDN, whose host differs per environment.
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ''}`,
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join('; ');
}

export const securityHeaders = (apiBaseUrl: string | undefined): Record<string, string> => ({
  'Content-Security-Policy': contentSecurityPolicy(apiBaseUrl),
  'Strict-Transport-Security': 'max-age=31536000',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
});

export function swaSecurityHeaders(apiBaseUrl: string | undefined): Plugin {
  return {
    name: 'swa-security-headers',
    apply: 'build',
    closeBundle() {
      const file = path.resolve('dist', 'staticwebapp.config.json');
      const config = JSON.parse(fs.readFileSync(file, 'utf8')) as {
        globalHeaders?: Record<string, string>;
      };
      config.globalHeaders = { ...config.globalHeaders, ...securityHeaders(apiBaseUrl) };
      fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
    },
  };
}
