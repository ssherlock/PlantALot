<script>
  import { onMount } from 'svelte';
  import { session } from '#lib/session.js';
  import { request } from '#lib/api.js';
  let entries = $state([]);
  let loading = $state(true);
  let error = $state('');
  onMount(async () => {
    try {
      const result = await request('/get_leader_board', { token: $session.token });
      if (!Array.isArray(result)) throw new Error('The API returned an invalid leaderboard.');
      entries = result;
    } catch (e) { error = e.message; }
    finally { loading = false; }
  });
</script>
<h1>Leaderboard</h1>
{#if loading}<p role="status">Loading leaderboard...</p>
{:else if error}<p class="notice error" role="alert">{error}</p>
{:else if !entries.length}<p>No scores yet.</p>
{:else}
  <table>
    <thead><tr><th>Rank</th><th>Name</th><th>Points</th></tr></thead>
    <tbody>{#each entries as entry}<tr><td>{entry.position}</td><td><a href="/leaderboard/{encodeURIComponent(entry.user_id)}">{entry.name}{String(entry.user_id) === String($session.userId) ? ' (you)' : ''}</a></td><td>{entry.points}</td></tr>{/each}</tbody>
  </table>
{/if}
