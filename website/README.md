# Website

The directory reads [universities.js](universities.js). The development server and [Worker](worker.js) use the same [route definitions](routes.js). Only entries with `preview: true` contribute a miniature to the homepage build. The homepage loads each miniature on demand. The map opens on its own page.

| Address | Result |
| --- | --- |
| `/` | Campus directory |
| `/denison` | Map with its base URL set at build time |
| `/denison/` and `/denison/index.html` | Permanent redirect preserving the query string |
| `/denison/Swasey-Chapel` and `/denison/Swasey-Chapel.html` | Same chapel viewer |
| Unknown school or missing asset | HTTP 404 |

The build verifies every staged file against its SHA-256 manifest. Cloudflare serves matching assets directly. Only Vite bundles and resources with versioned filenames receive a one-year immutable cache policy. HTML and the stable names of streamed map layers can revalidate.

## Add a school

1. Create a Bun package in `schools/<slug>/` with map, Blender and landmark directories. Keep the lowercase slug unique.
2. Supply a `stage` script that writes the verified HTTP files to `cloudflare-site/` and a filename-to-SHA-256 object to `.cloudflare-files.json`. Include `index.html`, a nonempty `licenses.txt` with attribution for the map and its assets, the linked landmark page and an `assets/` directory for hashed bundles. Keep files within 25 MiB each. Bundle scripts, styles and images locally. The About dialog links to each school's license file.
3. Register the school in [universities.js](universities.js) with its name, location, map path and poster. Place the poster in `website/public/`. For a miniature set `preview: true`, add a landmark name and HTML URL, and export `miniature(canvas)` from the school's `landmark/preview.js`. Its controls implement `light(index)`, `reset()` and `dispose()`.
4. The Explore menu links to each campus and its named landmark. Supply optional `mapPoster` and `landmarkPoster` images in the catalog to override the school's default poster.
5. Include the package in the root stage and test scripts. Run the checks in the [project guide](../README.md#test-and-deploy).

School build scripts run with the builder's permissions. Preview modules run on the directory page and published maps share its origin. Review these as application code. Test outside contributions in an isolated environment without deployment credentials. Only deploy reviewed changes.

## Browser review

With Google Chrome installed, run these commands from the project root while the local Worker preview is running.

```sh
python -m pip install Pillow playwright
python website/review.py http://127.0.0.1:14296/
```

Use port 14292 for the development server. The review checks the local catalog against the directory, Explore menu, license links and mobile search. It also verifies every Denison stage digest, both chapel routes, preview lighting, walking and cart travel. Screenshots go to `work/review/`.

The logo uses charcoal and stone. The miniature uses the [Denison chapel model](../schools/denison/landmark/public/swasey.glb) with illustrative planting, lighting and paths.
