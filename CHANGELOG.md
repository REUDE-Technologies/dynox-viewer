# Changelog

Every change to the viewer is recorded here, with the tools used to make it. Newest first.

## 26 December 2026 (branch `remove-pro-20-loose-bolt`)

### Removed
- RTS Pro 20: one extra M8 button-head bolt that floated 48 mm behind the left pillar, between the handle and the head cover. The
  parts list now shows 48 bolts instead of 49. All other fixings were measured and touch the part they belong to.

### Changed
- `README.md` gives both live addresses: https://dynox-rts.reude.tech/ (new) and https://dynox.reude.tech/. They show the same site.
- The Pro 20 model loads with version tag `?v=3`.

### Tools
- `tools/graft.mjs`: the bolt (node 912) was added to `tools/pro-20-bracket-sets.graft.json`, then the model was made again from
  the original with the steps in `README.md`.

## 26 December 2026 (branch `standard-10-without-sign-in`, live since pull request #3)

### Changed
- RTS Standard 10: new design. The pillars are 640 mm long instead of 710 mm and end inside the head enclosure, the DAQ unit sits
  2.5 mm lower with its cable ends, and the propeller is turned by half a revolution. All other parts are the same.
- RTS Standard 10: the DAQ unit is one closed box in every view. Its circuit board is no longer in the model file, so it cannot
  show in Exploded, in Spread, through the connector openings or behind a see-through part. The connector ports stay.
- RTS Standard 10: the head enclosure shows in the exploded view, lifted above the sensing head as on the RTS Pro 20.
- `model/rts-standard-10.glb` is 1.1 MB, down from 2.8 MB in the first version.
- RTS Pro 20: the 12 clamping wedges inside the 45° brace brackets are now listed under those brackets.
- RTS Pro 20: T-slot sliding nuts are now 34 instead of 42.
- The changed models load with a version tag (`?v=2` or `?v=3` in their `url`), because browsers keep model files for a day. Raise the number
  whenever a model file changes.
- `README.md` gives the live address, https://dynox.reude.tech/.

### Added
- RTS Standard 10 (10 kgf): 3D model, component texts, exploded, table and wiring views, and a quote form option.
- This changelog, and the build steps of the 10 kg model in `README.md`.

### Removed
- RTS Pro 20: the 8 small 45° angle bracket sets (SKU-AB45L-0005) at the rail ends and on the pillars, with their washers and
  8 slot nuts. The orange slot covers of both rails and both pillars were made again, so no gaps are left.
- Google sign-in and the specifications pages, for now. Accounts were stored in a temporary folder that Vercel does not keep. The
  code is on the `add-rts-standard-10` branch and can return once accounts are stored in a database.
- The new RTS Pro 20 design, for now. It was part of the sign-in commit, so this branch has the Pro 20 that is live today. The new
  design is on `add-rts-standard-10` too.

### Tools
- `tools/flatten.mjs`: splits meshes that carry several materials. The numbering of all other nodes is unchanged.
- `tools/graft.mjs` with the new `tools/standard-10.graft.json`: removes the circuit board and simplifies heavy meshes. The new design
  has the same part order as the first, so the same list was used; it was checked against the new file.
- `tools/graft.mjs` with the new `tools/pro-20-bracket-sets.graft.json`: removes the bracket sets and four old slot covers.
- `tools/slotcovers.mjs`: used unchanged for the orange slot covers of both stands.

### Documents to update
- `manuals/DynoX-RTS-Pro-20-User-Manual.pdf` still lists the 45° angle bracket sets on page 11.
