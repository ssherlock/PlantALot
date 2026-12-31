<script>
  import { onMount } from 'svelte';
  import plantPlaceholder from '../../../assets/icon.png';
  import { session } from '#lib/session.js';
  import { formatFound, loadPlants, safePlantImage } from '#lib/plants.js';
  let plants = $state([]);
  let loading = $state(true);
  let error = $state('');
  let offline = $state(false);

  function showPlaceholder(event) {
    const image = event.currentTarget;
    if (image.getAttribute('src') !== plantPlaceholder) image.src = plantPlaceholder;
  }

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
    <div class="plant-grid">
      {#each plants as plant}
        <a class="plant-card" href="/plants/{encodeURIComponent(plant.plantId)}">
          <img class="plant-image" src={safePlantImage(plant) || plantPlaceholder} alt="" onerror={showPlaceholder} />
          <div class="plant-info">
            <h2>{plant.plantName}</h2>
            {#if plant.commonName}<p>{plant.commonName}</p>{/if}
            <p>{plant.points ?? 0} points</p>
            <p>Found: {formatFound(plant)}</p>
          </div>
        </a>
      {/each}
    </div>
  {:else if !error}<p>No plants yet. <a href="/capture">Identify your first plant.</a></p>{/if}
{/if}
