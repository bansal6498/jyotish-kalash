// Adds the security headers to dist/staticwebapp.config.json after `expo export -p web`, and the API
// address to the public account-deletion page.
// The Content-Security-Policy names the API origin of this export (API_URL), so each environment allows only its
// own API. Scripts come only from this site and from Google reCAPTCHA, which Firebase web phone auth needs.
// Hosts: https://developers.google.com/recaptcha/docs/faq (CSP section); Firebase Auth calls the googleapis hosts.
import fs from 'node:fs';
import path from 'node:path';

const apiUrl = process.env.API_URL;
if (!apiUrl) {
  console.error('API_URL is not set: cannot write the Content-Security-Policy.');
  process.exit(1);
}
const apiOrigin = new URL(apiUrl).origin;

const csp = [
  "default-src 'self'",
  "script-src 'self' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/",
  // react-native-web and the Expo reset write inline styles.
  "style-src 'self' 'unsafe-inline'",
  // Product and pooja images come from Blob Storage / the CDN.
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${apiOrigin} https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://www.google.com/recaptcha/`,
  'frame-src https://www.google.com/recaptcha/ https://recaptcha.google.com/recaptcha/',
  "worker-src 'self'",
  "manifest-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "object-src 'none'",
].join('; ');

const file = path.resolve('dist', 'staticwebapp.config.json');
const config = JSON.parse(fs.readFileSync(file, 'utf8'));
config.globalHeaders = {
  ...config.globalHeaders,
  'Content-Security-Policy': csp,
  'Strict-Transport-Security': 'max-age=31536000',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
};
fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);

// The public account-deletion page reads the support contacts from this export's API.
const deletionPage = path.resolve('dist', 'account-deletion.html');
if (fs.existsSync(deletionPage)) {
  fs.writeFileSync(
    deletionPage,
    fs.readFileSync(deletionPage, 'utf8').replace('%API_URL%', apiOrigin),
  );
}
console.log(`Security headers written to ${path.relative(process.cwd(), file)} (API ${apiOrigin})`);
