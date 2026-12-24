<script>
  import { onMount } from 'svelte';
  import { session } from '#lib/session.js';
  import { enqueue } from '#lib/storage.js';
  import { queueChanged, syncQueue } from '#lib/queue.js';

  let video = $state(null);
  let stream = $state(null);
  let image = $state('');
  let latitude = $state(null);
  let longitude = $state(null);
  let locationStatus = $state('Location has not been requested.');
  let error = $state('');
  let message = $state('');
  let busy = $state(false);
  let facing = $state('environment');
  const maxDimension = Number(import.meta.env.VITE_PHOTO_MAX_DIMENSION || 1600);
  const quality = Number(import.meta.env.VITE_PHOTO_QUALITY || 0.8);
  const maxBytes = Number(import.meta.env.VITE_PHOTO_MAX_BYTES || 2000000);

  function locate() {
    locationStatus = 'Requesting location...';
    if (!navigator.geolocation) { locationStatus = 'Location unavailable.'; return; }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        latitude = position.coords.latitude;
        longitude = position.coords.longitude;
        locationStatus = 'Location recorded.';
      },
      () => { latitude = null; longitude = null; locationStatus = 'Location unavailable; the photo can still be queued.'; },
      { timeout: 10000, maximumAge: 60000 }
    );
  }

  function stopCamera() {
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
  }

  async function startCamera() {
    error = '';
    stopCamera();
    locate();
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is unavailable. Use an image file instead.');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false });
      video.srcObject = stream;
      await video.play();
    } catch (e) { stopCamera(); error = `Could not start camera: ${e.message}`; }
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
  }

  function capture() {
    try { encode(video, video.videoWidth, video.videoHeight); stopCamera(); }
    catch (e) { error = e.message; }
  }

  async function chooseFile(event) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    error = '';
    locate();
    const url = URL.createObjectURL(file);
    try {
      const photo = new Image();
      photo.src = url;
      await photo.decode();
      encode(photo, photo.naturalWidth, photo.naturalHeight);
    } catch (e) { error = `Could not read the image: ${e.message}`; }
    finally { URL.revokeObjectURL(url); }
  }

  async function submit() {
    error = '';
    message = '';
    if (!image) { error = 'Choose or capture a photo first.'; return; }
    busy = true;
    try {
      await enqueue({
        id: crypto.randomUUID(), userId: String($session.userId), image: image.split(',')[1],
        latitude, longitude, status: 'pending', createdAt: Date.now(), error: ''
      });
      image = '';
      message = 'Photo queued. It will sync when online.';
      queueChanged();
      await syncQueue();
    } catch (e) { error = `Could not queue or sync photo: ${e.message}`; }
    finally { busy = false; }
  }

  onMount(() => () => stopCamera());
</script>
<h1>Identify a plant</h1>
<p>Take or choose a photo. We request your location to record where you found the plant; you can continue without it.</p>
{#if error}<p class="notice error" role="alert">{error}</p>{/if}
{#if message}<p class="notice" role="status">{message} <a href="/queue">View queue</a></p>{/if}
<p role="status">{locationStatus}</p>
<div class="actions">
  <button onclick={startCamera}>Start camera</button>
  {#if stream}
    <button onclick={() => { facing = facing === 'environment' ? 'user' : 'environment'; startCamera(); }}>Switch camera</button>
    <button onclick={capture}>Take photo</button>
    <button onclick={stopCamera}>Stop camera</button>
  {/if}
</div>
<video bind:this={video} autoplay playsinline muted hidden={!stream}></video>
<label for="photo">Or choose an image</label>
<input id="photo" type="file" accept="image/*" capture="environment" onchange={chooseFile} />
{#if image}
  <h2>Selected photo</h2>
  <img class="preview" src={image} alt="Selected plant" />
  <div class="actions"><button onclick={submit} disabled={busy || locationStatus === 'Requesting location...'}>{busy ? 'Queueing...' : 'Queue identification'}</button></div>
{/if}
