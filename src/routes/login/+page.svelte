<script>
  import { goto } from '$app/navigation';
  import { signIn, session, sessionNotice } from '#lib/session.js';
  import { register } from '#lib/api.js';
  import { allQueue, unblockAuth } from '#lib/storage.js';
  import { syncQueue } from '#lib/queue.js';

  let registering = $state(false);
  let name = $state('');
  let email = $state('');
  let password = $state('');
  let confirmation = $state('');
  let error = $state('');
  let busy = $state(false);

  async function submit(event) {
    event.preventDefault();
    error = '';
    busy = true;
    try {
      if (registering) {
        if (password !== confirmation) throw new Error('Passwords do not match.');
        await register(name, email, password);
      }
      await signIn(email, password);
      let waiting;
      try {
        await unblockAuth($session.userId);
        await syncQueue();
        waiting = (await allQueue($session.userId)).find((item) => item.status === 'identified');
      } catch (e) {
        await goto(`/queue?syncError=${encodeURIComponent(e.message)}`);
        return;
      }
      await goto(waiting ? `/queue/${waiting.id}` : '/plants');
    } catch (e) { error = e.message; }
    finally { busy = false; }
  }
</script>

{#if $session}
  <h1>Already signed in</h1>
  <a href="/plants">Go to my plants</a>
{:else}
  <h1>{registering ? 'Create account' : 'Sign in'}</h1>
  {#if $sessionNotice}<p class="notice error" role="alert">{$sessionNotice}</p>{/if}
  {#if error}<p class="notice error" role="alert">{error}</p>{/if}
  <form onsubmit={submit}>
    {#if registering}
      <label for="name">Name</label>
      <input id="name" autocomplete="name" bind:value={name} required />
    {/if}
    <label for="email">Email</label>
    <input id="email" type="email" autocomplete="email" bind:value={email} required />
    <label for="password">Password</label>
    <input id="password" type="password" autocomplete={registering ? 'new-password' : 'current-password'} bind:value={password} required />
    {#if registering}
      <label for="confirm">Confirm password</label>
      <input id="confirm" type="password" autocomplete="new-password" bind:value={confirmation} required />
    {/if}
    <button disabled={busy}>{busy ? 'Please wait...' : registering ? 'Register' : 'Sign in'}</button>
  </form>
  <p><button onclick={() => { registering = !registering; error = ''; }}>{registering ? 'Use an existing account' : 'Create an account'}</button></p>
{/if}
