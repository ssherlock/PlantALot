<script>
  import { onMount } from 'svelte';
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { session, restoreSession, signOut } from '#lib/session.js';
  import { request } from '#lib/api.js';
  import { syncQueue } from '#lib/queue.js';
  import '../style.css';

  let { children } = $props();
  let ready = $state(false);
  let error = $state('');

  async function sync() {
    try { await syncQueue(); } catch (e) { error = `Queue sync: ${e.message}`; }
  }

  async function logout() {
    signOut();
    await goto('/login');
  }

  async function deleteAccount() {
    if (!confirm('Permanently delete your account? This cannot be undone.')) return;
    try {
      await request('/delete_user', { method: 'DELETE', token: $session.token });
      await logout();
    } catch (e) { error = e.message; }
  }

  onMount(() => {
    async function init() {
      try { await restoreSession(); } catch (e) { error = e.message; }
      ready = true;
      if ($session) await sync();
    }
    init();
    window.addEventListener('online', sync);
    return () => window.removeEventListener('online', sync);
  });
</script>

<svelte:head>
  <title>PlantAlot</title>
  <meta name="description" content="Discover and collect plants with PlantAlot" />
</svelte:head>

<header>
  <div class="header-inner">
    <a class="brand" href="/">PlantAlot</a>
    {#if $session}
      <nav aria-label="Main navigation">
        <a href="/plants" aria-current={page.url.pathname.startsWith('/plants') ? 'page' : undefined}>My plants</a>
        <a href="/capture" aria-current={page.url.pathname === '/capture' ? 'page' : undefined}>Identify</a>
        <a href="/leaderboard" aria-current={page.url.pathname === '/leaderboard' ? 'page' : undefined}>Leaderboard</a>
        <a href="/queue" aria-current={page.url.pathname === '/queue' ? 'page' : undefined}>Queue</a>
      </nav>
      <div class="account">
        <span>{$session.name}</span>
        <button class="link-button" onclick={logout}>Sign out</button>
        <button class="link-button" onclick={deleteAccount}>Delete account</button>
      </div>
    {/if}
  </div>
</header>
<main>
  {#if error}<p class="notice error" role="alert">{error}</p>{/if}
  {#if !ready}
    <p role="status">Restoring session...</p>
  {:else if !$session && page.url.pathname !== '/login'}
    <h1>Welcome to PlantAlot</h1>
    <p>Sign in to discover and collect plants.</p>
    <a class="button" href="/login">Sign in</a>
  {:else}
    {#if $session?.offline}<p class="notice">Your session was restored offline. Sign in again if the server rejects it.</p>{/if}
    {@render children()}
  {/if}
</main>
