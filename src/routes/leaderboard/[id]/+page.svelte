<script>
  import { onMount } from 'svelte';
  import { page } from '$app/state';
  import plantPlaceholder from '../../../../assets/icon.png';
  import { session } from '#lib/session.js';
  import { request } from '#lib/api.js';
  import { formatFoundDate, loadUserPlants, withoutMetadata } from '#lib/plants.js';

  let plants = $state([]);
  let name = $state('');
  let loading = $state(true);
  let error = $state('');

  onMount(async () => {
    try {
      const [found, board] = await Promise.all([
        loadUserPlants($session.token, page.params.id),
        // The name is only a heading, so a leaderboard failure must not hide the plants.
        request('/get_leader_board', { token: $session.token }).catch(() => [])
      ]);
      name = (Array.isArray(board) && board.find((entry) => String(entry.user_id) === page.params.id)?.name) || '';
      plants = found.map(({ image, ...plant }) => ({ ...plant, photo: '' }));
      loading = false;
      // One at a time, to limit memory use on phones. A photo that cannot be cleaned is not shown.
      for (const [index, { image }] of found.entries()) {
        if (image) plants[index].photo = await withoutMetadata(image).catch(() => '');
      }
    } catch (e) { error = e.message; }
    finally { loading = false; }
  });
</script>
<p><a href="/leaderboard">Back to leaderboard</a></p>
{#if loading}<p role="status">Loading plants...</p>
{:else}
  <h1>{name ? `${name}'s plants` : 'Spotted plants'}</h1>
  {#if error}<p class="notice error" role="alert">{error}</p>
  {:else if !plants.length}<p>No plants spotted yet.</p>
  {:else}
    <div class="plant-grid">
      {#each plants as plant}
        {#if plant.photo}
          <details class="plant-card">
            <summary>{@render row(plant)}</summary>
            <img class="detail-image" src={plant.photo} alt={plant.plantName} />
          </details>
        {:else}
          <div class="plant-card">{@render row(plant)}</div>
        {/if}
      {/each}
    </div>
  {/if}
{/if}

{#snippet row(plant)}
  <img class="plant-image" src={plant.photo || plantPlaceholder} alt="" />
  <div class="plant-info">
    <h2>{plant.plantName}</h2>
    {#if plant.commonName}<p>{plant.commonName}</p>{/if}
    <p>Found: {formatFoundDate(plant)}</p>
  </div>
{/snippet}
