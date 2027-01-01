# See My University

Explore campuses in 3D. Walk through [Denison University](https://seemyuniversity.space/denison) in Granville, Ohio, take a guided cart tour or visit [Swasey Chapel](https://seemyuniversity.space/denison/Swasey-Chapel.html).

[Browse the campus directory →](https://seemyuniversity.space/)

## Run locally

You’ll need **Bun 1.3.12** and **Python 3.12**. Both 3D models are included.

```sh
# From the repository root
bun install --frozen-lockfile
bun run dev
```

Open [http://127.0.0.1:14292](http://127.0.0.1:14292/). Restart `bun run dev` after editing a school. For homepage changes, `bun run dev:site` reuses the last campus build.

To replace the default “Denison” text with a [local wordmark](schools/denison/README.md#run-the-viewers), use `bun run dev:branded` or `bun run build:branded`.

## Test and deploy

| Command | What it does |
| --- | --- |
| `bun run test` | Tests the website and campus viewers. |
| `bun run check` | Runs tests, builds the site and performs a Wrangler dry run. |
| `bun run preview` | Serves the build at [127.0.0.1:14296](http://127.0.0.1:14296/). |

Run `bun run check` before starting the preview. In a second terminal, run `bun tests/smoke.js`. See [browser review](website/README.md#browser-review) for WebGL and mobile checks.

**Deploying a fork?** Change the Worker name and domain in [wrangler.jsonc](wrangler.jsonc) first. The default route covers all of `seemyuniversity.space`.

Sign in to Cloudflare and run `bun run deploy` to repeat the checks and publish `dist/`. Keep private files out of this directory. Set `DENISON_WORDMARK=1` only to publish the wordmark.

Verify the live site with `bun tests/smoke.js https://seemyuniversity.space/` or substitute your own URL.

## Guides

[Add a school](website/README.md#add-a-school) · [Run the Denison viewers](schools/denison/README.md) · [Edit the Blender models](schools/denison/blender/README.md)

## License

[MIT](LICENSE) for original work, with a [separate MIT notice for Denison](schools/denison/LICENSE). [Third-party assets and marks](schools/denison/README.md#credits) retain their own terms. This independent project claims no university endorsement.
