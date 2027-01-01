# Denison University

[Explore the campus](https://seemyuniversity.space/denison) in Granville, Ohio, or [visit Swasey Chapel](https://seemyuniversity.space/denison/Swasey-Chapel.html). The map is an independent reconstruction. Buildings and paths include estimates. The Biological Reserve is excluded. Confirm current access and accessibility with the university.

| Part | Entry point |
| --- | --- |
| 3D map | [map/index.html](map/index.html) and [controls](map/app.js) |
| Blender | [blender/Campus.blend](blender/Campus.blend) and [linked model guide](blender/README.md) |
| Landmark | [landmark/index.html](landmark/index.html) and [chapel preview](landmark/preview.js) |

## Run the viewers

Use Bun 1.3.12. Run these commands from this directory if using Denison on its own. In the full repository, install dependencies at the repository root once.

```sh
bun install
bun run dev
```

Both viewers embed the site logo when the parent website is available. The default school label is Denison. Set `DENISON_WORDMARK=1` to use the local `map/denison-wordmark.png` instead. The build fails if the requested mark is missing.

The [map](http://127.0.0.1:14290/) uses WebGL 2. Drag to orbit, right-drag to pan, scroll to zoom and press `/` to search. Select **Walk here** and move with WASD, arrow keys or the touch pad. During a tour use Space to pause and V to change views.

Run `bun run dev:landmark` for the [chapel viewer](http://127.0.0.1:14287/). Run `bun run build` and `bun run preview` to test navigation between both built pages. For offline use keep `dist/Denison-Campus.html` and `dist/Swasey-Chapel.html` together and open the campus file. The separate `bun run stage` command uses Python 3.12 to prepare the smaller streaming site and verify its assets.

## Rebuild from Blender

Keep the complete [Blender folder](blender/README.md) together. Coordinates and model dimensions use metres. Install Blender 5.3 on PATH or set the BLENDER environment variable to its executable. With Python 3.12 run

```sh
python -m pip install -r requirements.txt
python map/extract.py
python landmark/export.py
bun run build
```

Run the chapel export only for changes affecting that viewer. To compare fresh exports against the supplied files without overwriting them, use `python verify_exports.py`. Run `bun run test` for packaging, supplied model checksums, walking and tour checks. If you edit a model, the package check flags differences against the original [manifest](blender/manifest.json). Retain the original evidence and review those differences before issuing a new manifest.

## Credits

- [Map sources and uncertainty](map/MAP-SOURCES.md) include [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under ODbL and USGS elevation data.
- [Poly Haven](https://polyhaven.com/license) supplied the [sky](https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky), [brick](https://polyhaven.com/a/red_brick_03), [grass](https://polyhaven.com/a/aerial_grass_rock) and [stone](https://polyhaven.com/a/rocky_trail) textures.
- The build includes license notices for Three.js and three-mesh-bvh. The public source uses a text header. An optional locally supplied university mark is excluded from the repository.

## License

The [MIT License](LICENSE) covers original code, models and original assets. Third-party works and [university marks](https://denison.edu/campus/university-communications/logos-and-branding) retain their own terms.
