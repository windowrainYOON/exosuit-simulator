# Real Manhattan for the simulator

Raw data is not in the repository (about 84 MB). To rebuild `public/city/nyc.bin`, `public/city/tiles.json` and `public/city/t/`:

    mkdir data work && cd data && node ../scripts/nyc/fetch.mjs && cd ..     # NYC Open Data, OpenStreetMap (needs open internet)
    node --max-old-space-size=8000 scripts/nyc/read.mjs data work             # joins the sources, simulator frame
    python3 scripts/nyc/compile.py work .                                     # facts, collision boxes, tiles (numpy, shapely, gcc; about 1 min)
    npx vitest run src/city                                                   # checks tiles, frame, drawn against collision

- Frame: as `scripts/osm2bin.py` (origin Sheep Meadow, turned 29 degrees, +Z downtown). The ground is flat: real terrain heights are left out.
- Collision: each piece is covered by boxes along the street grid (`fit.c`). `compile.py` prints how far boxes and outlines differ.
- A piece the map leaves hanging in the air is drawn down to the ground, because its collision box reaches there.
- Pieces in the other boroughs keep the plain boxes of `public/maps/manhattan.bin`.
- Data: © OpenStreetMap contributors (ODbL); NYC Open Data.
