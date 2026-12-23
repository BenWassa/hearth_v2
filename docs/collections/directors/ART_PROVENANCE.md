# The Directors: signature and logo provenance

**Updated:** 2026-12-22 · **Issues:** #61 (art), #65 (missing signatures) · **Status:** dev preview only. Most image files remain outside git. The five owner-reviewed additions below are committed to the directors feature branch. Read dates are 2026-11-22; licences were read from Wikimedia Commons file metadata, not from memory.

## Signatures

| Director | Source file | Licence | Credit needed in app |
|---|---|---|---|
| Akira Kurosawa | [Akira_Kurosawa_Signature.svg](https://commons.wikimedia.org/wiki/File:Akira_Kurosawa_Signature.svg) | Public domain (signature) | No |
| Alfred Hitchcock | [Alfred_Hitchcock_Signature.svg](https://commons.wikimedia.org/wiki/File:Alfred_Hitchcock_Signature.svg) | Public domain (signature) | No |
| Stanley Kubrick | [Stanley_Kubrick_Signature.svg](https://commons.wikimedia.org/wiki/File:Stanley_Kubrick_Signature.svg) | Public domain (signature) | No |
| Satyajit Ray | [Satyajit_Ray_Signature.svg](https://commons.wikimedia.org/wiki/File:Satyajit_Ray_Signature.svg) | Public domain (signature) | No |
| Steven Spielberg | [Steven_Spielberg_Signature.svg](https://commons.wikimedia.org/wiki/File:Steven_Spielberg_Signature.svg) | Public domain (signature) | No |
| Hayao Miyazaki | [Hayao_Miyazaki_signature.svg](https://commons.wikimedia.org/wiki/File:Hayao_Miyazaki_signature.svg) | Public domain (signature) | No |
| Bong Joon-ho | [Bong_Joon-ho_signature.svg](https://commons.wikimedia.org/wiki/File:Bong_Joon-ho_signature.svg) | Public domain (signature) | No (source is only 149x150 px, so it reads faint) |
| Ingmar Bergman | [Ingmar_Bergman_Signature.png](https://commons.wikimedia.org/wiki/File:Ingmar_Bergman_Signature.png) | CC BY-SA 3.0, by Excreto | **Yes**, shown as a small line in the page footer |
| Martin Scorsese | [Scorsese-signature_2.svg](https://commons.wikimedia.org/wiki/File:Scorsese-signature_2.svg) | CC BY-SA 4.0, by Machete kills | **Yes**, same footer line |
| Wong Kar-wai | [Wong_Kar_Wai's_autograph.png](https://commons.wikimedia.org/wiki/File:Wong_Kar_Wai%27s_autograph.png) | Public domain (signature); a scan, not a vector | No |
| Federico Fellini | [Signed card](https://www.ebay.com/itm/225438638482) · [Direct scan](https://i.ebayimg.com/images/g/YG4AAOSw0PRj59eD/s-l1600.jpg) | **Unverified; preview only** | Seller's listing displays JSA certificate AH73165; certificate not independently checked. |
| Agnès Varda | [Signed 25 June 2018 letter, page 3](https://www.diamantinolabophoto.com/files/lettres-de-soutien.pdf#page=3) | **Unverified; preview only** | Diamantino Labo Photo letter scan; author credited to Varda. |

Full records (URLs, author, licence text, read date) are kept in `art-source/legendary-directors/signatures/PROVENANCE.json` outside the repo. The credit text shown in the app lives in `SIGNATURE_CREDIT` in `src/views/DirectorsCollectionView.jsx`.

**Before any public release:** the two CC BY-SA signatures carry share-alike terms (derivatives of the image must stay under the same licence). The app only displays them recoloured, but confirm that reading before release, or replace them with owner-made signatures.

## Score logos (dev preview, trademarked)

| Logo | Source | Licence status |
|---|---|---|
| IMDb | [IMDB_Logo_2016.svg](https://commons.wikimedia.org/wiki/File:IMDB_Logo_2016.svg) | Public-domain text logo on Commons, but a registered trademark |
| Rotten Tomatoes, fresh | [Rotten_Tomatoes.svg](https://commons.wikimedia.org/wiki/File:Rotten_Tomatoes.svg) | Same |
| Rotten Tomatoes, rotten | [Rotten_Tomatoes_rotten.svg](https://commons.wikimedia.org/wiki/File:Rotten_Tomatoes_rotten.svg) | Same |

Fresh or rotten follows Rotten Tomatoes' own rule: 60% or higher is fresh, below 60% is rotten. Get brand or licensing sign-off before any public release (tracked in #60).


## Owner-approved additions — 2026-12-22

Only the three missing portraits and two missing autographs were approved; do not use alternate or improvement candidates. Existing assets are untouched. Each portrait is taken from the exact selected source image via the available image retrieval service (which returned a downsampled copy), converted to WebP without enlargement, creative edits, or recropping. Original source dimensions and actual delivered dimensions are distinguished below.

| Director / relative asset path | Source / attribution | Original → delivered | Rights |
|---|---|---|---|
| `federico-fellini/portrait.webp` | [Commons](https://commons.wikimedia.org/wiki/File:Federico_Fellini_NYWTS.jpg), [direct JPEG](https://upload.wikimedia.org/wikipedia/commons/7/70/Federico_Fellini_NYWTS.jpg), [LOC](https://hdl.loc.gov/loc.pnp/cph.3c14985). Walter Albertin, NYWTS, 1965. | 3000×2159 → 1000×720 | LOC/Commons: no known copyright restrictions. |
| `ingmar-bergman/portrait.webp` | [Commons](https://commons.wikimedia.org/wiki/File:Ingmar_Bergman_(1966).jpg), [direct JPEG](https://upload.wikimedia.org/wikipedia/commons/f/f2/Ingmar_Bergman_%281966%29.jpg). Joost Evers / Anefo, 10 October 1966, Nationaal Archief. | 786×1050 → 749×1000 | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). This WebP adaptation is distributed under the same licence. Changes: downsizing and WebP conversion. Credit in app before release. |
| `agnes-varda/portrait.webp` | [Commons](https://commons.wikimedia.org/wiki/File:Identite-AgnesVarda-1962-Sacem.jpg), [direct JPEG](https://upload.wikimedia.org/wikipedia/commons/9/98/Identite-AgnesVarda-1962-Sacem.jpg), [SACEM museum](https://musee.sacem.fr/index.php/Detail/objects/29451). Unknown photographer, 1962. | 2127×2791 → 762×1000 | Commons tags PD-ID-France; verify jurisdictional position before release. |
| `federico-fellini/signature.svg` | [Card listing](https://www.ebay.com/itm/225438638482), [direct scan](https://i.ebayimg.com/images/g/YG4AAOSw0PRj59eD/s-l1600.jpg). JSA certificate pictured AH73165. | Retrieved scan 1000×560 → 390×220 | **Unverified**. Owner explicitly approved adding to preview branch despite uncertain redistribution rights. |
| `agnes-varda/signature.svg` | [2018 letter, PDF page 3](https://www.diamantinolabophoto.com/files/lettres-de-soutien.pdf#page=3). | Retrieved page 1191×1684 → 366×132 | **Unverified**. Owner explicitly approved adding to preview branch despite uncertain redistribution rights. |

Paths above are relative to `public/assets/collections/legendary-directors/directors/`. Signatures were isolated via cropping and luminance-to-alpha conversion from the source images (black ink, transparent background). SVG wrappers embed the unchanged raster PNGs to match the existing app's signature.svg lookup; they are not vector traces. No handwriting was fabricated. Do not deploy either autograph publicly until reuse rights are resolved. No UI or existing asset changes; visual integration/crop tests remain pending.

## Tonight cover (2026-12-22)

`cover.webp` (480x720, 2:3) is an owner-generated image of a vintage camera lens, warm sepia, amber glow. Master: 1024x1536 PNG at `art-source/legendary-directors/cover/cover-master.png` (outside the repo). The title is baked into the art (decision 2026-12-22): "THE DIRECTORS" as one line rotated 90 degrees, running top to bottom down the left edge, Georgia Bold caps in parchment `#cbbfa8`, set with ImageMagick on the unzoomed master (`cover-titled-master.png`, same folder; other tried layouts and colours are archived in `art-source/_archive/legendary-directors-cover-options-2026-12-22/`). The rail tile draws no live text over it.

## Directors entry splash background (2026-12-22)

`splash.webp` (900x1350, 2:3) is the same owner-generated lens image as the cover, exported from the untitled master (`cover-master.png`) so the title can be live text that animates. Used only by the Directors entry splash.

## Nolan, Tarantino, Coppola — added 2026-12-22

Portraits (1200×1800 WebP) and signatures (public-domain SVGs from Wikimedia Commons) were staged in `art-source/legendary-directors/new-three/`; full source URLs, credits and read dates are in the `SOURCES.md` there (outside the repo).

| Director | Portrait | Notes |
|---|---|---|
| Christopher Nolan | Philip Romano, Wikimedia Commons, CC BY-SA 4.0 | Small bit of backdrop lettering at the top |
| Quentin Tarantino | Siebbi, Berlin Film Festival 2009, CC BY 3.0 | Slightly soft; the sharper 2015 shot has a microphone in frame |
| Francis Ford Coppola | Bernard Gotfryd, 1973, Library of Congress, public domain | Colour 1970s slide, cropped to 2:3 |

Essential 10 lists follow the documented ranking method; scores were read 22 Dec 2026 (stored per director as `scoresReadOn`). Nolan's list includes The Odyssey (2026) at rank 2 on its current scores — confirm it belongs.

## Portrait framing — re-centred 2026-12-22

All 15 portraits were re-cropped from their source photos so the face is the same size (face box = 34% of the frame height), centred horizontally, with its centre at 37% of the frame height. Face boxes came from macOS Vision. Where a source photo ended above the bottom of the frame (Varda, Fellini, Miyazaki, Scorsese, Spielberg, Coppola, Nolan, and slightly Kurosawa), the bottom fades to the page black instead of inventing picture. Hitchcock and Ray come from small sources and are upscaled about 3.5×, so they are soft. The previous portraits are in `art-source/legendary-directors/_portraits-before-recentre/`.
