# Setup and operation

Set variables in the environment or in a `.env` file in the project folder, then restart the app. [`.env.example`](../.env.example) is a starting point. Never commit `.env`.

## API key

Enter the key during setup or later in Settings. It is stored unencrypted in `data/secrets/poyo-api-key`, and is never sent back to the browser. On Linux and macOS, only your user can read the file.

To keep it out of the data folder, set `POYO_API_KEY` instead. Remove a saved key in Settings first: while the variable is set, the app can't change or remove it.

## Data

Everything is in `data` in the project folder: database, media, uploads, logs and API key. Set `PLS_APP_DATA_DIR` to use another folder.

To back up, stop the app and copy the whole folder. Keep the copy private, as it can include the key. To restore, stop the app and replace the folder with the copy.

## Retries and cost

Turn on automatic retries in Settings, and choose 1 to 5 extra attempts. The default is 3, so one generation can become 4 paid jobs.

| What happened | Automatic retry |
| --- | --- |
| The generation failed or was cancelled at Poyo.ai | Yes, even if the attempt was charged |
| Poyo.ai clearly rejected the request | Yes |
| The job finished, but its output is unusable | Yes, even if some files arrived |
| It is unclear whether Poyo.ai accepted the request, such as after a timeout | No |
| A status check or a download failed | No |

- **To stop:** use Stop future retries in the studio or on the job's page. An attempt already sent can still finish and be charged.
- **Turning retries off** stops all pending ones for good. Turning them on again doesn't bring them back.
- **Changing the limit** only affects new generations.
- **Retrying by hand** in Activity starts a new paid job, after you confirm. This works even with automatic retries off. With them on, the new job gets its own full set of retries.
- **Retrying a failed download** costs nothing. It doesn't generate again.

> [!WARNING]
> If the app says the submission outcome is unknown, check your Poyo.ai account before you retry. You may pay twice.

## IP guard

Turn this on in Settings to block generations, uploads, and status and balance checks while your public IPv4 address is the home address you saved, for example when a VPN is off. They are also blocked if the address can't be checked.

> [!WARNING]
> The guard has gaps. Generations and uploads wait for a fresh check, but status and balance checks can rely on one up to a minute old. Requests can still go out if a VPN drops after the check. Downloads of results and the price list are never blocked. It doesn't notice IPv6 traffic or a home address that has changed.

The app looks up your address at `api.ipify.org`. With the guard off, it does so only when you select the refresh button beside the address or Use current IP in Settings.

## Metadata in uploads

Install these tools to remove location, device and author details from local files before they are uploaded:

| For | Install |
| --- | --- |
| Images | [ExifTool](https://exiftool.org) 13.55+ and [ImageMagick](https://imagemagick.org) 7.1+ |
| Videos | ExifTool 13.55+, and [FFmpeg](https://ffmpeg.org) with ffprobe 8.1+ |

Restart the app and reload the page. Settings shows which tools it found, and lets you turn cleanup off. Without the tools or with cleanup off, files are uploaded with their metadata. With both in place, a file that can't be cleaned is refused. Files given as a web address are never cleaned. Cleanup doesn't change what can be seen or heard in the file.

## Server

Change these only if the defaults don't suit you:

| Variable | Holds | Default |
| --- | --- | --- |
| `HOST` | the address to listen on, `127.0.0.1` or `::1` | `127.0.0.1` |
| `PORT` | the port to listen on | `3000` |
| `ORIGIN` | not needed; if set, it must be the app's exact address, such as `http://127.0.0.1:3000` | none |
| `BODY_SIZE_LIMIT` | the largest request body, such as `200M`; `Infinity` for no limit | `101M` |
| `SHUTDOWN_TIMEOUT` | seconds that open requests get to finish when stopping | `1` |
| `CONNECTION_IDLE_TIMEOUT` | seconds before an idle connection closes, at most 255; `0` for never | `10` |

Any other `HOST` is refused, so the app can't be opened to your network. With `::1`, open `http://[::1]:3000`.

Start it with `bun scripts/start.ts`, not `bun run start`, which can pass on one Ctrl+C twice and stop the app before open requests finish.

## Models

Choose a model in Image Studio or Video Studio. Audio input must be a web address, as local audio can't be uploaded.

To check whether Poyo.ai has changed its models, without generating anything:

```sh
bun run registry:audit:network
```

This misses new models that are only in Poyo.ai's [model catalog](https://api.poyo.ai/v1/catalog/models?service_type=generate&limit=100), so look there too.

To update the list:

1. Run `bun scripts/discover-registry-sources.ts` to record new documentation pages.
2. Add or change the model's fields and limits in `src/lib/features/registry`.
3. Run `bun run registry:evidence:refresh`, and compare the changed files with Poyo.ai's documentation.
4. Run `bun run validate:registry`, `bun run check`, `bun run test` and `bun run build`.

## Development

Run `bun run dev` and open <http://127.0.0.1:5173>. `bun run test` needs no API key and sends no paid requests.
