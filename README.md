# PlantAlot

PlantAlot's web client is a Svelte 5 / SvelteKit PWA. The existing Flask/MySQL API is unchanged.

## Run locally

Use Node.js 22.17 or newer and npm:

```sh
npm ci
npm run dev
```

Open the localhost URL printed by Vite. Its `/api` development proxy strips that prefix and forwards to `https://api.sherlock.uk` by default. To use a different backend, create `.env` before starting Vite:

```dotenv
API_PROXY_TARGET=http://127.0.0.1:5000
```

The legacy API uses custom credential headers. The default remote backend is HTTPS, so use a local test backend or an HTTPS backend for real accounts. The proxy avoids browser CORS issues and keeps the upstream connection TLS-secured.

Run `npm run check`, `npm test`, and `npm run build` to validate. The service worker is active in production builds, not the development server. To try it locally, run `npm run build` followed by `node build`, and open `http://localhost:3000`. This production server does not include Vite's API proxy: put a reverse proxy in front of it and route `/api/*` to Flask with `/api` stripped, or set `VITE_API_BASE` at **build time** to an HTTPS API URL with CORS configured.

## Icons and splash screen

The home-screen icons and splash screens in `static/` are generated from `assets/icon.png`. After changing that file, run `python3 scripts/generate-icons.py` (requires Pillow) and rebuild. Android builds its splash screen from the manifest icon and background colour; iPhone uses the portrait images listed in `src/app.html`. Already installed apps may need removing and adding again to show new artwork.

## Offline and privacy

Visit the app online once to install its service worker and cache the app shell. Previously loaded plant records and up to 20 queued photos are stored in IndexedDB on the device; external plant images may not be available offline. The browser may reject storage when its quota is exhausted or evict stored data. Queued photos remain until deleted or successfully saved; completed items retain their status but not their photo. Sign-out and account deletion retain local queue data for the original account; delete unwanted items before signing out or clear this site's browser data. Cached plant records also remain on the device. Do not use shared devices for sensitive data.

After taking or choosing a photo, accept it with the tick or reject it with the X, then choose whether it shows a leaf, flower, fruit, or bark. Choosing submits it. The suggested matches are shown with the photo, and nothing is saved until you select one and press **Save plant**. The choice of plant part is stored with the photo; older queued photos without one use the API's automatic detection. Pending photos are automatically identified on app open or when the connection returns while the app is open, then wait in the queue for confirmation. If a token expires you are signed out; sign in again with the same account. Interrupted identification can be retried from the queue. An interrupted or failed save has an **uncertain** outcome: check the plant list before manually retrying. The API documents a 409 response for an already saved `plantId`, which the app treats as saved. Never retry an item while another tab is processing it. There is no background sync when the app is closed.

The Identify page offers **Camera** and **Load a file** buttons; nothing opens until one is chosen. The camera closes once the photo is accepted (✓). Discarding (✕) a camera photo reopens the camera for a retake, while discarding a loaded file returns to the two buttons. My Plants is listed newest first, and the bottom menu is hidden on Identify and while confirming a match. The header menu remains available.

Images are resized to a maximum dimension of 1600 pixels and encoded as JPEG at quality 0.8, with a 2 MB encoded-size limit including GPS metadata. Override at build time with `VITE_PHOTO_MAX_DIMENSION`, `VITE_PHOTO_QUALITY` (0–1), and `VITE_PHOTO_MAX_BYTES`. These are initial values, not verified recognition-quality or backend limits. The GPS coordinates embedded in an uploaded photo take precedence over the requested device location; otherwise the device location is used. The chosen coordinates are embedded in the processed JPEG and also sent separately to the API. Other original metadata is not retained. If neither source supplies coordinates, the photo can still be queued, but the API may reject it. Location embedded in queued photos remains on this device until deletion or successful saving and is sent to the API. Camera and geolocation require HTTPS or localhost.

The JWT and user identity are stored in localStorage, which is readable by JavaScript and therefore exposed to XSS. No credentials or private API responses are stored in the service-worker cache. Before production, use HTTPS end-to-end, harden the backend/session design, confirm its response and location contracts and token expiry, verify image quality and storage retention policies, and add backend idempotency.

## Docker

`docker build -t plantalot .` builds the Node server; `docker run --rm -p 3000:3000 plantalot` starts it. As with the local production build, this does not proxy Flask. For deployment, use an HTTPS reverse proxy that sends `/api/*` to `https://api.sherlock.uk` (or another HTTPS Flask origin, stripping the prefix) and other paths to the app. Do not expose a plaintext HTTP API publicly. The Flask service remains separately deployed.
