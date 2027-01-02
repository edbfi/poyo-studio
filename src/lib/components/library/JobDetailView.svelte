<script lang="ts">
// Biome's formatter is off for this file: it inserts whitespace that changes the rendered page.
import { untrack } from 'svelte';
import AppIcon from '#lib/components/ui/AppIcon.svelte';
import Badge from '#lib/components/ui/Badge.svelte';
import LinkButton from '#lib/components/ui/LinkButton.svelte';
import { requestStopRetries } from '#lib/features/generation/stop-retries.js';
import { downloadCopy } from '#lib/features/library/attachment-request.js';
import type {
  ImageJobNavigationDto,
  JobDetailDto,
  LocalDeleteChoice
} from '#lib/features/library/contracts.js';
import {
  attentionDescription,
  byteSizeLabel,
  dateTimeLabel,
  elapsedLabel,
  mediaFrameAspectRatio,
  retryAttemptLabel
} from '#lib/features/library/presentation.js';
import { goto, invalidate, invalidateAll } from '$app/navigation';
import MediaPreview from './MediaPreview.svelte';
import StatusBadge from './StatusBadge.svelte';

interface Props {
  job: JobDetailDto;
  imageNavigation: ImageJobNavigationDto | null;
}

let { job, imageNavigation }: Props = $props();
let pending = $state<string | null>(null);
let feedback = $state('');
let tags = $state(untrack(() => job.tags.join(', ')));
let deleteChoices = $state<Record<string, LocalDeleteChoice>>({});
let promptExpanded = $state(false);
let promptCopyStatus = $state('');
let downloadRequests = $state(new Map<string, string>());
let promptCanCollapse = $derived((job.prompt?.length ?? 0) > 220);
const historyPageSize = 20;
let visibleHistoryCount = $state(historyPageSize);
let visibleHistory = $derived(job.history.slice(0, visibleHistoryCount));
const initialComparison = untrack(() => job.outputs.slice(0, 2).map((output) => output.outputId));
let comparisonLeftId = $state(initialComparison[0] ?? '');
let comparisonRightId = $state(initialComparison[1] ?? initialComparison[0] ?? '');
let comparisonLeft = $derived(
  job.outputs.find((output) => output.outputId === comparisonLeftId) ?? job.outputs[0]
);
let comparisonRight = $derived(
  job.outputs.find((output) => output.outputId === comparisonRightId) ?? job.outputs[1]
);
let requestedAspectRatio = $derived(job.requestedAspectRatio);
function costLabel(): string {
  if (job.cost.kind === 'not-submitted') return 'Not submitted · 0 cr';
  if (job.cost.kind === 'charge') return `Charged ${job.cost.credits} cr`;
  if (job.cost.kind === 'estimate') return `Estimated ${job.cost.credits} cr`;
  return 'Unavailable';
}

async function post(path: string, body: Record<string, unknown> = {}): Promise<Response> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as {
      error?: { message?: string };
      message?: string;
    };
    throw new Error(
      payload.error?.message ?? payload.message ?? `Request failed (${response.status}).`
    );
  }
  return response;
}

async function action(name: string, callback: () => Promise<void>): Promise<void> {
  pending = name;
  feedback = '';
  try {
    await callback();
  } catch (error) {
    feedback = error instanceof Error ? error.message : 'The action failed.';
  } finally {
    pending = null;
  }
}

function requestDownloadCopy(outputId: string): void {
  if (pending) return;
  pending = `download-copy:${outputId}`;
  feedback = '';
  void downloadCopy(outputId, {
    onaccepted: ({ requestedAt }) => {
      downloadRequests = new Map(downloadRequests).set(outputId, requestedAt);
      feedback = 'Download copy requested.';
      pending = null;
    },
    oninvalidate: () => invalidate('app:jobs-activity'),
    onerror: () => {
      feedback = 'Download copy request failed.';
      pending = null;
    }
  });
}

function refresh(): void {
  void action('refresh', async () => {
    await post(`/api/jobs/${job.id}/refresh`);
    feedback = 'The authoritative Poyo status was refreshed.';
    await invalidateAll();
  });
}

function rerun(): void {
  if (
    !confirm('Create and submit a new paid job with these settings? This may spend Poyo credits.')
  )
    return;
  void action('rerun', async () => {
    const storageKey = `poyo-paid-action:rerun:${job.id}`;
    const actionId = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
    sessionStorage.setItem(storageKey, actionId);
    const response = await post(`/api/jobs/${job.id}/rerun`, {
      acknowledgeNewPaidJob: true,
      actionId
    });
    const result = (await response.json()) as { job: { id: string } };
    sessionStorage.removeItem(storageKey);
    await goto(`/jobs/${result.job.id}`);
  });
}

function retryAmbiguous(): void {
  if (
    !confirm(
      'Poyo may already have accepted the original paid request. Submit a linked new job anyway? This can spend credits twice.'
    )
  )
    return;
  void action('retry-ambiguous', async () => {
    const storageKey = `poyo-paid-action:ambiguous:${job.id}`;
    const actionId = sessionStorage.getItem(storageKey) ?? crypto.randomUUID();
    sessionStorage.setItem(storageKey, actionId);
    const response = await post(`/api/jobs/${job.id}/retry-ambiguous`, {
      acknowledgeDuplicateSpendRisk: true,
      actionId
    });
    const result = (await response.json()) as { job: { id: string } };
    sessionStorage.removeItem(storageKey);
    await goto(`/jobs/${result.job.id}`);
  });
}

function retryDownload(outputId: string): void {
  void action(`retry-${outputId}`, async () => {
    await post(`/api/jobs/${job.id}/outputs/${outputId}/retry`);
    feedback = 'Download retry queued. The generation itself was not resubmitted.';
    await invalidateAll();
  });
}

function toggle(kind: 'favorite' | 'pin', value: boolean): void {
  void action(kind, async () => {
    await post(`/api/library/${job.id}/${kind}`, {
      [kind === 'favorite' ? 'favorite' : 'pinned']: value
    });
    await invalidateAll();
  });
}

function saveTags(): void {
  void action('tags', async () => {
    const response = await post(`/api/library/${job.id}/tags`, { tags: tags.split(',') });
    const result = (await response.json()) as { tags: string[] };
    tags = result.tags.join(', ');
    feedback = 'Tags saved.';
    await invalidateAll();
  });
}

async function copyPrompt(): Promise<void> {
  if (job.prompt === null) return;
  try {
    await navigator.clipboard.writeText(job.prompt);
    promptCopyStatus = 'Prompt copied.';
  } catch {
    promptCopyStatus = 'The browser did not allow clipboard access.';
  }
}

function stopRetries(): void {
  if(pending) return;
  void action('stop-retries',async()=>{
    await requestStopRetries(job.id,(path)=>post(path));
    feedback='Future retries stopped. Already dispatched work may continue and be charged.';
    await invalidateAll();
  });
}

function removeOutput(outputId: string): void {
  const choice = deleteChoices[outputId] ?? 'file';
  const consequence =
    choice === 'file'
      ? 'the local file'
      : choice === 'metadata'
        ? 'the local output record (the file will remain on disk)'
        : 'the local file and its metadata';
  if (!confirm(`Permanently remove ${consequence}? This does not delete anything from Poyo.`))
    return;
  void action(`delete-${outputId}`, async () => {
    await post(`/api/library/${job.id}/outputs/${outputId}/delete`, { choice });
    feedback = 'Local deletion completed. No remote deletion was requested.';
    await invalidateAll();
  });
}
</script>

<div class="route-shell">
  <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
    <a href="/jobs" class="focus-ring inline-flex w-fit items-center gap-1 rounded text-xs font-semibold text-muted-foreground hover:text-foreground">← Back to jobs</a>
    {#if imageNavigation}
      <nav class="grid w-full grid-cols-2 gap-2 sm:w-auto" aria-label="Image job chronology">
        {#if imageNavigation.previous}
          <a
            href={`/jobs/${imageNavigation.previous.jobId}`}
            aria-label={`Previous image: ${imageNavigation.previous.displayName}`}
            class="focus-ring group grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded border border-border bg-card px-3 py-2 text-left no-underline hover:bg-muted sm:w-48"
          >
            <AppIcon name="chevron-right" size={15} class="rotate-180 text-muted-foreground group-hover:text-foreground" />
            <span class="min-w-0">
              <span class="block text-xs font-semibold">Previous image</span>
              <span class="block truncate text-[0.6875rem] text-muted-foreground">{imageNavigation.previous.displayName} · {dateTimeLabel(imageNavigation.previous.createdAt)}</span>
            </span>
          </a>
        {:else}
          <button
            type="button"
            disabled
            aria-label="Previous image unavailable"
            class="grid min-w-0 cursor-not-allowed grid-cols-[auto_minmax(0,1fr)] items-center gap-2 rounded border border-border/70 bg-muted/40 px-3 py-2 text-left opacity-60 sm:w-48"
          >
            <AppIcon name="chevron-right" size={15} class="rotate-180" />
            <span class="min-w-0">
              <span class="block text-xs font-semibold">Previous image</span>
              <span class="block truncate text-[0.6875rem] text-muted-foreground">No earlier image</span>
            </span>
          </button>
        {/if}
        {#if imageNavigation.next}
          <a
            href={`/jobs/${imageNavigation.next.jobId}`}
            aria-label={`Next image: ${imageNavigation.next.displayName}`}
            class="focus-ring group grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded border border-border bg-card px-3 py-2 text-right no-underline hover:bg-muted sm:w-48"
          >
            <span class="min-w-0">
              <span class="block text-xs font-semibold">Next image</span>
              <span class="block truncate text-[0.6875rem] text-muted-foreground">{imageNavigation.next.displayName} · {dateTimeLabel(imageNavigation.next.createdAt)}</span>
            </span>
            <AppIcon name="chevron-right" size={15} class="text-muted-foreground group-hover:text-foreground" />
          </a>
        {:else}
          <button
            type="button"
            disabled
            aria-label="Next image unavailable"
            class="grid min-w-0 cursor-not-allowed grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded border border-border/70 bg-muted/40 px-3 py-2 text-right opacity-60 sm:w-48"
          >
            <span class="min-w-0">
              <span class="block text-xs font-semibold">Next image</span>
              <span class="block truncate text-[0.6875rem] text-muted-foreground">No later image</span>
            </span>
            <AppIcon name="chevron-right" size={15} />
          </button>
        {/if}
      </nav>
    {/if}
  </div>
  <header class="mt-4 flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
    <div class="min-w-0">
      <p class="eyebrow-label">{job.provider} · {job.workflow}</p>
      <h1 class="mt-1 text-2xl font-semibold tracking-tight">{job.displayName}</h1>
      <div class="mt-3 flex flex-wrap items-center gap-2"><StatusBadge localOutcome={job.localOutcome ?? null} localPhase={job.localPhase} remoteStatus={job.remoteStatus} attentionCode={job.attentionCode} /><Badge>{job.publicModelId}</Badge>{#if job.poyoTaskLinked}<Badge tone="info">Poyo task linked</Badge>{/if}</div>
    </div>
    <div class="flex flex-wrap gap-2">
      <LinkButton href={`/studio/${job.modality}?fromJob=${job.id}`} variant="outline">Edit in studio</LinkButton>
      {#if job.poyoTaskLinked}<button type="button" onclick={refresh} disabled={pending !== null} class="focus-ring inline-flex min-h-9 items-center gap-2 rounded border border-border px-3 text-sm font-semibold"><AppIcon name="refresh" size={15} /> Refresh status</button>{/if}
      {#if job.attentionCode === 'submission_unknown'}
        <button type="button" onclick={retryAmbiguous} disabled={pending !== null} class="focus-ring min-h-9 rounded bg-warning px-3 text-sm font-semibold text-warning-foreground">Acknowledge risk and retry</button>
      {:else if !(job.attentionCode === 'ip_guard_blocked' && job.poyoTaskLinked)}
        <button type="button" onclick={rerun} disabled={pending !== null} class="focus-ring min-h-9 rounded bg-primary px-3 text-sm font-semibold text-primary-foreground">Run again</button>
      {/if}
    </div>
  </header>

  {#if job.automaticRetry}
    <section class="mt-4 rounded border border-border p-4 text-sm">
      <p>Attempt {job.automaticRetry.ordinal+1} of {job.automaticRetry.maxRetries+1} · {job.automaticRetry.state.replaceAll('_',' ')}</p>
      <p>Chain charges reported: {job.automaticRetry.chargedCredits} cr{job.automaticRetry.unknownCharges ? ` · ${job.automaticRetry.unknownCharges} charge(s) pending or unknown` : ''}</p>
      {#if job.automaticRetry.nextRetryAt}<p>Retry {job.automaticRetry.retriesUsed+1} of {job.automaticRetry.maxRetries} scheduled for {dateTimeLabel(job.automaticRetry.nextRetryAt)}</p>{/if}
      {#if job.automaticRetry.reason}<p>{job.automaticRetry.reason.replaceAll('-',' ')}</p>{/if}
      <ol class="mt-2 space-y-1">{#each job.retryAttempts ?? [] as attempt (attempt.id)}<li><a class="underline" href={`/jobs/${attempt.id}`}>Attempt {attempt.ordinal+1}</a> · {retryAttemptLabel(attempt)}</li>{/each}</ol>
      <a class="underline" href={`/jobs/${job.automaticRetry.rootId}`}>Root generation</a>
      {#if job.automaticRetry.state==='running'}<button type="button" onclick={stopRetries} disabled={pending !== null} class="focus-ring ml-3 underline">{pending==='stop-retries' ? 'Stopping…' : 'Stop future retries'}</button><p class="mt-2 text-muted-foreground">Already dispatched work may continue and be charged.</p>{/if}
    </section>
  {/if}
  {#if job.attentionCode === 'submission_unknown'}<div class="mt-4 rounded border border-warning/40 bg-warning/10 p-4 text-sm"><strong>Submission outcome is unknown.</strong> Status checks are safe. A new paid retry is available only after you explicitly accept the risk that Poyo may charge for both requests.</div>{/if}
  {#if job.attentionCode === 'ip_guard_blocked'}
    <div class="mt-4 rounded border border-warning/40 bg-warning/10 p-4 text-sm">
      <strong>{job.poyoTaskLinked ? 'Monitoring paused by IP guard.' : job.ipGuardReason === 'unavailable' ? 'IP check unavailable.' : job.ipGuardReason === 'misconfigured' ? 'IP guard settings invalid.' : 'Blocked by IP guard.'}</strong>
      <p class="mt-1 leading-6">{attentionDescription(job.attentionCode, job.ipGuardReason ?? null, job.poyoTaskLinked)}</p>
      <a href="/settings#public-ip-guard" class="focus-ring mt-2 inline-block rounded font-semibold underline underline-offset-2">Review IP guard settings</a>
    </div>
  {/if}
  {#if feedback}<p class="mt-4 rounded border border-border bg-muted px-4 py-3 text-sm" role="status">{feedback}</p>{/if}

  <div class="mt-6 grid gap-8 xl:grid-cols-[minmax(0,1.45fr)_minmax(18rem,0.55fr)]">
    <main>
      <section aria-labelledby="outputs-heading">
        <div class="flex items-end justify-between gap-3"><div><p class="eyebrow-label">Media</p><h2 id="outputs-heading" class="mt-1 text-base font-semibold">{job.outputs.length} {job.outputs.length === 1 ? 'output' : 'outputs'}</h2></div><span class="text-xs text-muted-foreground">{job.verifiedOutputCount} verified locally</span></div>
        {#if job.outputs.length}
          {#if job.outputs.length > 1}
            <section class="mt-4 rounded-lg border border-border bg-muted/40 p-4" aria-labelledby="comparison-heading">
              <div class="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p class="eyebrow-label">Same generation</p>
                  <h3 id="comparison-heading" class="mt-1 text-sm font-semibold">Compare related outputs</h3>
                </div>
                <div class="grid grid-cols-2 gap-2">
                  <label class="grid gap-1 text-xs font-semibold">
                    Output A
                    <select bind:value={comparisonLeftId} class="focus-ring h-8 rounded border border-input bg-background px-2 text-xs">
                      {#each job.outputs as output (output.outputId)}<option value={output.outputId}>Output {output.outputOrder + 1}</option>{/each}
                    </select>
                  </label>
                  <label class="grid gap-1 text-xs font-semibold">
                    Output B
                    <select bind:value={comparisonRightId} class="focus-ring h-8 rounded border border-input bg-background px-2 text-xs">
                      {#each job.outputs as output (output.outputId)}<option value={output.outputId}>Output {output.outputOrder + 1}</option>{/each}
                    </select>
                  </label>
                </div>
              </div>
              <div class="mt-4 grid gap-3 sm:grid-cols-2">
                {#if comparisonLeft}
                  <div>
                    <p class="mb-2 text-xs font-semibold">A · Output {comparisonLeft.outputOrder + 1}</p>
                    <div class="overflow-hidden rounded" style={`aspect-ratio: ${mediaFrameAspectRatio(comparisonLeft.pixelWidth, comparisonLeft.pixelHeight, comparisonLeft.aspectRatio ?? requestedAspectRatio)};`}>
                      <MediaPreview mediaKind={comparisonLeft.mediaKind} src={comparisonLeft.mediaUrl} alt={`${job.displayName} comparison output A`} fit="contain" class="size-full" controls={comparisonLeft.mediaKind === 'video'} viewable />
                    </div>
                  </div>
                {/if}
                {#if comparisonRight}
                  <div>
                    <p class="mb-2 text-xs font-semibold">B · Output {comparisonRight.outputOrder + 1}</p>
                    <div class="overflow-hidden rounded" style={`aspect-ratio: ${mediaFrameAspectRatio(comparisonRight.pixelWidth, comparisonRight.pixelHeight, comparisonRight.aspectRatio ?? requestedAspectRatio)};`}>
                      <MediaPreview mediaKind={comparisonRight.mediaKind} src={comparisonRight.mediaUrl} alt={`${job.displayName} comparison output B`} fit="contain" class="size-full" controls={comparisonRight.mediaKind === 'video'} viewable />
                    </div>
                  </div>
                {/if}
              </div>
            </section>
          {/if}
          <div class="mt-4 grid gap-5 sm:grid-cols-2">
            {#each job.outputs as output (output.outputId)}
              {@const copyRequestedAt = downloadRequests.get(output.outputId) ?? output.downloadCopyRequestedAt}
              <article class="overflow-hidden rounded-lg border border-border bg-card">
                <div class="relative" style={`aspect-ratio: ${mediaFrameAspectRatio(output.pixelWidth, output.pixelHeight, output.aspectRatio ?? requestedAspectRatio)};`}>
                  <MediaPreview mediaKind={output.mediaKind} src={output.mediaUrl} alt={`${job.displayName} output ${output.outputOrder + 1}`} fit="contain" class="size-full" controls={output.mediaKind === 'video'} viewable />
                  {#if copyRequestedAt}
                    <span
                      class="absolute right-2 bottom-2 z-10 inline-flex size-7 items-center justify-center rounded-full border border-success/40 bg-background/90 text-success shadow-[var(--shadow-sm)]"
                      role="img"
                      aria-label={`Download copy requested ${dateTimeLabel(copyRequestedAt)}`}
                      title={`Download copy requested ${dateTimeLabel(copyRequestedAt)}`}
                    >✓<span class="sr-only">Download</span></span>
                  {/if}
                </div>
                <div class="p-4">
                  <div class="flex flex-wrap items-center justify-between gap-2"><p class="text-sm font-semibold">Output {output.outputOrder + 1}</p><Badge tone={output.localAvailable ? 'success' : output.downloadState === 'failed' ? 'danger' : 'warning'}>{output.downloadState}</Badge></div>
                  <dl class="mt-3 grid grid-cols-2 gap-3 text-xs"><div><dt class="text-muted-foreground">File</dt><dd class="mt-1 truncate font-medium">{output.fileName ?? 'No local file'}</dd></div><div><dt class="text-muted-foreground">Size</dt><dd class="mt-1 font-medium">{output.byteSize === null ? '—' : byteSizeLabel(output.byteSize)}</dd></div><div><dt class="text-muted-foreground">Dimensions</dt><dd class="mt-1 font-medium">{output.pixelWidth && output.pixelHeight ? `${output.pixelWidth} × ${output.pixelHeight}` : '—'}</dd></div><div><dt class="text-muted-foreground">Remote</dt><dd class="mt-1 font-medium">{output.remoteHost ?? 'Unavailable'}</dd></div></dl>
                  <div class="mt-4 flex flex-wrap gap-2">
                    {#if output.localAvailable}
                      <a href={output.mediaUrl ?? '#'} target="_blank" rel="noreferrer" class="focus-ring rounded border border-border px-2.5 py-1.5 text-xs font-semibold">Open in browser</a>
                      <button type="button" onclick={() => requestDownloadCopy(output.outputId)} disabled={pending !== null} class="focus-ring rounded border border-border px-2.5 py-1.5 text-xs font-semibold">Download copy</button>
                    {/if}
                    {#if output.remoteAvailable && !output.localAvailable}<button type="button" onclick={() => retryDownload(output.outputId)} disabled={pending !== null} class="focus-ring rounded border border-border px-2.5 py-1.5 text-xs font-semibold">Download again</button>{/if}
                    {#if output.remoteAvailable && output.mediaKind === 'image'}
                      <LinkButton href={`/studio/image?fromJob=${job.id}&sourceOutput=${output.outputId}`} variant="ghost">Remix image</LinkButton>
                      <LinkButton href={`/studio/video?fromJob=${job.id}&sourceOutput=${output.outputId}`} variant="ghost">Animate in Video Studio</LinkButton>
                    {:else if output.remoteAvailable}
                      <LinkButton href={`/studio/video?fromJob=${job.id}&sourceOutput=${output.outputId}`} variant="ghost">Remix video</LinkButton>
                    {/if}
                  </div>
                  <details class="mt-4 border-t border-border pt-3"><summary class="cursor-pointer text-xs font-semibold">Local deletion</summary><p class="mt-2 text-xs leading-5 text-muted-foreground">Removing metadata can leave an untracked file. No option here deletes remote Poyo data.</p><div class="mt-2 flex gap-2"><select aria-label={`Deletion consequence for output ${output.outputOrder + 1}`} value={deleteChoices[output.outputId] ?? 'file'} onchange={(event) => (deleteChoices[output.outputId] = event.currentTarget.value as LocalDeleteChoice)} class="focus-ring min-w-0 flex-1 rounded border border-input bg-background px-2 text-xs"><option value="file">File only</option><option value="metadata">Metadata only</option><option value="both">File + metadata</option></select><button type="button" onclick={() => removeOutput(output.outputId)} disabled={pending !== null} class="focus-ring rounded border border-destructive/40 px-2.5 text-xs font-semibold text-destructive">Remove</button></div></details>
                </div>
              </article>
            {/each}
          </div>
        {:else}<p class="mt-4 rounded bg-muted p-4 text-sm text-muted-foreground">No output records are available for this generation.</p>{/if}
      </section>

      <section aria-labelledby="history-heading" class="mt-8 border-t border-border pt-6">
        <div class="flex flex-wrap items-end justify-between gap-2"><div><p class="eyebrow-label">Lifecycle</p><h2 id="history-heading" class="mt-1 text-base font-semibold">Status history</h2></div><p class="text-xs text-muted-foreground">Showing {Math.min(visibleHistoryCount, job.history.length)} of {job.history.length}</p></div>
        <ol class="mt-4 space-y-0 border-l border-border pl-5">
          {#each visibleHistory as event (event.eventId)}<li class="relative pb-5"><span class="absolute top-1 -left-[1.47rem] size-2 rounded-full bg-border"></span><div class="flex flex-wrap items-baseline justify-between gap-2"><p class="text-sm font-semibold">{event.eventType.replaceAll('.', ' ')}</p><time class="text-xs text-muted-foreground" datetime={event.observedAt}>{dateTimeLabel(event.observedAt)}</time></div><p class="mt-1 text-xs text-muted-foreground">{event.authority === 'poyo' ? 'Poyo observation' : 'Local event'} · {event.localPhase} · {event.remoteStatus}{event.progress !== null ? ` · ${Math.round(event.progress)}%` : ''}</p>
            {#if event.providerDiagnostic}
              <details class="mt-2 text-xs"><summary class="cursor-pointer font-semibold">Provider diagnostics</summary><p class="mt-2 text-muted-foreground">Arbitrary provider messages are omitted for privacy. These observations do not establish retry eligibility or billing.</p><pre class="mt-2 overflow-x-auto rounded bg-muted p-3">{JSON.stringify(event.providerDiagnostic, null, 2)}</pre></details>
            {/if}
          </li>{/each}
        </ol>
        {#if visibleHistoryCount < job.history.length}<button type="button" class="focus-ring rounded border border-border px-3 py-2 text-xs font-semibold" onclick={() => (visibleHistoryCount += historyPageSize)}>Show 20 older events</button>{/if}
      </section>
    </main>

    <aside class="space-y-6">
      <section class="border-b border-border pb-5"><p class="eyebrow-label">Summary</p><dl class="mt-3 grid grid-cols-2 gap-4 text-xs"><div><dt class="text-muted-foreground">Created</dt><dd class="mt-1 font-medium tabular-nums">{dateTimeLabel(job.createdAt)}</dd></div><div><dt class="text-muted-foreground">Elapsed</dt><dd class="mt-1 font-medium tabular-nums">{elapsedLabel(job.startedAt ?? job.createdAt, job.completedAt)}</dd></div><div><dt class="text-muted-foreground">Credits</dt><dd class="mt-1 font-medium tabular-nums">{costLabel()}</dd></div><div><dt class="text-muted-foreground">Last check</dt><dd class="mt-1 font-medium tabular-nums">{job.lastPolledAt ? dateTimeLabel(job.lastPolledAt) : 'Never'}</dd></div></dl></section>
      <section class="border-b border-border pb-5"><p class="eyebrow-label">Organize</p><div class="mt-3 flex flex-wrap gap-2"><button type="button" onclick={() => toggle('favorite', !job.outputs.some((output) => output.favorite))} disabled={pending !== null} class="focus-ring inline-flex min-h-8 items-center gap-2 rounded border border-border px-3 text-xs font-semibold"><AppIcon name="heart" size={14} /> {job.outputs.some((output) => output.favorite) ? 'Unfavorite' : 'Favorite'}</button><button type="button" onclick={() => toggle('pin', !job.outputs.some((output) => output.pinned))} disabled={pending !== null} class="focus-ring min-h-8 rounded border border-border px-3 text-xs font-semibold">{job.outputs.some((output) => output.pinned) ? 'Unpin' : 'Pin'}</button></div><label class="mt-4 block text-xs font-semibold" for="job-tags">Tags, comma separated</label><div class="mt-2 flex gap-2"><input id="job-tags" bind:value={tags} class="focus-ring min-w-0 flex-1 rounded border border-input bg-background px-3 text-sm" /><button type="button" onclick={saveTags} disabled={pending !== null} class="focus-ring rounded border border-border px-3 text-xs font-semibold">Save</button></div></section>
      <section class="border-b border-border pb-5">
        <div class="flex items-center justify-between gap-2">
          <p class="eyebrow-label">Prompt</p>
          {#if job.prompt !== null}
            <button type="button" onclick={() => void copyPrompt()} class="focus-ring grid size-7 shrink-0 place-items-center rounded border border-border text-muted-foreground hover:bg-muted hover:text-foreground" aria-label="Copy full prompt" title="Copy full prompt"><AppIcon name={promptCopyStatus === 'Prompt copied.' ? 'success' : 'copy'} size={13} /></button>
          {/if}
        </div>
        <p id="job-prompt" class={`mt-3 break-all whitespace-pre-wrap text-sm leading-6 ${promptCanCollapse && !promptExpanded ? 'line-clamp-4' : ''}`}>{job.prompt ?? 'No prompt stored.'}</p>
        {#if promptCanCollapse}
          <button type="button" class="focus-ring mt-2 rounded text-xs font-semibold text-muted-foreground hover:text-foreground" aria-controls="job-prompt" aria-expanded={promptExpanded} onclick={() => (promptExpanded = !promptExpanded)}>{promptExpanded ? 'Show less' : 'Show full prompt'}</button>
        {/if}
        <p class="sr-only" role="status" aria-live="polite">{promptCopyStatus}</p>
      </section>
      {#if job.inputs.length}
        <section class="border-b border-border pb-5">
          <p class="eyebrow-label">Inputs</p>
          <ul class="mt-3 space-y-3">
            {#each job.inputs as input}
              <li class="min-w-0 text-xs">
                <p class="font-semibold">{input.role} · {input.mediaKind}</p>
                {#if input.originalName && input.neutralUploadName}
                  <p class="mt-1 flex min-w-0 items-center gap-1 text-muted-foreground" role="group" aria-label={`${input.originalName} uploaded to Poyo as ${input.neutralUploadName}`}>
                    <span class="truncate" title={input.originalName}>{input.originalName}</span>
                    <span aria-hidden="true">→</span>
                    <span class="truncate font-mono" title={input.neutralUploadName}>{input.neutralUploadName}</span>
                  </p>
                {:else}
                  <p class="mt-1 truncate text-muted-foreground" title={input.sourceLabel}>{input.sourceLabel}</p>
                {/if}
                <p class="mt-1 text-muted-foreground">{input.availability}</p>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
      {#if job.configuration.length}
        <section class="border-b border-border pb-5">
          <p class="eyebrow-label">Submitted configuration</p>
          <dl class="mt-3 grid grid-cols-2 gap-3 text-xs">
            {#each job.configuration as field (field.key)}
              <div><dt class="text-muted-foreground">{field.label}</dt><dd class="mt-1 font-mono font-medium">{field.value}</dd></div>
            {/each}
          </dl>
        </section>
      {/if}
      <p class="text-xs leading-5 text-muted-foreground">Local job <code>{job.id}</code>{#if job.poyoTaskLinked}<br />Poyo task linked{/if}</p>
    </aside>
  </div>
</div>
