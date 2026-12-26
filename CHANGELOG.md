# Changelog

Every change to the viewer is recorded here, with the tools used to make it. Newest first.

## 26 December 2026 (branch `add-rts-standard-10`, with sign-in)

### Changed
- RTS Standard 10: new design. The pillars are 640 mm long instead of 710 mm and end inside the head enclosure, the DAQ unit sits
  2.5 mm lower with its cable ends, and the propeller is turned by half a revolution. All other parts are the same.
- RTS Standard 10: the DAQ unit is one closed box in every view. Its circuit board is no longer in the model file, so it cannot
  show in Exploded, in Spread, through the connector openings or behind a see-through part. The connector ports stay.
- RTS Standard 10: the head enclosure shows in the exploded view, lifted above the sensing head as on the RTS Pro 20.
- `model/rts-standard-10.glb` is 1.1 MB, down from 2.8 MB.

### Added
- RTS Standard 10 (10 kgf): 3D model, component texts, exploded, table and wiring views, a quote form option, a
  specifications entry (unconfirmed values are `TBD`) and an admin log filter.
- This changelog, and the build steps of the 10 kg model in `README.md`.

### Fixed
- Vercel deployments: `me` and `logout` share one function, because the Hobby plan allows 12 and there were 13.

### Known issue
- Do not merge this branch yet. Accounts are stored in a temporary folder that Vercel does not keep, so they need a database first.

### Tools
- `tools/flatten.mjs`: splits meshes that carry several materials. The numbering of all other nodes is unchanged.
- `tools/graft.mjs` with the new `tools/standard-10.graft.json`: removes the circuit board and simplifies heavy meshes.
- `tools/slotcovers.mjs`: used unchanged for the orange slot covers.
