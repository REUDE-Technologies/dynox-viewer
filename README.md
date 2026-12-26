# DynoX 3D product viewer — REUDE Technologies

Interactive viewer for the DynoX thrust stands: **RTS Compact 5** (5 kgf), **RTS Standard 10** (10 kgf),
**RTS Pro 20** (20 kgf) and **RTS Ultra 50** (50 kgf). Customers can rotate, zoom and pan; switch designs; see the exploded
sub-assemblies; lay every component out on the table; download the user manual; save images of the
current view; and send a quote request (SRS form) to the REUDE sales team.

## Links to send customers

The live site is **https://dynox-rts.reude.tech/** and **https://dynox.reude.tech/**. Both show the `main` branch and update by
themselves after every merge. DNS is at Hostinger (one `CNAME` record for each name); the addresses are set in Vercel under
Settings → Domains of the `dynox-viewer` project.

| Link | Opens |
|---|---|
| `https://dynox-rts.reude.tech/` | RTS Compact 5 |
| `https://dynox-rts.reude.tech/?model=standard-10` | RTS Standard 10 |
| `https://dynox-rts.reude.tech/?model=pro-20` | RTS Pro 20 |
| `https://dynox-rts.reude.tech/?model=ultra-50` | RTS Ultra 50 |
| `https://dynox-rts.reude.tech/?quote=1` | Quote request form (this is what the QR code opens) |

## Folder layout

```
index.html, styles.css, app.js      page and viewer engine (three.js r160 in vendor/)
quote.js                            Get a quote form, QR code, email fallback
api/quote.js                        Vercel function that emails the form (needs SMTP settings)
models/*.js                         catalogs: names, descriptions, sub-assemblies, exploded offsets
models/*.nodes.js                   generated maps of 3D bodies to parts (do not hand-edit)
model/*.glb                         compressed 3D models
manuals/*.pdf                       user manuals (downloaded by the User manual button)
assets/                             REUDE logo files and the printable SRS form PDF
vendor/                             three.js and the QR code library
```

## Deploy: GitHub → Vercel, assets on Cloudflare R2

**1. Vercel (connected to GitHub, deploys on every push)**
1. In Vercel, choose Add New → Project and import `REUDE-Technologies/dynox-viewer`.
2. Framework preset: **Other**. Build command: empty. Output directory: `./`. Deploy.
3. Every push to `main` now redeploys automatically; other branches get preview links.

**2. Cloudflare R2 (3D models and manuals)**
1. Cloudflare dashboard → R2 → Create bucket, e.g. `reude-assets`.
2. Bucket → Settings → Public access: connect a custom domain such as `assets.reude.tech`
   (or enable the r2.dev URL for testing).
3. Bucket → Settings → CORS policy: paste `tools/r2-cors.json` (add your own domain if different).
4. Upload the files once: `npx wrangler login`, then `tools/upload-r2.sh reude-assets dynox`.
5. In `site.config.js` set `ASSET_BASE` to e.g. `https://assets.reude.tech/dynox/`, commit and push.

The viewer loads models and manuals from R2 and falls back to the copies in this repo if R2 is
unreachable. To update a model or manual later, re-run the upload script; no redeploy is needed
unless the file name changes.

### Make Get a quote send email

The form posts to `/api/quote`, which emails **cmo_ira@reude.tech** and **business@reude.tech**
with the customer as reply-to. Add these in Vercel → Project → Settings → Environment Variables, then redeploy:

| Variable | Example |
|---|---|
| `SMTP_HOST` | `smtp.zoho.in` or `smtp.gmail.com` |
| `SMTP_PORT` | `465` |
| `SMTP_USER` | the mailbox that sends, e.g. `noreply@reude.tech` |
| `SMTP_PASS` | its password or app password |
| `MAIL_FROM` | `DynoX Viewer <noreply@reude.tech>` |

Until these are set (or when the site is opened without the API), the form falls back to opening the
visitor's email app with the request filled in, addressed to both recipients.

## Viewer behaviour

- **Auto-rotate** starts slowly whenever a design is opened and stops as soon as the visitor interacts. The Rotate button toggles it.
- **Exploded** separates whole sub-assemblies in straight lines parallel to the side view.
- **The DAQ unit is always one closed box.** Never show its circuit board: not in Exploded, not in Spread, not through the
  connector openings.
- **Spread 0–100 %** moves every component together onto a work table; back to 0 % reassembles it.
- **Wiring** shows the cable runs from every sensor to the ROTRIX DAQ unit, with a colour legend, on the assembled stand. The runs are listed as `wires` in each model file (model coordinates in mm).
- **Components** lists part names only; quantities, sizes and materials are in the detail card that opens on a click.
- **Save image** downloads a PNG of the current view with labels, model name, state and view name.
- **User manual** downloads the PDF for the selected design.

Keyboard: E exploded, T table layout, L labels, F fit, Esc clear selection.

## Editing text

Customer-facing component text is in `models/compact-5.js`, `models/standard-10.js`, `models/pro-20.js` and `models/ultra-50.js`.

## RTS Standard 10: still to complete

- **User manual:** none exists yet.
- **Wiring view:** the cable routes in `models/standard-10.js` are illustrative. The CAD has no current sensor, so no
  current-sensor or battery run is shown.
- **Printable form:** `assets/DynoX-SRS-form.pdf` does not list this stand yet.

## How the angle bracket sets and the loose bolt were taken off the RTS Pro 20

Copy the model as it was before (commit `59b8b7c`) to `pro20-before.glb`, then run:

```
node tools/graft.mjs tools/pro-20-bracket-sets.graft.json
node tools/slotcovers.mjs pro20-light.glb model/rts-pro-20.glb pro20-covers.json "0,3,1,2"
```

The first step removes the bracket sets, their nuts, one loose bolt and the slot covers of the rails and pillars. The second makes those four
covers again without gaps. Their new node numbers (933 to 936) are in `COVERS` in `models/pro-20.js`. To take other parts off a
model, use the same two steps, then remove the numbers from its files in `models/`.

## How the RTS Standard 10 model was built

Source: the SolidWorks GLB export of the 10 kg stand, second version of 26 December 2026 (41 MB, not in this repo). Result: `model/rts-standard-10.glb` (1.1 MB).
Run `npm install` in `tools/` first, then from a folder holding the export:

```
node tools/flatten.mjs export.glb flat.glb names.json 1000
node tools/graft.mjs tools/standard-10.graft.json
node tools/slotcovers.mjs light.glb model/rts-standard-10.glb covers.json "0,1,2,3,89,90,91,92,93,94,95,116,117,1126,1130,1131"
```

| Step | What it does |
|---|---|
| `flatten.mjs` | One node `p<i>` per mesh, in millimetres, without CAD part names. Meshes with several materials are split. |
| `graft.mjs` with `standard-10.graft.json` | Removes the DAQ circuit board (866 nodes), keeps its connector ports, and simplifies meshes above 6,000 triangles. Reads `flat.glb`, writes `light.glb`. |
| `slotcovers.mjs` | Adds the orange slot covers. The numbers are the 16 extrusions. |

`models/standard-10.nodes.js` maps the nodes to parts. Node numbers follow the order of the CAD export, so a new export
needs a new removal list, extrusion list and node map.

## Orange slot covers (REUDE standard)

Every DynoX design shows orange T-slot cover strips in the exposed slots of its aluminium extrusions.
They are generated from the 3D model by `tools/slotcovers.mjs`, which finds each slot, skips the
lengths covered by brackets and nuts, and appends one cover mesh per extrusion to the GLB (so the
strips move with their profile in the exploded and table views). In the components list they are one
item, "Slot cover strips". To add covers to a new model:

```
node tools/slotcovers.mjs source.glb model/<name>.glb covers.json "<extrusion node indices>"
```

then add the printed cover node numbers to the model's catalog in `models/`.

## Updating a model from CAD

1. Flatten the SolidWorks GLB: `node tools/flatten.mjs src.glb flat.glb names.json 1000`.
2. Graft extra parts or drop unwanted ones with `node tools/graft.mjs spec.json` (see the comment at the top of the
   script). This is how the current sensor (from the RTS Ultra 50) was added to the RTS Pro 20 under the right handle
   and the ROTRIX DAQ unit was added to the RTS Compact 5.
3. Add orange slot covers with `tools/slotcovers.mjs` (above), then list the new node numbers in the model file.
