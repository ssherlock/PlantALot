<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { session } from '#lib/session.js';
  import { deleteQueue, getQueueItem } from '#lib/storage.js';
  import { queueChanged, saveMatch } from '#lib/queue.js';
  import { identificationImages } from '#lib/api.js';

  let item = $state(null);
  let selected = $state(0);
  let loading = $state(true);
  let busy = $state(false);
  let error = $state('');
  let destroyed = false;

  // Items identified by an earlier version only have the payload for the first match.
  const matches = $derived(item?.results ?? (item?.payload
    ? [{ plantName: item.payload.plantName, probability: item.payload.probability, commonNames: [item.payload.commonName] }]
    : []));
  const selectedMatch = $derived(matches[selected] ?? null);
  const relatedImages = $derived(identificationImages(selectedMatch));

  async function load() {
    const found = await getQueueItem(page.params.id);
    item = found?.userId === String($session.userId) ? found : null;
  }

  async function save() {
    busy = true;
    error = '';
    try {
      if (!navigator.onLine) throw new Error('You are offline. Save this plant when the connection returns.');
      // IndexedDB cannot clone a Svelte state proxy.
      await saveMatch(item.id, $state.snapshot(matches[selected]));
      if (!destroyed) await goto(`/plants/${encodeURIComponent(page.params.id)}`);
    } catch (e) {
      error = `Could not save the plant: ${e.message}`;
      if (!destroyed && $session) await load();
    } finally { busy = false; }
  }

  async function discard() {
    if (!confirm('Discard this photo and its identification?')) return;
    try {
      await deleteQueue(item.id);
      queueChanged();
      await goto('/capture');
    } catch (e) { error = e.message; }
  }

  onMount(() => {
    load()
      .catch((e) => { error = `Could not load the result: ${e.message}`; })
      .finally(() => { loading = false; });
    return () => { destroyed = true; };
  });
</script>
<p><a href="/queue">Back to photo queue</a></p>
<h1>Plant details</h1>
{#if error && !(item?.status === 'identified' && matches.length)}<p class="notice error" role="alert">{error}</p>{/if}
{#if loading}<p role="status">Loading result...</p>
{:else if !item}<p>Photo not found.</p>
{:else if item.status === 'completed'}
  <p>This plant has been saved. <a href="/plants/{encodeURIComponent(item.id)}">View plant</a></p>
{:else if item.status !== 'identified' || !matches.length}
  <p>This photo is not ready to confirm. <a href="/queue">Check the queue</a>.</p>
{:else}
  <img class="detail-image" src="data:image/jpeg;base64,{item.image}" alt="Your plant" />
  <fieldset disabled={busy}>
    <legend>{matches.length > 1 ? 'Choose the best match' : 'Match'}</legend>
    {#each matches as match, index}
      {const images = $derived(identificationImages(match))}
      <div class={['card', 'choice', { selected: selected === index }]}>
        <label class="match">
          <input type="radio" name="match" value={index} bind:group={selected} />
          <span>
            <strong>{match.plantName}</strong>
            <span>{match.commonNames.filter(Boolean).join(', ') || 'No common name'}</span>
            <span>Confidence: {(match.probability * 100).toFixed(1)}%</span>
          </span>
        </label>
        {#if images.length}
          <ul class="related-photos" aria-label="Photos of {match.plantName}">
            {#each images as image}
              <li>
                <figure>
                  <a href={image.url} target="_blank" rel="noopener noreferrer">
                    <img src={image.url} alt={match.plantName} loading="lazy" referrerpolicy="no-referrer" />
                  </a>
                  <figcaption>
                    {#if image.author}<span>Author: {image.author}</span>{/if}
                    {#if image.license}<span>Licence: {image.license}</span>{/if}
                    {#if image.citation}<span>{image.citation}</span>{/if}
                  </figcaption>
                </figure>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/each}
  </fieldset>
  <p>Location: {item.latitude ?? 'Unavailable'}, {item.longitude ?? 'Unavailable'}</p>
  <p>Found: {new Date(item.createdAt).toLocaleString()}</p>
  <div class="bottom-nav action-bar" role="group" aria-label="Save or discard">
    {#if error}<p class="notice error" role="alert">{error}</p>{/if}
    <button onclick={save} disabled={busy}>{busy ? 'Saving...' : 'Save plant'}</button>
    <button class="secondary" onclick={discard} disabled={busy}>Discard</button>
  </div>
{/if}

<style>
  /* Fieldsets default to min-content width, which would stop the photo strip scrolling. */
  fieldset { min-width: 0; }
  .choice { margin-top: .75rem; }
  .choice.selected { border-color: #285d3c; box-shadow: 0 0 0 2px #285d3c; }
  .choice .match { margin: 0; }
  .related-photos {
    display: flex;
    gap: .5rem;
    margin: .75rem 0 0;
    padding: 0 0 .35rem;
    overflow-x: auto;
    list-style: none;
  }
  .related-photos li { flex: 0 0 9rem; }
  .related-photos figure { margin: 0; }
  .related-photos a { display: block; }
  .related-photos img { height: 7rem; }
  .related-photos figcaption {
    display: flex;
    flex-direction: column;
    margin-top: .25rem;
    font-size: .7rem;
    line-height: 1.3;
  }
</style>
