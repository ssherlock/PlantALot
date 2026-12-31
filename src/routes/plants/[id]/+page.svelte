<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { session } from '#lib/session.js';
  import { deleteSavedPlant, formatFound, loadPlants, safePlantImage, safeUrl } from '#lib/plants.js';
  let plant = $state(null);
  let loading = $state(true);
  let error = $state('');
  let deleteError = $state('');
  let deleting = $state(false);
  let offline = $state(false);

  async function deletePlant() {
    if (!plant || !$session) return;
    if (!confirm(`Delete ${plant.plantName || 'this plant'} from your plants? This cannot be undone.`)) return;
    deleting = true;
    deleteError = '';
    try {
      await deleteSavedPlant($session, String(plant.plantId));
      await goto('/plants');
    } catch (e) {
      deleteError = e.message;
    } finally {
      deleting = false;
    }
  }

  onMount(async () => {
    try {
      const result = await loadPlants($session);
      plant = result.plants.find((item) => String(item.plantId) === page.params.id);
      offline = result.offline;
      if (!plant) error = 'Plant not found.';
    } catch (e) { error = e.message; }
    finally { loading = false; }
  });
</script>
<p><a href="/plants">Back to my plants</a></p>
{#if loading}<p role="status">Loading plant...</p>
{:else if error}<p class="notice error" role="alert">{error}</p>
{:else if plant}
  {#if offline}<p class="notice">Showing saved plant details.</p>{/if}
  <h1>{plant.plantName}</h1>
  {#if safePlantImage(plant)}<img class="detail-image" src={safePlantImage(plant)} alt={plant.plantName} />{/if}
  <p>Common name: {plant.commonName || 'Unknown'}</p>
  <p>Points: {plant.points ?? 0}</p>
  <p>Location: {plant.latitude ?? 'Unavailable'}, {plant.longitude ?? 'Unavailable'}</p>
  <p>Found: {formatFound(plant)}</p>
  <p>Confidence: {plant.probability == null ? 'Unknown' : `${(Number(plant.probability) * 100).toFixed(1)}%`}</p>
  {#if safeUrl(plant.plantInfoUrl)}<p><a href={safeUrl(plant.plantInfoUrl)} target="_blank" rel="noopener noreferrer">More information</a></p>{/if}
  {#if plant.plantName.trim() && plant.plantInfoUrl == null}
    <p><a href="https://en.wikipedia.org/wiki/{encodeURIComponent(plant.plantName.trim().replace(/\s+/g, '_'))}" target="_blank" rel="noopener noreferrer">Find on Wikipedia</a></p>
  {/if}
  {#if $session}
    {#if deleteError}<p class="notice error" role="alert">{deleteError}</p>{/if}
    <button class="danger-button" onclick={deletePlant} disabled={deleting}>
      {deleting ? 'Deleting...' : 'Delete plant'}
    </button>
  {/if}
{/if}
