# Third-party notices

What the New York graphics (`src/city/`, `public/city/`, `scripts/city/`, `scripts/nyc/`) and the drones (`src/drones/`, `scripts/drones/`) take from others.

## Map data

- **OpenStreetMap**: © OpenStreetMap contributors, Open Database License 1.0 (https://www.openstreetmap.org/copyright). `public/city/nyc.bin`, `public/city/t/` and `public/maps/` are databases derived from it and stay under the ODbL.
- **NYC Open Data**: Building Footprints, Planimetric Database roadbed and sidewalk (https://opendata.cityofnewyork.us), City of New York. Provided for informational purposes, without warranty.

## Ground close by (all CC0 1.0, no credit needed)

`public/city/ground-*.webp` (`scripts/city/ground.py`): ambientCG Asphalt026B, Asphalt025C, Concrete042A, Grass004 (https://ambientcg.com); Poly Haven forest_leaves_02, water_manhole_cover, bark_brown_02 (https://polyhaven.com). Taken from the mirrors of github.com/zuujis-cc0.

## Ruined city (`public/ruins/`)

- Reactor core: "Reactor" by **MidFag** (https://opengameart.org/content/reactor-0), **CC BY 3.0** (https://creativecommons.org/licenses/by/3.0/), modified (scaled, relit). Named on the screen of that map.
- `height.bin.gz`: made from the **USGS 3D Elevation Program** (https://www.usgs.gov/3d-elevation-program), U.S. Geological Survey, public domain (`scripts/ruins/land.py`): the Susquehanna river north of Harrisburg, changed.
- CC0 from OpenGameArt: "Soviet Panel Apartment House 3D" by GGBotNet, "Residential building (lowpoly apartment block)" by Mixazzz (M. Khludeev), "Unfinished Buildings" by loafbrr_1, "PBR Industrial Asset Pack" by a52 after rubberduck, "Nature eating an old factory" by Écrivain. All modified (`scripts/ruins/`).
- CC0 surfaces: ambientCG (concrete, corrugated steel, rust, metal plates, bricks, painted plaster). Everything else there is made for this project.
- Abandoned cars (`wrecks.*`), all **CC BY 4.0** (https://creativecommons.org/licenses/by/4.0/), modified (scaled, simplified, smaller pictures, makers' signs and number plates painted over, own rust and moss; `scripts/ruins/wrecks.py`), taken in the reduced form of https://github.com/N-Shovel/scrapyard-kingdom-v2. Named on the screen of that map:
  - "Crashed Abandoned Car - Game Ready" (https://sketchfab.com/3d-models/66ef51a84c9843dda53bf0b4b9020011), "Abandoned Generic Sedan 1 - Game Ready" (https://sketchfab.com/3d-models/6a2169dafc254f399387a679305bb1bf), "Abandoned Generic Sedan 2 - Game Ready" (https://sketchfab.com/3d-models/db2df46c49f9441286c84c66208ef7ac), "Rusty Abandoned Truck with Interior - Game Ready" (https://sketchfab.com/3d-models/68f715c39c07464db59e099bb8dc2d4e) by **Rashad Ibrahimli**
  - "Destroyed Car 03 / Backrooms Car (Gameready ver)" (https://sketchfab.com/3d-models/efc4dfe2c7284a64bc9281eb4f61d402), "Pirozhok Scan Retopo (Free Scan)" (https://sketchfab.com/3d-models/07bc48134b364d4f8a43d288b3a0282d) by **Renafox**
  - "Crushed Van" (https://sketchfab.com/3d-models/97175219685b4fa39990e1708c03a98a) by **Giallovero**
  - Car under a cover: "Covered Car" by Poly Haven (https://polyhaven.com/a/covered_car), CC0

## Canyon (`public/canyon/`)

- `height.bin.gz`, `light*.webp`: made from the **USGS 3D Elevation Program** (https://www.usgs.gov/3d-elevation-program), U.S. Geological Survey, public domain (`scripts/canyon/land.py`): Grand Canyon, 12.3 km a side.
- `rock-*.webp` (`rock.py`): ambientCG Rock061 and Rock029 (https://ambientcg.com), Poly Haven rocky_trail_02 (https://polyhaven.com). `stones.bin`, `stones-*.webp`, `shrubs*.webp` (`things.py`): Poly Haven boulder_01, namaqualand_boulder_03, namaqualand_boulder_05, namaqualand_boulder_06, searsia_burchellii, wild_rooibos_bush. All CC0 1.0, taken from the mirrors of github.com/zuujis-cc0.

## Code

- **Procedural New York** (aiaal03), after **Procedural Tokyo** (Yong Su). Taken and changed: the building mesher (`src/city/mesh.ts`), window / wall / paving / grass / water shaders (`shaders.ts`), palettes (`source.ts`), car shapes (`city.ts`), the data reader (`scripts/nyc/read.mjs`). The brand names, advertising and film parts are not used.
- **ez-tree** (MIT): its tree models, baked to `public/city/tree-*.webp` with `scripts/city/trees.html`, and as meshes with its leaf pictures to `public/city/trees.bin` and `tree-near.webp` (`scripts/city/trees-near.mjs`, `ground.py`). Copyright (c) 2024 Daniel Greenheck

Copyright (c) 2026 Yong Su (Procedural Tokyo)
Copyright (c) 2026 aiaal03 (Procedural New York)
Copyright (c) 2024 Daniel Greenheck

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## Textures

- `public/city/surfaces.webp`: made from ambientCG textures (https://ambientcg.com) as packaged by OSM2World-default-style, both CC0 1.0.
- `public/city/facade*.webp`: made from ambientCG's Facade materials 018A, 019A, 020A, 022A, 024A, 025A (https://ambientcg.com), CC0 1.0.

- `public/city/paving-*.webp` (`scripts/city/ground.py`): ambientCG PavingStones112 and PavingStones109 (https://ambientcg.com), CC0 1.0.

## Cars and street furniture

- **"Generic passenger car pack"** by Comrade1280 (https://skfb.ly/6sUFy), licensed under Creative Commons Attribution 4.0 (http://creativecommons.org/licenses/by/4.0/): five of its cars in `public/city/things.bin` and `cars*.webp`. Changed (`scripts/city/street-things.*`): scaled, simplified, repainted in colours of our own, pictures made smaller, wheels replaced by our own, a cab's roof light added.
- `public/city/things.bin`, `things-*.webp`: Poly Haven fire hydrant, metal trash can, trash bags, utility box, concrete road barrier and street_lamp_01 (https://polyhaven.com), CC0 1.0, simplified.

## Drone models

- **aircraft-models** (https://github.com/amvlab/aircraft-models), © 2026 amvlab, Creative Commons Attribution 4.0 International (https://creativecommons.org/licenses/by/4.0/): the logo-free `drone` and `EVTOL` models (`scripts/drones/lib/`), used as the delivery drone and the air taxi. Changed: scaled up, simplified, texture turned into vertex colours, rotors split off to turn, lamps and own paint added, a light version made.
- The other drones (courier plane, heavy lifter, film drone, parcel van, hauler) are made for this project in `scripts/drones/models.ts`.

## Sounds

- `public/sounds/`: made from recordings by Kenney, rubberduck, felix.blume, gluckose, chainsaw_dinner_party and The Motion Monkey and from OpenGameArt packs (all CC0 1.0) and gezortenplotz (`city.mp3`), alex36917 (`rain.mp3`) and Teh_Bucket (`charge.mp3`, with the authors named in `public/sounds/CREDITS.md`), all Creative Commons Attribution. List with links: `public/sounds/CREDITS.md`.
- `public/music/`: music by Scott Buckley, released under CC-BY 4.0, www.scottbuckley.com.au; cut into loops, loudness evened, re-encoded. Titles: `public/music/CREDITS.md`.

## Airliner of the sky map

`public/sky/jumbo*` and `scripts/sky/747-8i.ac.gz`: from FlightGear's 747-8 by Grupo FGBr, John Williams and Gijs de Rooy (https://github.com/FGMEMBERS/747-8i), GNU General Public License 2.0, modified. Licence, changes and source: `public/sky/README.md`.

## Passengers of the sky map

`public/sky/people.bin.gz`: body shapes, skeleton and weights from MakeHuman (https://github.com/makehumancommunity/makehuman), base mesh and targets released CC0 1.0; clothes, colours and poses made for this project (`scripts/sky/people.py`).
