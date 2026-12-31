<script>
  import { onMount } from 'svelte';
  import { afterNavigate, goto } from '$app/navigation';
  import { page } from '$app/state';
  import { session, sessionNotice, restoreSession, signOut } from '#lib/session.js';
  import { request } from '#lib/api.js';
  import { syncQueue } from '#lib/queue.js';
  import '../style.css';

  let { children } = $props();
  let ready = $state(false);
  let error = $state('');
  let menuOpen = $state(false);
  let menuButton = $state();
  let menuPanel = $state();

  const showBottomNav = $derived(!!$session && page.route.id !== '/capture' && page.route.id !== '/queue/[id]');

  $effect(() => {
    if (ready && !$session && $sessionNotice && page.url.pathname !== '/login') {
      goto('/login', { replace: true }).catch((e) => { error = `Could not open sign in: ${e.message}`; });
    }
  });

  afterNavigate(({ type }) => {
    menuOpen = false;
    if (type !== 'enter') error = '';
  });

  function handlePointerDown(event) {
    if (menuOpen && !menuButton?.contains(event.target) && !menuPanel?.contains(event.target)) {
      menuOpen = false;
    }
  }

  function handleKeyDown(event) {
    if (menuOpen && event.key === 'Escape') {
      menuOpen = false;
      menuButton?.focus();
    }
  }

  async function sync() {
    try { await syncQueue(); } catch (e) { error = `Queue sync: ${e.message}`; }
  }

  async function logout() {
    menuOpen = false;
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

<svelte:document onpointerdown={handlePointerDown} onkeydown={handleKeyDown} />

<header>
  <div class="header-inner">
    {#if $session}
      <button
        class="menu-toggle"
        aria-label={menuOpen ? 'Close menu' : 'Open menu'}
        aria-expanded={menuOpen}
        aria-controls="app-menu"
        bind:this={menuButton}
        onclick={() => { menuOpen = !menuOpen; }}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>
    {/if}
    <a class="brand" href="/">PlantAlot</a>
    {#if $session}
      <span class="header-account">{$session.name}</span>
    {/if}
  </div>
  {#if $session}
    <nav id="app-menu" class="app-menu" aria-label="Menu" bind:this={menuPanel} hidden={!menuOpen}>
      <p class="menu-account">Signed in as <strong>{$session.name}</strong></p>
      <a href="/" onclick={() => { menuOpen = false; }}>Home</a>
      <a href="/plants" onclick={() => { menuOpen = false; }}>My plants</a>
      <a href="/capture" onclick={() => { menuOpen = false; }}>Identify</a>
      <a href="/leaderboard" onclick={() => { menuOpen = false; }}>Leaderboard</a>
      <a href="/queue" onclick={() => { menuOpen = false; }}>Photo queue</a>
      <div class="menu-actions">
        <button onclick={logout}>Sign out</button>
        <button onclick={deleteAccount}>Delete account</button>
      </div>
    </nav>
  {/if}
</header>
<main class={showBottomNav ? 'with-bottom-nav' : undefined}>
  {#if error}<p class="notice error" role="alert">{error}</p>{/if}
  {#if !ready}
    <p role="status">Restoring session...</p>
  {:else if !$session && $sessionNotice && page.url.pathname !== '/login'}
    {#if error}
      <a class="button" href="/login">Sign in</a>
    {:else}
      <p role="status">Opening sign in...</p>
    {/if}
  {:else if !$session && page.url.pathname !== '/login'}
    <h1>Welcome to PlantAlot</h1>
    <p>Sign in to discover and collect plants.</p>
    <a class="button" href="/login">Sign in</a>
  {:else}
    {#if $session?.offline}<p class="notice">Your session was restored offline. Sign in again if the server rejects it.</p>{/if}
    {@render children()}
  {/if}
</main>
{#if showBottomNav}
  <nav class="bottom-nav" aria-label="Main navigation">
    <a href="/plants" aria-current={page.url.pathname.startsWith('/plants') ? 'page' : undefined}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 19v-8M12 15c-4 0-7-2.5-7-6 4 0 7 2 7 6ZM12 11c0-4 2.5-6.5 7-6.5 0 4-2.5 6.5-7 6.5ZM5 19h14M7 19l1 3h8l1-3" />
      </svg>
      <span>My plants</span>
    </a>
    <a href="/capture" aria-current={page.url.pathname === '/capture' ? 'page' : undefined}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 7h3l1.5-2h7L17 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2Z" />
        <circle cx="12" cy="13.5" r="3.5" />
      </svg>
      <span>Identify</span>
    </a>
    <a href="/leaderboard" aria-current={page.url.pathname.startsWith('/leaderboard') ? 'page' : undefined}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M8 4h8v3c0 3-1.6 5-4 5S8 10 8 7V4ZM8 6H5v1c0 2 1.2 3 3.5 3M16 6h3v1c0 2-1.2 3-3.5 3M12 12v4M9 19h6M10 16h4l1 3H9l1-3ZM6 21h12" />
      </svg>
      <span>Leaderboard</span>
    </a>
  </nav>
{/if}
