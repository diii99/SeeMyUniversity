# Blender models

Open [Campus.blend](Campus.blend) in Blender 5.3 to explore the full campus. Keep the entire `blender/` folder together so Blender can find the linked models and ground masks.

## Choose a model

| File | Contents |
| --- | --- |
| [Campus.blend](Campus.blend) | Main campus and Mulberry properties |
| [Stadium.blend](Stadium.blend) | Stadium and nearby grounds |
| [Chapel Walk.blend](Chapel%20Walk.blend) | Campus scene with a saved camera path |
| [chapel.blend](libraries/chapel.blend) | Swasey Chapel |
| [VisitorCart.blend](cart/VisitorCart.blend) | Golf cart and guide |

## Edit a building

1. Find the building in the [library index](INDEX.md).
2. Open its `.blend` file in `libraries/`. Keep the existing collection names and work in metres.
3. Save your changes and reopen `Campus.blend` to check the result.

An edit to a shared library affects every scene that links to it. To change only one instance, duplicate the library and relink that instance.
