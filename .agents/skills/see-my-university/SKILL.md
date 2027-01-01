---
name: see-my-university
description: Build or update interactive 3D university maps and virtual campus tours using See My University. Use for adding schools to the directory, modeling campus landmarks in Blender, implementing Three.js walking or cart tours, and verifying school builds and previews.
---

# See My University

Work from a SeeMyUniversity checkout. Identify it by the root Bun workspace, `website/universities.js` and `schools/`. If the skill was installed separately and the user wants a fresh project, clone [the reference repository](https://github.com/diii99/SeeMyUniversity) into a new directory. Keep an existing target project's work intact. Paths below are relative to the checkout unless marked as skill resources.

## Choose the work

- **New school** — Follow [Add a campus](references/add-campus.md). Use Denison as a working example of the interfaces. Establish the new school's geography, sources, visual identity and routes independently.
- **Models, navigation or landmark** — Follow [Campus production](references/production.md) to locate the source of a visual or movement issue and choose the smallest necessary export.
- **Directory or routing** — Start with `website/universities.js`, `website/home.js` and `website/style.css`. Keep paths consistent across `website/routes.js`, the Vite middleware in `website/dev.js` and `website/worker.js`. Check search, Explore, poster fallback and the destination reached from each changed link.

## Run and verify

Use Bun and Python as specified in the root README. On a fresh checkout run `bun install --frozen-lockfile`. The committed exports support web work without Blender.

Run `bun run dev` for the directory at `http://127.0.0.1:14292/`. School pages come from a staged snapshot. After changing a school, rerun staging and restart the server. For directory-only edits with a current stage use `bun run dev:site`.

For a full local check run from the checkout root

```sh
bun run test
bun run build
bun .agents/skills/see-my-university/scripts/check-campus.js
```

The [campus checker](scripts/check-campus.js) compares each registered school's staged files with its built output, including the injected map base URL, and checks posters and route aliases. Pass a slug to inspect one school. If installed separately, substitute the script's absolute path and keep the checkout as the working directory.

For browser changes, exercise the affected feature on desktop and mobile. Use `bun run preview` and, from another terminal, `bun tests/smoke.js` for Worker behavior. See `website/README.md` for the optional WebGL review. Existing smoke and travel checks cover Denison specifically. Extend coverage for a new school.

Report what changed, how to open it, which checks ran, and any estimates or missing inputs affecting fidelity. Keep credentials, research copies, generated stages and local marks out of Git. Publish only when requested and confirm the configured Worker and hostname belong to the intended site.
