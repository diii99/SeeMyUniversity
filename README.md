# See My University

[Explore the directory](https://seemyuniversity.space/) or open [Denison University](https://seemyuniversity.space/denison) in Granville, Ohio. Search the map, walk the campus, take the cart tour or visit [Swasey Chapel](https://seemyuniversity.space/denison/Swasey-Chapel.html).

## Run locally

Use Bun 1.3.12 and Python 3.12. The campus and chapel exports are included. From this directory run

```sh
bun install --frozen-lockfile
bun run dev
```

Open [localhost](http://127.0.0.1:14292/). For homepage-only edits after the first build, use `bun run dev:site`. Rebuild the stage and restart the server after editing a school.

The map and chapel show the See My University logo beside the school name. To include the local Denison wordmark, supply `schools/denison/map/denison-wordmark.png` and use `bun run dev:branded` or `bun run build:branded`. Both commands set `DENISON_WORDMARK=1` for that run. Without this flag, the build uses text even if the PNG is present.

| Directory | Contents |
| --- | --- |
| [website](website/README.md) | Directory, search, preview loading, shared routing and Cloudflare Worker |
| [schools/denison](schools/denison/README.md) | Standalone Bun project with its own MIT license |
| [schools/denison/map](schools/denison/map/index.html) | Campus map, geometry, navigation and cart tour |
| [schools/denison/blender](schools/denison/blender/README.md) | Editable scenes, libraries and ground masks in metres |
| [schools/denison/landmark](schools/denison/landmark/index.html) | Chapel page, miniature, materials and export tools |

## Test and deploy

```sh
bun run check
bun run preview
```

Both `bun run check` and `bun run deploy` run the tests, rebuild the site and perform a Wrangler dry run. Use `bun run test` for the tests alone.

In another terminal run `bun tests/smoke.js`. The [browser review](website/README.md#browser-review) also exercises WebGL and mobile layouts. Only the generated root `dist/` directory is served. Keep research, footage, local credentials and working files outside it. Set `DENISON_WORDMARK=1` for the deployment command only when you intend to publish the supplied mark.

[wrangler.jsonc](wrangler.jsonc) targets the **seemyuniversity** Worker and the entire **seemyuniversity.space** hostname. Forks should change both before deploying. With the intended Cloudflare account authenticated, run `bun run deploy` and then `bun tests/smoke.js https://seemyuniversity.space/`. Each deployment builds both viewers and checks the Worker bundle before uploading.

## License

[MIT](LICENSE) for original project work. Denison retains its [original MIT notice](schools/denison/LICENSE). Third-party materials and marks retain their own terms. See [school credits](schools/denison/README.md#credits). This independent project makes no claim of university endorsement.
