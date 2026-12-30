# PlantAlotFYP: current app and Svelte 5 PWA migration notes

This file is a codebase handoff for an agent planning or implementing the migration. The repository currently contains the original mobile app; it has not yet been converted to Svelte. The agreed goal is a new Svelte 5 + SvelteKit frontend, hosted in Docker on a server and checked into a new repository. The native app can be ignored. Keep the existing Python/Flask API and MySQL-backed service in place for the initial frontend migration; a future MySQL-to-SQLite move is outside this scope.

## What this project is

PlantAlot is a plant identification and gamification app. The current client is an Expo / React Native app from the Expo SDK 36 era (React 16.9, React Navigation 4, Redux 4). `package.json` runs Expo for Android, iOS, and web; the `web` script is Expo web, not a Svelte application. `app.json` lists Android as its only configured platform despite having iOS settings. There is no Svelte, Vite, SvelteKit, PWA manifest, service worker, or web-specific project structure yet.

## Current application flow

- `App.js` creates a Redux store with thunk middleware and mounts `NavigationContainer`.
- `navigation/plantNavigator.js` defines the Startup → Auth / logged-in app flow. The signed-in area has a drawer, tabs for Leaderboard, Camera, and User's Plants, and a stack for plant list/detail.
- `screens/StartupScreen.js` reads `userData` from React Native AsyncStorage, then calls the backend to validate the token and restore the session.
- `screens/anonymousUser/AuthScreen.js` provides login and registration forms.
- `screens/loggedIn/CameraScreen.js` asks for camera and location permission, captures a photo, gets current coordinates, and dispatches plant identification.
- `screens/loggedIn/PlantsOverviewScreen.js` loads the current user's saved plants and links each card to its detail.
- `screens/loggedIn/PlantDetailScreen.js` shows the selected plant's image, names, points, coordinates, discovery time, confidence, and an external information link.
- `screens/loggedIn/LeaderBoardScreen.js` loads a scoreboard and shows the user's rank, name, and points.
- `store/actions/` contains fetch and auth workflows; `store/reducers/` holds auth, plants, and scoreboard state. `models/plant.js` is the client-side plant record shape.

## Backend contract currently used

The legacy client historically hard-coded `http://api.sherlock.uk:5000`; production API calls must use `https://api.sherlock.uk`. The active Python/Flask API uses an expiring JWT bearer token and has no refresh-token mechanism. The client uses these routes:

| Route | Current use |
| --- | --- |
| `POST /register` | Registration; name, email, and password are sent as headers |
| `POST /login` | Login; email and password are sent as headers; reads `accessToken` |
| `GET /get_user_details` | Validates token and returns user name and ID |
| `DELETE /delete_user` | Deletes the current account |
| `POST /identify_plant` | Sends base64 image plus latitude and longitude |
| `POST /add_plant` | Stores returned identification details and confidence |
| `GET /get_user_plants` | Loads the user's plant records |
| `GET /get_leader_board` | Loads leaderboard data |

Requests use `Authorization: Bearer <token>` except register/login. The API is active but HTTP-only. Browser JavaScript from an HTTPS PWA cannot safely call an HTTP API because of mixed-content blocking, regardless of CORS. Make the API available at HTTPS before production use. Confirm the authoritative API contract against the running backend: request body/header requirements, error shapes, token expiry, and whether identification and persistence can be done in one backend operation.

### Recommended Docker HTTPS layout

Use a TLS-terminating reverse proxy in front of the SvelteKit and Flask containers. Caddy is a simple option for automatic certificate provisioning and renewal; Traefik or Nginx are also suitable if already used. Point DNS for the public hostname to the server and allow inbound ports 80/443. Put the proxy, SvelteKit, and Flask containers on a private Docker network; publish only the proxy. Route the app path to SvelteKit and an API path (for example `/api/*`) to Flask, or use a dedicated API hostname. A same-origin `/api` path avoids browser CORS configuration. Keep Flask's container port private and have the proxy connect by Docker service name. Configure forwarded headers correctly and ensure Flask trusts proxy information only from the proxy. The reverse proxy provides HTTPS transport; it does not replace Flask authentication or access control.

SvelteKit server endpoints can also proxy API calls, but this adds a second server-side layer. If used, keep user JWTs scoped to each request/session and never put per-user tokens or responses in shared caches. For the simpler same-origin deployment, route `/api` directly through the edge proxy and let the browser send the user's bearer token to Flask over HTTPS.

## Svelte 5 PWA conversion work

### Establish the web application

1. Build a SvelteKit app using Svelte 5, a suitable adapter, build scripts, and a Docker image. Use deep-linkable routes for login, leaderboard, plant list, plant detail, and capture. Replace Expo entry points rather than translating React Native components mechanically.
2. Create routes/pages for authentication, leaderboard, plant list, plant detail, and capture. Recreate the existing navigation as responsive web navigation with browser history and deep-linkable detail routes.
3. Rebuild UI using semantic HTML and CSS. Map React Native primitives to buttons, forms, lists, cards, dialogs, and responsive layouts. Preserve keyboard access, visible focus, labels, and accessible status/error feedback.
4. Add app metadata, web app manifest, app icons, theme colors, and a SvelteKit-compatible PWA service worker integration. Aim for broad browser support, prioritizing Android Chrome while providing graceful fallbacks on iOS Safari and desktop browsers. Test installability and update behavior on target browsers.

### Replace native capabilities

- **Camera:** `expo-camera` is native-only. For web, use `navigator.mediaDevices.getUserMedia()` for a live preview and capture canvas frames, or a file input with `accept="image/*" capture="environment"` as a simpler mobile fallback. Handle denied permission, missing devices, camera switching, stopping tracks on navigation/unmount, image encoding, and upload size. Camera access requires a secure context (HTTPS or localhost).
- **Location:** Replace Expo Location/Permissions with `navigator.geolocation`. Request location when capture begins and explain why it is needed. Handle denial, timeout, unavailable position, and the browser's secure-context requirement. Location is requested by default, but denial/unavailability should mark it unavailable and should not block capture. Confirm the Flask API accepts missing/null coordinates; the legacy client currently assumes coordinates exist.
- **Persistence:** Replace React Native AsyncStorage with a browser storage strategy. `localStorage` is sufficient for a small token but is JavaScript-readable; prefer an HttpOnly, Secure, SameSite cookie if the backend can support it. If token storage must remain client-side, document the XSS risk and clear it on logout/account deletion. Persist only appropriate non-sensitive UI/cache data.
- **Offline:** Required scope includes the app shell, previously loaded plants, and queued capture/identification submissions. Cache versioned static assets with the service worker; store plant records and a bounded pending submission queue in IndexedDB, not Cache Storage. Compress/resize photos before storage and upload while retaining enough detail for plant recognition. Make quality and upload-size choices configurable and measure identification quality against the backend. Show pending, syncing, failed, and completed states, with retry and delete controls. Background Sync is not available consistently across browsers, so also retry when the app opens or returns online. The backend needs idempotency or duplicate protection for retries. If the JWT expires while offline, retain the pending item and ask the user to log in again before retrying; there is no refresh token. Do not cache credentials or private API responses in the service worker. Define photo retention and storage quota behavior.

### Rebuild state and API handling

Replace Redux/thunk with Svelte 5 runes and small service modules/stores, unless the project has a strong reason to keep Redux. Separate API calls, auth/session state, plant data, and view state. Centralize the API base URL in environment configuration, use HTTPS, validate response data, and surface loading/error states consistently. Avoid putting credentials in request headers where URLs, logs, or browser tooling can expose them; align with backend-supported auth.

Preserve the key domain flow: authenticate → submit image and coordinates → get identification result → persist plant → refresh plant list/leaderboard → open details. Await every asynchronous operation and navigate only after successful completion. The current camera and Redux actions have delayed, un-awaited workflows that can navigate before identification/save has completed; the Svelte version should model the real API completion state and handle partial failures.

## Existing issues to account for during migration

- `navigation/NavigationContainer.js` hard-codes `isAuth = true`, while Startup separately performs auth restoration.
- Logout actions are called without dispatch in multiple screen header handlers, so state/token cleanup may not occur.
- `auth.js` calls `authenticate()` without dispatch/await after login, and account deletion similarly calls logout without dispatch. Registration/login send credentials as custom headers.
- Several screen loaders dispatch async thunks without awaiting them, so their loading and error handling can finish too early.
- `CameraScreen.js` uses `this.camera` and `this.timeWaste` inside a function component, has permission effects without dependency arrays, and does not await the identification dispatch before navigating.
- API URLs use HTTP and are hard-coded. Plant identification service and backend availability, CORS, and HTTPS need confirmation.
- Some error paths reference inconsistent variables or render data (for example `LeaderBoardScreen`'s `errorMessage` and `Button` usage); treat current UI behavior as a guide, not as a reliable implementation contract.
- Existing assets are Expo-oriented; review/re-export app icons and branding for web/PWA sizes and formats.

## Suggested implementation sequence

1. Verify the existing Python API's current contract and prepare HTTPS reverse-proxy routing. Keep the Python/MySQL service unchanged while restoring the frontend.
2. Scaffold the Svelte 5 app, configure routes, styling, environment variables, manifest, icons, and service worker.
3. Implement API and auth/session modules, then login/register/logout and account deletion.
4. Implement plant list/detail and leaderboard against API fixtures or a reachable development backend.
5. Implement capture, image encoding, location consent/denial behavior, and the complete identification/save lifecycle.
6. Add offline shell/data/queue behavior, accessible responsive UI, and browser/device checks. Verify HTTPS, installability, update flow, direct route refresh, denied permissions, expired JWT, repeated sync attempts, and network/API failure states.

## Confirmed direction

- SvelteKit with Svelte 5, deployed as a Docker container on a server; the new code will be in a new repository.
- Existing Python/Flask API remains the backend for now, with MySQL. It is active but HTTP-only. API uses expiring JWT access tokens and has no refresh-token mechanism.
- Camera capture and image selection are both desirable, including desktop webcam if practical.
- Photos should be small but retain adequate plant-identification detail, and should be storable for offline submission.
- Request location by default; if permission is declined or unavailable, mark it unavailable rather than blocking the user.
- Aim for all browsers, prioritizing Android.
- Offline support should include app shell, previously loaded plant data, and queued image identification submissions.
- Preserve the current feature set initially; redesign can happen after the app is running.

## Questions that still need answering

1. What hostname/domain will serve the app and API, and is DNS/port 80/443 access available on the Docker host? Can the API be routed at same-origin `/api` through the reverse proxy, or must it remain at its current hostname?
2. What is the authoritative route contract for Flask, including whether registration/login credentials are expected in headers or body, response fields, and error formats? Confirm actual JWT expiry duration.
3. What explicit backend value represents unavailable location? Does `/identify_plant` accept absent/null coordinates? The current route appears to require latitude and longitude.
4. What photo size/quality limit does the API or identification provider accept, and how long should offline photos remain queued before warning/removal?
5. Should queued captures be uploaded automatically whenever online, or wait for user confirmation? What should happen to the queue on logout or account deletion?
6. Does “all browsers” include minimum versions or older devices that may lack IndexedDB quota, camera APIs, or Background Sync? Android is the priority, but set a practical support floor.
