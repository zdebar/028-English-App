# Security headers for Cloudflare Pages

The adjacent [`_headers`](_headers) file is a prepared Cloudflare Pages configuration. It is not active while the site is hosted on GitHub Pages; GitHub Pages does not apply custom response headers.

## Activate on Cloudflare Pages

Copy `_headers` into `frontend/public/_headers` before building. Vite copies files from `public` to the root of `frontend/dist`, where Cloudflare Pages reads this file. Remove it from `frontend/public` if the project moves to a host that does not support this format.

The enforced headers set MIME sniffing protection, a conservative referrer policy, deny framing, and disable browser permissions the current app does not use. Remove `microphone=()` if a future feature needs microphone access, and remove `X-Frame-Options: DENY` / `frame-ancestors 'none'` if the app must be embedded.

## Roll out the content security policy

The CSP is deliberately set to `Content-Security-Policy-Report-Only`, so it reports likely violations in browser developer tools without blocking features. It allows the production Supabase project and hCaptcha. Google sign-in redirects through Supabase and does not need Google script access from the app page.

After deploying this file to a test environment, check the browser console while loading the app, completing hCaptcha and Google sign-in, syncing data, playing audio, and using the app offline. Resolve unexpected CSP reports, then change the header name to `Content-Security-Policy` to enforce it. If the Supabase project URL changes, update both its HTTPS and WebSocket origins in `connect-src`.

This report-only policy has no reporting endpoint, so reports are visible in the browser console but are not collected centrally.

## Optional HSTS

Add this only after the chosen hostname always redirects HTTP to HTTPS:

```text
Strict-Transport-Security: max-age=31536000
```

The policy intentionally omits `includeSubDomains` and `preload`; those require a separate review of every subdomain.
