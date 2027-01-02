<p align="center">
  <img src="static/poyo-local-studio-logo.svg" alt="poyo-studio logo" width="160" height="160">
</p>

<h1 align="center">poyo-studio</h1>

<p align="center">
  <strong>A local image and video studio for Poyo.ai</strong>
</p>

<p align="center">
  <a href="https://github.com/edbfi/poyo-studio/actions/workflows/ci.yml?query=branch%3Amain"><img src="https://img.shields.io/github/actions/workflow/status/edbfi/poyo-studio/ci.yml?branch=main&amp;event=push&amp;label=CI&amp;style=flat" alt="CI"></a>
  <a href="https://github.com/oven-sh/bun" title="Bun source"><img src="https://img.shields.io/badge/Bun-000000?style=flat&amp;logo=bun&amp;logoColor=white" alt="Bun"></a>
  <a href="https://github.com/microsoft/TypeScript" title="TypeScript source"><img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat&amp;logo=typescript&amp;logoColor=white" alt="TypeScript"></a>
  <a href="https://github.com/sveltejs/kit" title="SvelteKit source"><img src="https://img.shields.io/badge/SvelteKit-FF3E00?style=flat&amp;logo=svelte&amp;logoColor=white" alt="SvelteKit"></a>
  <br>
  <a href="https://github.com/edbfi/poyo-studio/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-AGPL--3.0--or--later-blue?style=flat" alt="License: AGPL-3.0-or-later"></a>
</p>

Create images and videos with [Poyo.ai](https://poyo.ai) from an app on your own computer. It follows each generation, downloads the results and keeps them in a gallery you can search. It is not an official Poyo.ai client.

> [!IMPORTANT]
> **Retired.** Use [Siluet](https://github.com/edbfi/siluet) instead. Poyo Local Studio gets no more updates or security fixes. Your library doesn't move to Siluet, but its pictures and videos stay in its data folder, `data` by default.

<p align="center">
  <img src="docs/images/preview.gif" alt="A prompt is entered in Image Studio, the estimated cost appears, and the finished picture joins the gallery." width="830">
</p>

## Quick start

You need [Bun](https://bun.sh) 1.5, Git and a Poyo.ai API key.

```sh
git clone https://github.com/edbfi/poyo-studio
cd poyo-studio
bun ci
bun run build
bun scripts/start.ts
```

Open <http://127.0.0.1:3000> and follow the setup. Use this address, not `localhost`, or changes can't be saved.

Only this computer can reach the app. Your media, history and API key are in the `data` folder.

## Cost

> [!IMPORTANT]
> Every generation is a paid Poyo.ai job. The estimate shown before you start is not a spending limit, and some models have none.

Automatic retries are off. If you turn them on, one generation can become up to six paid jobs, and a failed attempt can cost credits too. See [Retries and cost](docs/setup.md#retries-and-cost).

## Privacy

- **Poyo.ai** gets your API key, prompts, settings and the files you use as input. Deleting something here doesn't delete it there.
- **api.ipify.org** sees your public IP address when you ask the app to check it, and while the optional [IP guard](docs/setup.md#ip-guard) is on.
- There is no telemetry or analytics.

Location and other metadata stay in the files you upload, unless you install the [cleanup tools](docs/setup.md#metadata-in-uploads).

[Setup and operation](docs/setup.md) also covers the API key, server settings and updating the model list.

## License

[AGPL-3.0-or-later](LICENSE). Third-party code and dependencies keep their own licenses.
