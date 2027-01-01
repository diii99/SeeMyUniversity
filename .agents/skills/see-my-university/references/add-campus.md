# Add a campus

## Collect the inputs

Identify the official name, location, stable URL slug, area to model and intended visitor experience. For a real campus, reconcile the university map and building directory with licensed footprints, elevations and dated visual references. Record sources, reuse terms, alignment uncertainties and inferred details in the school's `map/MAP-SOURCES.md`. Keep unlicensed reference copies outside published assets. Describe simulated paths separately from verified accessibility or entry information.

## Build one school independently

1. Create `schools/<slug>/package.json` with a unique workspace name and `stage` and `test` scripts. The root already includes `schools/*`. Keep school-specific geometry, place IDs, labels and export code inside this package. Use [Campus production](production.md) for the map and optional landmark.
2. Start with a navigable map and a local poster. Add a working landmark page before linking it. Supply original branding or an authorized mark and credit third-party assets. Replace Denison-specific copy, coordinates and links. Retain credits for anything reused.
3. Build browser bundles with relative paths. Have `stage` explicitly select distributable files into `cloudflare-site/` and write a sibling `.cloudflare-files.json` mapping each slash-separated relative filename to the lowercase SHA-256 hex digest of its final bytes. See `schools/denison/stage.py` for a guarded replacement pattern. Its layer names and chapel asset checks belong to Denison.
4. Meet the contract in `website/pages.js` and `website/build.js`. Include `index.html` with a literal `<head>` and no base tag, nonempty `licenses.txt`, the linked detail HTML if present, and versioned bundles under `assets/` such as `assets/map-a1b2c3d4.js`. Each file must be nonempty and at most 25 MiB. Keep scripts, styles and images local. Check the filename allowlist before choosing formats. External geometry can ship as `.glb.gz`. Leave stable streamed filenames outside the immutable assets directory.

## Connect the directory

Add the poster directly to `website/public/` and the record to `website/universities.js`. A minimal example for a fictional school is

```js
{
  slug: 'cedar-hill',
  name: 'Cedar Hill University',
  location: 'Briar Glen, Ohio',
  map: '/cedar-hill',
  poster: './cedar-hill.webp',
}
```

Use unique lowercase letters or digits with single hyphens between groups. The slug `assets` is reserved. Optional `mapPoster` and `landmarkPoster` use the same public folder. For a landmark supply both `landmark` and `detail` (for example `/cedar-hill/Library.html`). For a live miniature also set `preview: true` and implement `landmark/preview.js` with the lifecycle described in [Campus production](production.md).

Include the new workspace in the root `stage` and `test` commands alongside existing schools. Review the package scripts and preview code before running them. Update the Bun lockfile with `bun install` when workspace dependencies change.

## Prove the integration

Run the checks in [the skill](../SKILL.md). Test a clean build from source so a previous local stage cannot hide a missing script. Check the new map URL, both slash and index redirects with a query, both forms of any landmark URL, license links and a missing resource. Verify that selecting the second school changes the map and preview, then switch back to the first. Confirm the directory still works when WebGL is unavailable.
