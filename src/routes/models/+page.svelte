<script lang="ts">
import AppIcon from '#lib/components/ui/AppIcon.svelte';
import Badge from '#lib/components/ui/Badge.svelte';
import { dateLabel } from '#lib/features/library/presentation.js';
import type { PageData } from './$types';

let { data }: { data: PageData } = $props();
</script>

<svelte:head>
  <title>Models · Poyo Local Studio</title>
  <meta name="description" content="Search the audited Poyo image and video model catalogue.">
</svelte:head>

<div class="route-shell">
  <section aria-labelledby="model-catalogue-heading">
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="eyebrow-label">Audited capabilities</p>
        <h2 id="model-catalogue-heading" class="mt-1 text-base font-semibold tracking-tight">
          Model catalogue
        </h2>
        <p class="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
          The models and workflows you can choose in the studios, as documented by Poyo on
          {dateLabel(data.registry.verifiedAt)}.
        </p>
      </div>
      <Badge tone="neutral">
        {data.models.length}
        {data.models.length === 1 ? 'entry' : 'entries'}
      </Badge>
    </div>

    <form action="/models" method="GET" class="relative mt-5 border-y border-border py-3">
      <label for="model-search" class="sr-only">Search models</label>
      <AppIcon
        name="search"
        size={16}
        class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
      />
      <input
        id="model-search"
        name="q"
        type="search"
        value={data.query}
        class="focus-ring h-9 w-full rounded-[var(--radius)] border border-input bg-background pr-3 pl-9 text-sm"
        placeholder="Search name, provider, model ID or workflow"
      >
    </form>

    {#if data.models.length}
      <ul class="list-none divide-y divide-border p-0">
        {#each data.models as model (model.key)}
          <li class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
            <div class="min-w-0">
              <h3 class="text-sm font-semibold">{model.displayName}</h3>
              <p class="mt-1 text-xs break-words text-muted-foreground">
                {model.provider}
                · <code>{model.publicModelId}</code>
              </p>
            </div>
            <div class="flex flex-wrap gap-1.5">
              <Badge tone={model.modality === 'image' ? 'info' : 'experimental'}>
                {model.modality}
              </Badge>
              <Badge tone="neutral">{model.workflow}</Badge>
            </div>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="py-12 text-center text-sm text-muted-foreground">No models match this search.</p>
    {/if}
  </section>
</div>
