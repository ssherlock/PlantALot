<script>
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import { session } from '#lib/session.js';
  import { allQueue, deleteQueue } from '#lib/storage.js';
  import { queueChanged, retryItem } from '#lib/queue.js';
  let items = $state([]);
  let error = $state(page.url.searchParams.get('syncError') || '');
  let busy = $state('');
  let loading = $state(true);

  async function refresh() {
    try { items = (await allQueue($session.userId)).sort((a, b) => b.createdAt - a.createdAt); }
    catch (e) { error = `Could not load queue: ${e.message}`; }
    finally { loading = false; }
  }
  async function retry(item) {
    if (['uncertain', 'saving'].includes(item.status) && !confirm('This save may already have succeeded or still be in progress in another tab. Check your plants first. Retrying could create a duplicate. Continue?')) return;
    if (item.status === 'identifying' && !confirm('Only retry if this item is no longer being processed in another tab. Continue?')) return;
    busy = item.id;
    error = '';
    try { await retryItem(item); }
    catch (e) { error = e.message; }
    finally { busy = ''; await refresh(); }
  }
  async function remove(item) {
    if (!confirm('Delete this queued item and its photo from this device?')) return;
    try { await deleteQueue(item.id); queueChanged(); await refresh(); }
    catch (e) { error = e.message; }
  }
  onMount(() => {
    refresh();
    window.addEventListener('plantalot-queue', refresh);
    return () => window.removeEventListener('plantalot-queue', refresh);
  });
</script>
<h1>Photo queue</h1>
<p>Pending photos are identified automatically when online. Confirm a result to save it. Photos remain on this device for the original account after sign-out.</p>
{#if error}<p class="notice error" role="alert">{error}</p>{/if}
{#if loading}<p role="status">Loading queue...</p>
{:else if !items.length}<p>No queued photos.</p>
{:else}
  <div class="grid">
    {#each items as item}
      <article class="card">
        {#if item.image}<img src="data:image/jpeg;base64,{item.image}" alt="Queued plant" />{/if}
        <h2>{item.status === 'identified' ? 'Ready to confirm' : item.status}</h2>
        <p>{new Date(item.createdAt).toLocaleString()}</p>
        {#if item.error}<p role="status">{item.error}</p>{/if}
        {#if item.status === 'identifying'}<p>Processing, or interrupted if no tab is syncing it.</p>{/if}
        <div class="actions">
          {#if item.status === 'identified'}
            <a class="button" href="/queue/{item.id}">View details</a>
          {/if}
          {#if ['failed', 'auth-required', 'uncertain', 'identifying', 'saving'].includes(item.status)}
            <button disabled={!!busy} onclick={() => retry(item)}>Retry</button>
          {/if}
          <button disabled={!!busy || item.status === 'identifying' || item.status === 'saving'} onclick={() => remove(item)}>Delete</button>
        </div>
      </article>
    {/each}
  </div>
{/if}
