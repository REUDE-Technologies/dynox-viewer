# Changelog

Every change to the viewer is recorded here, with the tools used to make it. Newest first.

## 26 December 2026 (branch `standard-10-without-sign-in`)

### Changed
- RTS Standard 10: the DAQ unit is one closed box in every view. Its circuit board is no longer in the model file, so it cannot
  show in Exploded, in Spread, through the connector openings or behind a see-through part. The connector ports stay.
- RTS Standard 10: the head enclosure shows in the exploded view, lifted above the sensing head as on the RTS Pro 20.
- `model/rts-standard-10.glb` is 1.1 MB, down from 2.8 MB.

### Added
- RTS Standard 10 (10 kgf): 3D model, component texts, exploded, table and wiring views, and a quote form option.
- This changelog, and the build steps of the 10 kg model in `README.md`.

### Removed
- Google sign-in and the specifications pages, for now. Accounts were stored in a temporary folder that Vercel does not keep. The
  code is on the `add-rts-standard-10` branch and can return once accounts are stored in a database.

### Tools
- `tools/flatten.mjs`: splits meshes that carry several materials. The numbering of all other nodes is unchanged.
- `tools/graft.mjs` with the new `tools/standard-10.graft.json`: removes the circuit board and simplifies heavy meshes.
- `tools/slotcovers.mjs`: used unchanged for the orange slot covers.
