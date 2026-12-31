<script>
  import { onMount, tick } from 'svelte';
  import { goto } from '$app/navigation';
  import { session } from '#lib/session.js';
  import { plantOrgans } from '#lib/api.js';
  import { addPhotoLocation, readPhotoLocation, validLocation } from '#lib/photo-location.js';
  import { enqueue, getQueueItem } from '#lib/storage.js';
  import { queueChanged, syncQueue } from '#lib/queue.js';

  let video = $state(null);
  let stream = $state(null);
  let videoReady = $state(false);
  let image = $state('');
  let step = $state('review');
  let destroyed = false;
  let fromCamera = false;
  let locationRequest = Promise.resolve();
  let fileInput;
  let organDialog = $state(null);
  let deviceLocation = $state(null);
  let photoLocation = $state(null);
  let locationPending = $state(false);
  let photoPending = $state(false);
  let requestId = 0;
  let locationStatus = $state('Location has not been requested.');
  let error = $state('');
  let message = $state('');
  let facing = $state('environment');
  const maxDimension = Number(import.meta.env.VITE_PHOTO_MAX_DIMENSION || 1600);
  const quality = Number(import.meta.env.VITE_PHOTO_QUALITY || 0.8);
  const maxBytes = Number(import.meta.env.VITE_PHOTO_MAX_BYTES || 2000000);

  function updateLocationStatus() {
    if (photoLocation) locationStatus = 'Location from the uploaded photo will be used.';
    else if (locationPending) locationStatus = 'Requesting location...';
    else if (deviceLocation) locationStatus = 'Device location will be added to the photo.';
    else locationStatus = 'Location unavailable. The API may reject this photo without coordinates.';
  }

  function locate(id) {
    deviceLocation = null;
    locationPending = true;
    locationStatus = 'Requesting location...';
    locationRequest = new Promise((resolve) => {
      const finish = (location) => {
        if (id === requestId) {
          deviceLocation = location;
          locationPending = false;
          updateLocationStatus();
        }
        resolve();
      };
      if (!navigator.geolocation) { finish(null); return; }
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const location = { latitude: position.coords.latitude, longitude: position.coords.longitude };
          finish(validLocation(location) ? location : null);
        },
        () => finish(null),
        { timeout: 10000, maximumAge: 60000 }
      );
    });
  }

  function stopCamera() {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    videoReady = false;
  }

  function resetPhoto() {
    image = '';
    photoLocation = null;
    photoPending = false;
    if (fileInput) fileInput.value = '';
  }

  // Back to the Camera / Load a file choice.
  function reset() {
    requestId++;
    stopCamera();
    resetPhoto();
    deviceLocation = null;
    locationPending = false;
    locationStatus = 'Location has not been requested.';
  }

  function openCamera() {
    error = '';
    message = '';
    startCamera();
  }

  function openFile() {
    fileInput.value = '';
    fileInput.click();
  }

  async function startCamera() {
    stopCamera();
    const id = ++requestId;
    resetPhoto();
    locate(id);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is unavailable. Use an image file instead.');
      const newStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false });
      if (id !== requestId) { newStream.getTracks().forEach((track) => track.stop()); return; }
      stream = newStream;
      video.srcObject = stream;
      await video.play();
    } catch (e) {
      if (id === requestId) { stopCamera(); error = `Could not start camera: ${e.message}`; }
    }
  }

  function encode(source, width, height) {
    if (!width || !height) throw new Error('The image could not be decoded.');
    if (!Number.isFinite(maxDimension) || maxDimension < 1 || !Number.isFinite(quality) ||
        quality < 0 || quality > 1 || !Number.isFinite(maxBytes) || maxBytes < 1) {
      throw new Error('Invalid photo settings. Check the VITE_PHOTO configuration.');
    }
    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image processing is unavailable in this browser.');
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/jpeg', quality);
    const encoded = data.slice(data.indexOf(',') + 1);
    const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
    if ((encoded.length / 4) * 3 - padding > maxBytes) throw new Error('The compressed photo is too large. Choose a smaller image.');
    image = data;
    step = 'review';
  }

  // The stream stays open during review and closes once the photo is accepted or discarded.
  function capture() {
    try {
      encode(video, video.videoWidth, video.videoHeight);
      fromCamera = true;
      error = '';
      locate(++requestId);
    } catch (e) { error = e.message; }
  }

  function discard() {
    error = '';
    if (fromCamera) startCamera();
    else reset();
  }

  async function accept() {
    stopCamera();
    step = 'organ';
    await tick();
    organDialog?.querySelector('button')?.focus();
  }

  function switchCamera() {
    facing = facing === 'environment' ? 'user' : 'environment';
    error = '';
    startCamera();
  }

  async function chooseFile(event) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    const id = ++requestId;
    error = '';
    message = '';
    stopCamera();
    fromCamera = false;
    image = '';
    photoLocation = null;
    photoPending = true;
    locate(id);
    const url = URL.createObjectURL(file);
    try {
      const photo = new Image();
      photo.src = url;
      const [location] = await Promise.all([readPhotoLocation(file), photo.decode()]);
      if (id !== requestId) return;
      photoLocation = location;
      updateLocationStatus();
      encode(photo, photo.naturalWidth, photo.naturalHeight);
    } catch (e) {
      if (id === requestId) {
        reset();
        error = `Could not load ${file.name || 'the image'}: ${e.message}`;
      }
    } finally {
      URL.revokeObjectURL(url);
      if (id === requestId) photoPending = false;
    }
  }

  async function submit(organ) {
    if (step === 'sending') return;
    step = 'sending';
    error = '';
    message = '';
    const userId = String($session.userId);
    const itemId = crypto.randomUUID();
    let queued = false;
    try {
      if (!photoLocation) await locationRequest;
      if (destroyed) return;
      const location = photoLocation || deviceLocation;
      const processedImage = location ? addPhotoLocation(image, location) : image;
      const encoded = processedImage.slice(processedImage.indexOf(',') + 1);
      const padding = encoded.endsWith('==') ? 2 : encoded.endsWith('=') ? 1 : 0;
      if ((encoded.length / 4) * 3 - padding > maxBytes) throw new Error('The photo with GPS metadata is too large. Choose a smaller image.');
      await enqueue({
        id: itemId, userId, image: encoded, organ,
        latitude: location?.latitude ?? null, longitude: location?.longitude ?? null,
        status: 'pending', createdAt: Date.now(), error: ''
      });
      queued = true;
      queueChanged();
      await syncQueue();
      const item = await getQueueItem(itemId);
      if (destroyed) return;
      if (item?.status === 'identified') { await goto(`/queue/${itemId}`); return; }
      if (item?.status === 'failed') error = `Could not identify the plant: ${item.error}`;
      else if (item?.status === 'pending') message = 'Photo queued. It will be identified when the connection returns.';
      else message = 'Photo queued. Check the queue for its result.';
    } catch (e) { error = `Could not queue or identify photo: ${e.message}`; }

    if (destroyed) return;
    step = 'review';
    if (!queued) return;
    if (fromCamera) await startCamera();
    else reset();
  }

  onMount(() => () => { destroyed = true; requestId++; stopCamera(); });
</script>
<h1>Identify a plant</h1>
{#if error}<p class="notice error" role="alert">{error}</p>{/if}
{#if message}<p class="notice" role="status">{message} <a href="/queue">View queue</a></p>{/if}
<p role="status">{locationStatus}</p>
<div hidden={!!image}>
  <div class="actions">
    <button class="icon-button" onclick={openCamera}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 7h3l1.5-2h7L17 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" />
        <circle cx="12" cy="13.5" r="3.5" />
      </svg>
      Camera
    </button>
    <button class="icon-button" onclick={openFile}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Zm0 0v5h5" />
      </svg>
      Load a file
    </button>
  </div>
  <div class="photo-review" hidden={!stream}>
    <video bind:this={video} autoplay playsinline muted onloadeddata={() => { videoReady = true; }}></video>
    <div class="photo-overlay bottom">
      <button class="shutter" aria-label="Take photo" onclick={capture} disabled={!videoReady}></button>
      <button class="round switch" aria-label="Switch camera" onclick={switchCamera}>
        <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M20 11a8 8 0 0 0-14-4L4 9m0-5v5h5M4 13a8 8 0 0 0 14 4l2-2m0 5v-5h-5" />
        </svg>
      </button>
    </div>
  </div>
  <!-- The non-image type makes Android open the file browser; its photo picker removes GPS data. -->
  <input bind:this={fileInput} type="file" accept="image/*,application/octet-stream" onchange={chooseFile} hidden />
</div>
{#if image}
  <div class="photo-review">
    <img src={image} alt="Selected plant" />
    {#if step === 'review'}
      <div class="photo-overlay bottom">
        <button class="round reject" aria-label="Discard photo" onclick={discard}>✕</button>
        <button class="round" aria-label="Use photo" onclick={accept} disabled={photoPending}>✓</button>
      </div>
    {:else if step === 'organ'}
      <div class="photo-overlay">
        <div class="popup" role="dialog" tabindex="-1" aria-labelledby="organ-title" bind:this={organDialog}
          onkeydown={(event) => { if (event.key === 'Escape') step = 'review'; }}>
          <h2 id="organ-title">Which plant part is shown?</h2>
          {#each plantOrgans as part}
            <button onclick={() => submit(part)}>{part[0].toUpperCase() + part.slice(1)}</button>
          {/each}
          <button class="secondary" onclick={() => { step = 'review'; }}>Cancel</button>
        </div>
      </div>
    {:else}
      <div class="photo-overlay">
        <p class="popup" role="status">{locationPending && !photoLocation ? 'Waiting for location...' : 'Identifying plant...'}</p>
      </div>
    {/if}
  </div>
{/if}
