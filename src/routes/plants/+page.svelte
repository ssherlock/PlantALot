<script>
  import { onMount } from 'svelte';
  import { session } from '#lib/session.js';
  import { loadPlants, safeUrl } from '#lib/plants.js';
  let plants = $state([]);
  let loading = $state(true);
  let error = $state('');
  let offline = $state(false);

  onMount(async () => {
    try {
      const result = await loadPlants($session);
      plants = result.plants;
      offline = result.offline;
      if (offline) error = result.reason;
    } catch (e) { error = e.message; }
    finally { loading = false; }
  });
</script>
<h1>My plants</h1>
{#if loading}<p role="status">Loading plants...</p>
{:else}
  {#if error}<p class={offline ? 'notice' : 'notice error'} role="status">{offline ? 'Showing saved plants: ' : ''}{error}</p>{/if}
  {#if plants.length}
    <div class="grid">
      {#each plants as plant}
        <article class="card">
          {#if safeUrl(plant.imageUrl)}<img src={safeUrl(plant.imageUrl)} alt="" />{/if}
          <h2><a href="/plants/{encodeURIComponent(plant.plantId)}">{plant.plantName}</a></h2>
          <p>{plant.commonName || ''}</p>
          <p>{plant.points ?? 0} points</p>
        </article>
      {/each}
    </div>
  {:else if !error}<p>No plants yet. <a href="/capture">Identify your first plant.</a></p>{/if}
{/if}
