# PlantAlot

PlantAlot's web client is a Svelte 5 / SvelteKit PWA. The existing Flask/MySQL API is unchanged.

## Run locally

Use Node.js 22.17 or newer and npm:

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. Its `/api` development proxy strips that prefix and forwards to `http://api.sherlock.uk:5000` by default. To use a different backend, create `.env` before starting Vite:

```dotenv
API_PROXY_TARGET=http://127.0.0.1:5000
```

The legacy API uses custom credential headers and the default remote backend is **HTTP**, so passwords, tokens and photos can be exposed in transit. Use a local test backend or an HTTPS backend for real accounts. The proxy avoids browser CORS issues; it does not secure the upstream connection.

Run `npm run check`, `npm test`, and `npm run build` to validate. The service worker is active in production builds, not the development server. To try it locally, run `npm run build` followed by `node build`, and open `http://localhost:3000`. This production server does not include Vite's API proxy: put a reverse proxy in front of it and route `/api/*` to Flask with `/api` stripped, or set `VITE_API_BASE` at **build time** to an HTTPS API URL with CORS configured.

## Offline and privacy

Visit the app online once to install its service worker and cache the app shell. Previously loaded plant records and up to 20 queued photos are stored in IndexedDB on the device; external plant images may not be available offline. The browser may reject storage when its quota is exhausted or evict stored data. Queued photos remain until deleted or successfully saved; completed items retain their status but not their photo. Sign-out and account deletion retain local queue data for the original account; delete unwanted items before signing out or clear this site's browser data. Cached plant records also remain on the device. Do not use shared devices for sensitive data.

Pending photos automatically sync on app open or when the connection returns while the app is open. If a token expires, sign in again with the same account. Interrupted identification can be retried from the queue. An interrupted or failed save has an **uncertain** outcome: check the plant list before manually retrying, because the API does not provide confirmed idempotency and a retry could create a duplicate. Never retry an item while another tab is processing it. There is no background sync when the app is closed.

Images are resized to a maximum dimension of 1600 pixels and encoded as JPEG at quality 0.8, with a 2 MB encoded-size limit. Override at build time with `VITE_PHOTO_MAX_DIMENSION`, `VITE_PHOTO_QUALITY` (0–1), and `VITE_PHOTO_MAX_BYTES`. These are initial values, not verified recognition-quality or backend limits. Location is requested when choosing a photo or starting the camera; denial is allowed and sends null coordinates. Whether Flask accepts null coordinates still needs confirmation. Camera and geolocation require HTTPS or localhost.

The JWT and user identity are stored in localStorage, which is readable by JavaScript and therefore exposed to XSS. No credentials or private API responses are stored in the service-worker cache. Before production, use HTTPS end-to-end, harden the backend/session design, confirm its response and location contracts and token expiry, verify image quality and storage retention policies, and add backend idempotency.

## Docker

`docker build -t plantalot .` builds the Node server; `docker run --rm -p 3000:3000 plantalot` starts it. As with the local production build, this does not proxy Flask. For deployment, use an HTTPS reverse proxy that sends `/api/*` to Flask (stripping the prefix) and other paths to the app. Do not expose the HTTP-only API publicly. The Flask service remains separately deployed.
