---
name: Hearth
description: A calm, shared watchlist for couples, lit like a living room at night.
colors:
  ember-amber: '#d97706'
  ember-amber-bright: '#f59e0b'
  glow-amber: '#fbbf24'
  hearth-ash: '#fde68a'
  shell-black: '#0c0a09'
  soot: '#1c1917'
  charcoal: '#292524'
  cinder: '#44403c'
  ash-grey: '#78716c'
  smoke: '#a8a29e'
  parchment: '#d6d3d1'
  bone: '#f5f5f4'
  energy-light: '#38bdf8'
  energy-focused: '#f87171'
typography:
  display:
    fontFamily: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif"
    fontSize: 'clamp(1.875rem, 4vw, 3rem)'
    fontWeight: 400
    lineHeight: 1.2
    letterSpacing: '-0.025em'
  headline:
    fontFamily: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif"
    fontSize: '1.5rem'
    fontWeight: 400
    lineHeight: 1.2
  title:
    fontFamily: "ui-serif, Georgia, Cambria, 'Times New Roman', Times, serif"
    fontSize: '1.125rem'
    fontWeight: 400
    lineHeight: 1.35
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif"
    fontSize: '0.875rem'
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', sans-serif"
    fontSize: '0.6875rem'
    fontWeight: 700
    lineHeight: '1rem'
    letterSpacing: '0.1em'
rounded:
  md: '6px'
  lg: '8px'
  xl: '12px'
  2xl: '16px'
  3xl: '24px'
  full: '9999px'
spacing:
  xs: '4px'
  sm: '8px'
  md: '16px'
  lg: '24px'
  xl: '32px'
components:
  button-primary:
    backgroundColor: '{colors.ember-amber}'
    textColor: '{colors.soot}'
    rounded: '{rounded.xl}'
    padding: '12px 24px'
  button-primary-hover:
    backgroundColor: '{colors.ember-amber-bright}'
  button-secondary:
    backgroundColor: '{colors.charcoal}'
    textColor: '#e7e5e4'
    rounded: '{rounded.xl}'
    padding: '12px 24px'
  button-secondary-hover:
    backgroundColor: '{colors.cinder}'
  button-ghost:
    backgroundColor: 'transparent'
    textColor: '{colors.parchment}'
    rounded: '{rounded.xl}'
    padding: '12px 24px'
  button-ghost-hover:
    textColor: '{colors.glow-amber}'
  input-field:
    backgroundColor: '{colors.charcoal}'
    textColor: '{colors.bone}'
    typography: '{typography.title}'
    rounded: '{rounded.xl}'
    padding: '16px'
---

# Design System: Hearth

## 1. Overview

**Creative North Star: "The Lamp-Lit Living Room"**

Hearth is a dark, warm room with one source of light. The shell is a near-black with a trace of brown (`shell-black`), and everything else is lit from within: poster and backdrop artwork supplies the drama, and a single amber accent plays the role of the lamp. The interface chrome stays low and quiet so two people on a couch can look at titles, not at controls. This is a product surface that serves one job, choosing tonight's watch, and the visual system exists to lower the friction of that choice.

Density is moderate and finite. A shelf, a short Tonight tray, one suggestion. Layering is tonal, built from the stone ramp (soot, charcoal, cinder) with translucent overlays where artwork sits behind text. Corners are soft and generous, presses give a small physical response, and serif titles give the app the feel of a film programme rather than a control panel. Streaming-service fluency is borrowed (poster-forward, cinematic backdrops, horizontal rails) but never its engagement machinery.

The system rejects what PRODUCT.md rejects: gamified or social apps, generic dark SaaS dashboards (cold blue-grey panels, glass cards, gradient accents), and algorithmic recommenders (match percentages, ranked or scored suggestions, "because you watched"). The recommendation surfaces below are the bounded exception.

**Key Characteristics:**

- Near-black warm shell; amber as the only brand accent.
- Serif titles over a system sans body; uppercase tracked labels with an 11px floor.
- Soft, large radii (12px controls, 16px to 24px containers, full pills for chips).
- Artwork-first: posters and backdrops are the saturated element, chrome recedes.
- Tonal depth first, shadow second; blur only where text must sit on artwork.
- Dim-room comfort: no pure black, no pure white, no glare.

## 2. Colors

A restrained palette: tinted warm neutrals carry the surface and one amber voice carries action, progress and emphasis.

### Primary

- **Ember Amber** (#d97706, Tailwind amber-600): the primary action fill, paired with dark `soot` text. Used for the one main call to action on a surface.
- **Bright Ember** (#f59e0b, amber-500): hover state of primary, progress bars, timing numerals, active icons.
- **Glow Amber** (#fbbf24, amber-400): text-level emphasis, ghost button hover, the "balanced" energy chip, small highlights.
- **Hearth Ash** (#fde68a, amber-200): rare soft highlight text on dark amber-tinted panels. Amber also appears as translucent washes (`amber-500/10` to `/30`, `amber-900/20` to `/50`) for selected, focused and "currently watching" states.

### Secondary

- **Light Sky** (#38bdf8, sky-400): the "light" energy chip only.
- **Focused Red** (#f87171, red-400): the "focused" energy chip, and danger text and borders (`red-900/20` to `/40` fills).

### Neutral

- **Shell Black** (#0c0a09, stone-950): the app shell, `theme-color`, and everything behind the notch, home indicator and overscroll gutter. Also the end stop of backdrop vignettes.
- **Soot** (#1c1917, stone-900): panels, cards and modal surfaces, often at 40% to 90% opacity over artwork.
- **Charcoal** (#292524, stone-800): inputs, secondary buttons, raised chips.
- **Cinder** (#44403c, stone-700): borders, dividers, secondary-button hover.
- **Ash Grey** (#78716c, stone-500): non-text decoration and inactive icons only. Readable muted text starts at Smoke (`stone-400`), with contrast checked on its actual surface.
- **Smoke** (#a8a29e, stone-400): placeholder and secondary body text.
- **Parchment** (#d6d3d1, stone-300): default body and button text.
- **Bone** (#f5f5f4, stone-100): titles and input text; the brightest text in the app.

### Named Rules

**The One Lamp Rule.** Amber is the only brand hue. On any screen it marks the primary action and the current state, nothing else. Its rarity is what makes it read as warmth.

**The Warm Neutral Rule.** Every grey is a stone (warm-tinted). Pure `#000` and `#fff` are forbidden; text tops out at Bone and the floor is Shell Black.

**The Energy Code Rule.** Sky, amber and red appear together only as the light / balanced / focused energy indicator, always with a text label, never as color alone.

**The World Tile Artwork Rule.** Tonight World tiles use designer-made banner cards (`public/assets/worlds/<id>/card.webp`, about 780x190, roughly 4:1), with the World's logo baked into a rich tonal gradient and a soft corner highlight. Never overlay a separate logo or apply per-World wordmark width fractions, which would duplicate the name. These cards are artwork, not UI chrome, and are the one place gradient fills appear on Tonight. Marvel red, DC blue and Star Wars amber-brown cards are allowed because colour never encodes state, progress, priority or meaning. Each tile is a button with the World name as its accessible name; the image is decorative with empty alt text (`alt=""`). A warm stone background sits under the image, and the serif World name shows if the image fails. The neutral All collections tile has no tint.

## 3. Typography

**Display Font:** the platform serif (`ui-serif`, Georgia, Cambria, Times) for all titles, names and the search input.
**Body Font:** the system sans stack (`-apple-system`, `BlinkMacSystemFont`, Segoe UI, Roboto, Helvetica Neue).
**Label/Mono Font:** the platform monospace, only for season and episode numerals and timing figures.

**Character:** A film programme set on a phone. Serif gives titles a human, literary warmth; the system sans keeps metadata and controls native and quiet. No webfonts are loaded, so type is instant and matches the device.

### Hierarchy

- **Display** (serif, 400, `clamp(1.875rem, 4vw, 3rem)`, 1.2, tracking -0.025em): the title block of a details modal over its backdrop.
- **Headline** (serif, 400, 1.5rem to 1.875rem, 1.2): collection and modal headings.
- **Title** (serif, 400, 1.125rem, 1.35): card titles, list rows, the search input.
- **Body** (sans, 400, 0.875rem, 1.5): descriptions and supporting copy; cap at 65ch to 75ch.
- **Label** (sans, 700, 0.6875rem / 1rem, tracking 0.1em to 0.15em, uppercase): metadata, status, section eyebrows. The Tailwind `text-label` utility is 11px with a 16px line height. Mono at the same size for numerals. This is a floor, not the default size for controls or decision-critical copy.

### Named Rules

**The Serif Names Things Rule.** Serif is for things with names (titles, collections, the space). Sans is for things that describe or act (metadata, buttons, helper text).

**The Small Caps Eyebrow Rule.** Section eyebrows and metadata are at least 11px, bold, uppercase, widely tracked, and `stone-400` or lighter on dark surfaces. They label; they never carry primary information. Anything a user must read to decide goes at 14px or larger.

## 4. Elevation

Depth is tonal first. Surfaces step up the stone ramp (Shell Black, Soot, Charcoal, Cinder) and rely on 1px borders in Cinder or translucent stone rather than heavy shadow. Shadows exist as warm ambient lift on the primary action and as deep, soft shadows under modals and floating artwork. Blur is permitted only where text or controls must stay legible over a poster or backdrop, and it is always paired with a dark translucent fill.

### Shadow Vocabulary

- **Lamp glow** (`box-shadow: 0 10px 15px -3px rgba(120, 53, 15, 0.2)`, amber-900 at 20%): under the primary button; a warm lift, not a drop.
- **Card lift** (`shadow-lg`, black-tinted): poster cards and rails.
- **Modal depth** (`shadow-2xl`, black-tinted): details modals and the space switcher.
- **Title scrim** (`drop-shadow(0 2px 10px rgba(0, 0, 0, 0.6))`): serif titles set directly over backdrop art.
- **Vignette** (radial gradient from transparent to `rgba(12, 10, 9, 0.8)` to Shell Black): backdrops fade into the shell instead of ending in an edge.

### Named Rules

**The Dim Room Rule.** Surfaces are flat at rest; lift and glow answer state or float above artwork. If a shadow is visible against Shell Black as a grey halo, it is too light; use black or warm amber-900 only.

**The Functional Blur Rule.** Backdrop blur is a legibility device over imagery, never decoration. A blurred panel on a plain Shell Black background is wrong. Modal scrims are flat `bg-stone-950/85` without blur. Use that literal stone color for opacity: `bg-shell` uses `var(--shell-bg)`, whose current Tailwind definition does not support `bg-shell/NN` opacity modifiers.

## 5. Components

Soft and tactile: generous radii, a physical press, warm hover shifts. Use shared primitives in `src/components/ui/` so accessibility and state behavior remain consistent. State colors may change immediately; motion animates transform and opacity only and honors reduced motion. Avoid `transition-all`.

### Buttons

- **Shape:** gently curved (12px radius), 24px by 12px padding, label centered with 8px icon gap.
- **Primary:** Ember Amber fill, Soot text, warm Lamp glow shadow. Hover brightens to Bright Ember.
- **Secondary:** Charcoal fill, `stone-200` text, 1px Cinder border. Hover lifts to Cinder.
- **Ghost:** transparent, Parchment text; hover shifts text to Glow Amber.
- **Danger:** `red-900/20` fill, red-400 text, `red-900/30` border; hover deepens the fill.
- **Glass:** `stone-900/60` fill with backdrop blur and a Charcoal border, for controls floating over artwork only.
- **API:** `Button` exposes `primary` (default), `secondary`, `ghost`, `danger` and `glass` variants. Use primary for the main action, secondary for supporting actions, ghost for low emphasis, danger for destructive actions and glass only over artwork. Pass the native button props and `className` for context sizing.
- **Press / Disabled:** `active:scale-95` on every variant; reduced motion resets the press scale. Disabled drops to 50% opacity with a not-allowed cursor. Interactive targets are at least 44px.

### Chips

- **Style:** full pill, bold uppercase label, tracked; at least 11px for static badges. `SelectChip` controls use 12px text and a 44px minimum target.
- **State:** energy chips use a solid 400-level fill (sky, amber, red) with the matching 950 text; status and filter chips use translucent stone or amber washes. `SelectChip` exposes selection with `aria-pressed` and an underlined selected label; use it for short sets such as vibe, energy and type. Its default selected state is an amber wash. Supply an icon or visible text, and use `selectedClassName` for the energy-specific selected treatment.
- **Energy source:** `src/config/energyStyles.js` is the single map for energy badge fills, text, icons and selected states. `ENERGY_STYLES` maps light / balanced / focused; `getEnergyStyle` falls back to balanced. Poster bands and badges index the map directly so unknown energy displays neither.

### Cards / Containers

- **Corner Style:** poster cards 12px; panels and modals 16px to 24px.
- **Background:** Soot at 40% to 90% opacity; poster art fills the card, with a bottom scrim for text.
- **Shadow Strategy:** Card lift at rest, Modal depth for overlays (see Elevation).
- **Border:** 1px Cinder or `stone-800/60`; none on poster art.
- **Internal Padding:** 16px to 24px, varied by content density.
- **Energy band:** a 4px band across the top of each poster in the energy color (sky, amber or red), always backed by an energy label elsewhere on the card.
- **Progress:** TV progress uses `ProgressBar`, normally a 6px Bright Ember bar along the poster base; watched titles gain a check, not a color change alone. `value` is clamped to 0 to 100; `min` keeps a visible sliver for started items. Use `heightClassName` for track height and `square` for poster-base edges. The fill stays full width and uses `transform: scaleX(...)`, never animated width. Supply `label` for standalone progress to expose `role="progressbar"` and its value; bars next to a text count stay decorative.
- **Landscape collections:** `CollectionCardLandscape` reserves two fixed, top-aligned zones. The title or logo zone is `h-12 sm:h-14`; the metadata zone is `h-8`. Long titles clamp to two lines and logos retain their proportions. The count and year start consistently across cards. Years use `whitespace-nowrap tabular-nums`, with spacing rather than a separator dot. A started collection uses a 2px top progress line, and completion also has a text badge.

### Dialogs / Icon Actions

- **Dialog:** use `Dialog` for modal roots and `useDialog` when an existing root needs the same behavior. Mount only while open. Both provide `role="dialog"`, `aria-modal`, initial focus, a focus trap, topmost-only Escape and Tab handling, and focus return to the opener on close. Give every dialog an accessible name, normally `aria-labelledby` referencing its visible title. `useDialog` accepts `initialFocusRef` for a specific initial target.
- **Scrim:** render a decorative sibling to the panel, outside the focus order (`aria-hidden="true"`, and `tabIndex={-1}` when specified). Use flat `bg-stone-950/85` without blur. If clicking outside dismisses the dialog, preserve a named close control as well.
- **IconButton:** use for icon-only controls such as close, back and dismiss. The `label` prop is required and becomes the accessible name. `plain` sits on a plain surface; `overlay` carries a dark fill and border over artwork. Both provide a 44px minimum target, visible amber focus ring and reduced-motion-aware press feedback.

### Inputs / Fields

- **Style:** `stone-800/50` fill, 1px Cinder border, 12px radius, 16px padding, serif 18px text in Bone, placeholder in Smoke.
- **Focus:** shared fields use no outline, a 2px `focus-visible:ring-amber-500/60` ring and `focus-visible:border-amber-600/60`. Warm, visible, never blue.
- **Error / Disabled:** errors use the danger red treatment with text; disabled follows the button rule.

### Navigation

- **Style:** a floating bottom dock (Add, Tonight, Library): centered, max 448px wide, 24px radius, `stone-900/40` fill with heavy backdrop blur, 1px `stone-700/50` border and a deep black shadow. It floats over scrolling posters, which is the legitimate use of blur. Each item is an icon over a 12px bold label; idle icons are Parchment/Smoke and shift to Glow Amber on hover. The current page is an inert amber wash (`amber-500/10` fill, `amber-500/20` border, amber-400 icon, amber-300 label).
- **Mobile treatment:** primary target. Controls reach 44px; the dock sits 24px plus `--safe-bottom` above the edge, and the shell paints Shell Black behind the notch and home indicator so the bezel reads as one surface.

### Tonight Hero (signature)

A carousel of cinematic backdrops fills the top of the Tonight view, vignetted into Shell Black, with a title logo when available and a large details target. Horizontal rails of poster cards sit beneath it. Every rail and shelf is finite and bounded: owned titles only, no looping, no autoplay, no infinite scroll, no auto-advancing. This is the one place the artwork is allowed to be large and loud. Keep the current rail contents and primary action behavior; visual cleanup does not change what titles are shown or what an action does. Slide changes are manual and bounded at the first and last titles.

### Motion

- Card entrances: 8px rise and fade, 420ms, `cubic-bezier(0.25, 1, 0.5, 1)`, staggered lightly.
- State motion: 200ms to 300ms ease-out on opacity and transform; progress uses a 500ms transform transition. Never animate layout properties, gradients or fills.
- `prefers-reduced-motion: reduce` removes card entrances, pulse and ping, minimizes transitions and disables smooth scrolling. Press feedback and carousel movement also respect the preference; loading spinners remain as state feedback.

### Product Register

This is a working product for two people sharing a shelf. Keep the visual language quiet and the actions literal.

- Use one clear page heading, a legible action hierarchy, visible focus and clear selected, disabled, empty, loading and error states. Keep those states in the same tonal system.
- Give forms persistent labels, keep decision-critical instructions at 14px or larger, and explain errors near the affected field. A color change alone is insufficient.
- Keep the current workflow and scope. Do not introduce a new decision CTA, cap Tonight rails, add duplicate-detection or undo behavior, change show-modal primary actions, or replace Import with a plain-title flow as part of a visual pass.
- Prefer spacing and dividers to nested cards. Use gradients only as neutral artwork scrims, with the Tonight World tile artwork exception in The World Tile Artwork Rule; never for text, button fills, decorative panels or accents. Plain backgrounds stay flat, without blur.

## 6. Do's and Don'ts

### Do:

- **Do** let poster and backdrop artwork be the saturated element; keep chrome in stone neutrals.
- **Do** use Ember Amber (#d97706) for exactly one primary action per surface, with Soot (#1c1917) text.
- **Do** tint every neutral warm (the stone ramp); end at Bone (#f5f5f4) and Shell Black (#0c0a09).
- **Do** set titles in serif and metadata in sans; keep labels at least 11px and `stone-400` or lighter, and decision-critical text at 14px or larger.
- **Do** use shared dialog, icon action, progress and selection primitives; keep interactive targets at least 44px.
- **Do** pair every color-coded state (energy, watched, in progress) with a label or icon.
- **Do** paint the shell Shell Black behind notches and overscroll, and add `--safe-*` insets to fixed bars.
- **Do** honor `prefers-reduced-motion` on any new animation, and animate transform and opacity only.

### Don't:

- **Don't** build a gamified or social app: no streaks, badges, feeds, leaderboards, counters that apply pressure, or notification nags.
- **Don't** drift into a generic dark SaaS dashboard: no cold blue-grey panels, no glass cards, no gradient accents, gradient fills or gradient text in UI chrome. The Tonight World tile gradients are artwork, as specified in The World Tile Artwork Rule.
- **Don't** show algorithmic recommender patterns: no match percentages, no "because you watched", no ranked or scored suggestions. Suggestions live only in the Recommended for you row and the More like this section, never mixed into shelf rows.
- **Don't** use blur or translucency on plain backgrounds; it is only for legibility over artwork.
- **Don't** use `#000` or `#fff`, or introduce a second brand hue beside amber.
- **Don't** add `border-left` or `border-right` wider than 1px as a colored accent on cards, rows or callouts.
- **Don't** create endless rows, autoplay or infinite scroll; the shelf is finite on purpose.
- **Don't** nest cards inside cards, or wrap content in a container when spacing would do.
- **Don't** use em dashes in interface copy.

### Collections browser and Worlds

Tonight shows Collections in two places. After the first suggestion rail (so decision content comes first) is a Worlds section under a small uppercase eyebrow without an icon, as on Currently Watching (the other rails keep their icons): one finite horizontal brand rail showing every World with something on the shelf, in fixed editorial order: Pixar, Marvel, Star Wars, Wizarding World, Disney, DreamWorks, DC, Studio Ghibli. Worlds with nothing on the shelf are skipped. Under the Worlds eyebrow, 7:2 (3.5:1) tiles at `clamp(11rem, 56vw, 15rem)` wide (about 176 to 240px) show one tile and a clear peek of the next on a phone. Tiles are never shorter than 44px; at 176px wide, a tile is 50px tall. The roughly 4:1 cards crop only a sliver at the sides. The rail is a plain scroll-snap row: no looping, cloned tiles, autoplay or auto-advance, and no edge fade needed; native scrolling and arrow keys work. Further down, directly above The Classics (and still present when Classics is absent), is a Collections rail in the same style as the other Tonight rails: every eligible saga whose World is not shown in the Worlds rail (the row reads the same World list as the rail, so changing the Worlds shown changes the row automatically) as a poster card in recent-activity order, finite and non-looping (no cloned cards, auto-advance or infinite scroll), no counts on the cards, ending, when there are more than three sagas shown or any saga is left out of the row, with one neutral stone All collections tile that opens the plain index. With every represented World in the rail, the row effectively shows only sagas in no World. The index is a back control, the title and the saga rows in recent-activity order, with no search, sort, refresh or counts. Each World tile uses designer-made banner cards (`public/assets/worlds/<id>/card.webp`, about 780x190, roughly 4:1), with the World's logo baked into a rich tonal gradient and a soft corner highlight (see The World Tile Artwork Rule). Never overlay a separate logo or apply per-World wordmark width fractions, which would duplicate the name. Each tile is a button with the World name as its accessible name; the image is decorative with empty alt text (`alt=""`). A warm stone background sits under the image, and the serif World name shows if the image fails. Tonight loads only the banner card per World; the World page hero keeps the illustrated cover art. Each World opens its page directly; a Tonight Collections saga card opens the saga page. The all-saga browser stays reachable from that last tile. There is no household Show/Hide control.

A World page opens with its illustrated cover artwork edge to edge behind the status bar, shown at its natural 16:9 (not cropped into a strip), faded into Shell Black with the vignette from Elevation, and floating back controls (`IconButton` overlay) above it. The art already carries the World name, so there is no visible title; the `h1` stays as screen-reader text and becomes the visible fallback if the image fails. Counts are screen-reader text only. Below the hero, sagas with at least two owned films get a labelled, finite, horizontal scroll-snap row of 2:3 owned-film posters, with the next poster peeking: flagged big sagas always, then the largest others (three or more films) up to six rails, and at least three rails whenever enough sagas have two films. Each has a plain serif saga heading without a chevron and a quiet right-aligned Details text button with a 44px target. Every other saga with owned films appears in a two-column index of backdrop tiles with serif saga names and no counts, headed 'More <World name>' when rails exist, otherwise 'Sagas'. Other films, Shorts & specials and TV series rails follow when present. There is no search, sort, refresh or chip row on a World page. Watched state shows as a check on the poster, never as a number. Tonight's Worlds rail, Tonight's Collections row, World-page saga rails and the media rails are the horizontal rails in Collections; the saga tile index and the saga page poster grid are grids. Poster buttons are at least 44px, scrollbars are hidden visually but native scrolling and arrow keys work, and motion respects reduced-motion. A saga tile, a rail's Details button or a Tonight Collections saga card opens a saga page as a layered dialog: backdrop hero, serif title, owned films in a three-across poster grid in release order, then provider-listed films not on the shelf, then Shorts & specials. Nested film details preserve saga and World context. All controls meet 44px targets, safe areas and amber focus styles.

### Recommendations (issue #69, approved, in build)

One finite Tonight rail titled "Recommended for you", directly after Coming Soon and before the thematic rows; no existing row moves. It shows at most six titles that follow on from what the household has watched: the next film in a started saga (release order; sequels wait for the original; unclear order means no suggestion), the next season of a finished show once it has aired, gaps in a started curated collection, more from directors the household finished, and classics in moods it often finishes. The row blends both people's private taste; "Not for us" and "Seen it" are household-wide.

- **Marker:** titles not on the shelf carry a small round plus badge in the poster's bottom-right corner (24px, Shell Black at about 85% with an amber icon and faint amber ring, labelled "Not on your shelf" for screen readers). Owned titles in the row look exactly like shelf posters. Suggestions never appear in shelf rows, and nothing is added to the shelf until someone taps Add.
- **Reason line:** one short factual line under the poster ("Next in the series", "Season 2 is out"). Never "because you watched", scores or percentages.
- **Feedback:** title details offer "Not for us" (hide for good) and "Seen it" (counts as watched, unlocking the next film in a series).
- **More like this:** a finite section in film details below Cast, up to six related films, with the same marker, watch-order and feedback rules. Films first; TV later.
- **Taste survey:** optional, never a pop-up; one watched film per full screen, four square answers in one row at the bottom (Bad, Okay, Good, Amazing, each with a simple amber face), eight per set, saved after every answer, review screen, "Another eight" or "Done for now". Only films already watched are asked about. Reached from the last tile of the Recommended row and the menu. Answers are private per person.

### Tonight thematic rows

Easy & Comforting, Need a Laugh, Get Hooked, Deep Dives, Spectacles and The Classics are distinct primary homes. Get Hooked uses the Flame icon and large cards, matching Deep Dives. Explicitly curated classic TV can join The Classics. Quick Bites is an optional extra row with unique placements, displayed in fixed thematic order; qualifying Classics always has a mood slot. Selected thematic rows keep the fixed display order: Easy & Comforting, Need a Laugh, Quick Bites, Get Hooked, Deep Dives, Spectacles, The Classics. Strength only decides which rows appear when more themes qualify than the tier allows; it does not reorder displayed rows. Tonight's picks stays alone for compact libraries. Unclassified titles and undersized themes remain available in Shelf without a catch-all row on Tonight. Within every composed thematic or compact row, titles follow only the daily seeded shuffle (`stableOrder` with the session seed); new additions and activity timestamps receive no boost. Compact libraries show "Tonight's picks". Existing tier minimums and the 12-card cap remain.
