Finds the plates of the suit (mesh islands of the `Suit` primitive in `public/models/suit.glb`) and writes, per vertex, the number of the plate and its usual brightness:
`isl.py` (islands) -> `g.py` (island -> plate, by hand) -> `parts.py` (parts.bin, 4 bytes per vertex). `public/models/suit-parts.bin.gz` = the first two of every four bytes, gzipped. `dbg.py` draws the islands.
