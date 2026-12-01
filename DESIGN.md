---
name: TSS Shop
description: Commerce software for shops that would rather sell than configure.
colors:
  awning: "#1e5b3f"
  awning-deep: "#164530"
  canvas: "#fafaf7"
  canvas-stripe: "#e4ddcb"
  slate: "#1f2624"
  chalk: "#f3f1ea"
  chalk-dim: "rgb(243 241 234 / 0.66)"
  chalk-faint: "rgb(243 241 234 / 0.16)"
  marigold: "#f4b400"
  pine: "#c98b4a"
  mute: "color-mix(in srgb, #1f2624 66%, #fafaf7)"
  rule: "color-mix(in srgb, #1f2624 14%, transparent)"
typography:
  display:
    fontFamily: "Big Shoulders Display, Arial Narrow, sans-serif"
    fontSize: "clamp(3.2rem, 7vw, 6rem)"
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: "0.005em"
  headline:
    fontFamily: "Big Shoulders Display, Arial Narrow, sans-serif"
    fontSize: "clamp(2.6rem, 5.4vw, 4.6rem)"
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: "0.005em"
  title:
    fontFamily: "Big Shoulders Display, Arial Narrow, sans-serif"
    fontSize: "1.6rem"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "0.03em"
  body:
    fontFamily: "Geist, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "1.08rem"
    fontWeight: 400
    lineHeight: 1.6
  label:
    fontFamily: "Geist, ui-sans-serif, system-ui, -apple-system, Segoe UI, sans-serif"
    fontSize: "0.76rem"
    fontWeight: 700
    letterSpacing: "0.01em"
rounded:
  edge: "3px"
  ticket: "4px"
  board: "6px"
spacing:
  module: "48px"
  gutter: "24px"
  section: "112px"
components:
  button-primary:
    backgroundColor: "{colors.marigold}"
    textColor: "{colors.slate}"
    typography: "{typography.title}"
    rounded: "{rounded.ticket}"
    padding: "15px 24px 15px 38px"
  button-primary-small:
    backgroundColor: "{colors.marigold}"
    textColor: "{colors.slate}"
    rounded: "{rounded.ticket}"
    padding: "10px 16px 10px 28px"
  board:
    backgroundColor: "{colors.slate}"
    textColor: "{colors.chalk}"
    rounded: "{rounded.board}"
    padding: "clamp(28px, 4vw, 56px)"
  price-tag:
    backgroundColor: "{colors.canvas-stripe}"
    textColor: "{colors.slate}"
    padding: "40px 16px 22px"
  nav-awning:
    backgroundColor: "{colors.awning}"
    textColor: "{colors.canvas}"
    padding: "14px 24px"
  signup-field:
    backgroundColor: "{colors.canvas}"
    textColor: "{colors.slate}"
    rounded: "{rounded.board}"
    padding: "8px 8px 8px 20px"
---

# Design System: TSS Shop

## Overview

**Creative North Star: "The Market Stall"**

Opening a store on TSS is putting up a market stall: awning up, board chalked, selling by noon. Every surface is a physical thing you would find at a stall. Headlines are chalked on slate boards framed in pine; actions are marigold price tickets with a punched hole; small facts hang as tags on strings; the nav and the closing sign-up are the striped awning itself, finished with a scalloped valance. The ground is plain canvas white, so the objects carry the identity.

Density is generous and rhythmic. The 48px awning stripe is the grid module: the content width is 26 modules, stripes and scallops repeat at one module, and section spacing is a module multiple or close to it. Motion is physical: hanging boards sway, tags swing on hover, steps are chalked in as they are reached, tickets tilt on their punch hole.

This system governs the marketing site (`/`), scoped under `.lp`. The merchant admin keeps its own navy-and-brass styling, which this document does not describe. The merchant storefront shown inside the trade preview is a merchant theme, treated as content, and keeps its own serif and tones.

**Key Characteristics:**
- Objects, not cards: boards, tickets, tags, awnings, crates.
- One action colour: marigold appears on primary actions, highlights and live status, and nowhere as decoration fill.
- Condensed, heavy, uppercase display type in chalk on slate; Geist for everything you read.
- Soft gravity shadows under hanging things; no hard offsets, no glass.
- Status is chalked text with a small dot.

## Colors

A stall palette: awning green and canvas, chalkboard slate and chalk, one marigold accent, and a pine timber.

### Primary
- **Awning Green** (awning): the stall's colour. Nav band, the green counter section, approved-state tone, and the first stripe of every awning.
- **Awning Shade** (awning-deep): the second, tonal stripe in the nav and closing-CTA bands. Only used inside stripes.

### Secondary
- **Marigold Ticket** (marigold): every primary action (the ticket), the selected trade, the open FAQ price, the hero headline highlight, focus rings, text selection, the live dot, Paid status, chart lines and progress meters.

### Tertiary
- **Pine Crate** (pine): timber. Board frames (10px, 8px on small boards), the counter ledge, crate slats. Never text, never a fill behind copy.

### Neutral
- **Canvas White** (canvas): page ground, text on green, the sign-up field, hanging stat tickets.
- **Canvas Stripe** (canvas-stripe): the light stripe of the valance, the face of hero price tags, and the assistant's reply bubble (left-aligned, labelled "Assistant" beside a marigold round mark) in the counter chat.
- **Chalkboard Slate** (slate): board surface, body ink on canvas, footer ground, the user chat bubble.
- **Chalk** (chalk): text and strokes on slate.
- **Chalk Dim** (chalk-dim): secondary text on slate, un-chalked ghost steps.
- **Chalk Faint** (chalk-faint): dashed chalk rules, meter tracks and FAQ rules on slate.
- **Mute** (mute): secondary text on canvas.
- **Rule** (rule): 1 to 1.5px dividers and outlines on canvas.

### Named Rules
**The One Ticket Rule.** Marigold is the colour of the thing you press or the thing that is live. If a marigold element is neither, it is wrong.

**The Stripe Module Rule.** Every awning is a two-tone vertical stripe exactly one module (48px) wide, and its valance scallops are one module across. Stripes are tonal (awning on awning-deep) for bands that carry text, and awning on canvas-stripe for valances.

## Typography

**Display Font:** Big Shoulders Display (self-hosted variable woff2, weights 100 to 900), falling back to Arial Narrow
**Body Font:** Geist (with ui-sans-serif, system-ui)

**Character:** Big Shoulders is the hand-lettered market board: tall, condensed, heavy, always uppercase. Geist is the quiet small print beside it.

### Hierarchy
- **Display** (800, clamp(3.2rem, 7vw, 6rem), 0.92): the hero headline and the closing CTA. Uppercase, balanced wrap, max about 12 to 13ch.
- **Headline** (800, clamp(2.6rem, 5.4vw, 4.6rem), 0.92): section heads. Max 10 to 14ch.
- **Title** (700 to 800, 1.3 to 1.9rem, 1 to 1.1, 0.02 to 0.04em tracking, uppercase): board titles, step names, tag names, FAQ questions, the ticket label, footer column heads.
- **Figure** (800 to 900, 3.4 to 4.6rem, 0.9): chalked numbers (the tally, hanging stat tickets). Tabular numerals where numbers update.
- **Body** (400, 1.05 to 1.14rem, 1.6): ledes and section copy, max 30 to 34rem; FAQ answers max 54ch.
- **Label** (600 to 700, 0.72 to 0.92rem): status, fine print, nav links, crate names (crate names uppercase at 0.06em).

### Named Rules
**The Chalk Board Rule.** Display type is Big Shoulders, uppercase, 700 or heavier. Geist never sets a headline, and Big Shoulders never sets a paragraph.

**The Highlight Rule.** Emphasis inside a headline is either marigold text or a slightly rotated (-1.2deg) marigold swipe behind the words, at most one per headline.

## Layout

Content sits in a centred wrap of 26 modules (1248px) with a 24px side gutter. Sections alternate canvas, slate boards and green bands, with vertical padding around 96 to 120px. Section heads either stack (gap 20px) or split 1.3fr / 1fr from 900px. Major two-column layouts open at 1000px: hero 1.1fr / 1fr with the tally board hung in the right column, the trade explorer as a 300px sticky rail beside the preview stall, and the counter as 1fr / 1.15fr. The steps section pins its board for 240vh from 900px wide and 640px tall, and stacks below that. Mobile collapses everything to one column; trade rows become a horizontal scroller below 1000px; nav links move into an awning-green sheet below 900px.

## Elevation & Depth

Depth is gravity. Objects that hang or sit on the stall drop a soft, blurred, downward shadow in slate; nothing is offset sideways and nothing is glassy. Boards add an inset shade so the slate reads as a recessed surface inside its frame.

### Shadow Vocabulary
- **Board** (`box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.25), inset 0 2px 18px rgb(0 0 0 / 0.35), 0 18px 36px -14px rgb(31 38 36 / 0.45), 0 3px 6px rgb(31 38 36 / 0.18)`): every chalkboard.
- **Hanging drop** (`filter: drop-shadow(0 6px 8px rgb(31 38 36 / 0.28))` up to `0 10px 10px`): tickets, tags, stat tickets. A drop-shadow filter so the punched holes and clipped silhouettes cast correctly.
- **Valance** (`filter: drop-shadow(0 4px 3px rgb(31 38 36 / 0.22))`): the scalloped edge over the page.
- **Shelf** (`box-shadow: 0 30px 60px -28px rgb(31 38 36 / 0.4)`): the preview browser under the stall awning; a lighter `0 12px 24px -16px` for the assistant's proposal slip.

### Named Rules
**The Gravity Rule.** Shadows fall straight down and blur. A hard, unblurred offset shadow is not part of this world.

## Shapes

Corners are small and practical: 3px for signs and chips, 4px for tickets, trade rows and nav targets, 6px for boards and the sign-up field. Silhouettes do the expressive work instead of radii: tickets carry a punched hole masked out at their left end, tags are clipped into a pointed-shoulder tag shape with a hole at the top, awnings end in a one-module scalloped valance, crates are open-topped pine boxes with slats. The assistant's proposal is a square slip with a 6px coloured band across its top. Dashed 1.5px chalk lines divide lists on slate.

## Components

### Buttons
- **Primary, the price ticket:** marigold with slate Big Shoulders 800 uppercase label at 1.25rem, 4px corners, a 6px punched hole 17px from the left edge, resting at -1.5deg. Hover lightens toward white and swings to 2deg on the spring easing; active settles level. The arrow nudges 4px. Small ticket: 1rem, 4px hole, used in the nav and inside the proposal slip. This is the only primary-action style.
- **Secondary, the chalked link:** 600 weight, 2px underline offset 7px, in faint chalk on slate or rule on canvas; the underline turns marigold on hover.
- **Text button:** inline underlined text, underline marigold on hover.
- **Focus:** 2px marigold outline, 3px offset, everywhere.

### Boards
- **Style:** slate with a subtle chalk-smudge gradient, 10px pine frame (8px on small boards), 6px corners, Board shadow, chalk text.
- **Uses:** hero headline board, hanging tally board (hung from two strings, swaying ±0.6deg over 6s, pauses on hover), the sticky steps board, the FAQ price list, small report boards on the counter.

### Price Tags and Hanging Tickets
- **Hero tags:** canvas-stripe face, Big Shoulders title over Geist small text, clipped tag silhouette with a 5px hole, each hung on a 2px string at its own small tilt (-3 to 2.5deg), swinging on hover.
- **Stat tickets:** canvas, figure in Big Shoulders 900, strung from a shared line on the green band, swinging on hover.

### Status
- **Style:** bold Geist label (700, 0.76rem) with a 7px dot before it. Paid: marigold dot. Packed: hollow 1.5px chalk ring. Shipped: solid chalk dot. In the proposal slip, approved uses an awning dot, pending marigold, declined and human slate.
- Never a pill or filled badge.

### Navigation (the awning)
- Sticky full-width band of tonal awning stripes, wordmark in canvas with "shop" in marigold, links in canvas at 86% opacity with a 10% canvas hover wash, small ticket on the right. A canvas-stripe scalloped valance hangs beneath and rolls up to 55% height on scroll. Below 900px, a burger opens an awning-green sheet.

### Trade Rows
- White rows with a 1.5px rule border, 4px corners and a punched hole, Big Shoulders title with a Geist note. Hover slides 6px and tilts -0.6deg on the spring. The selected trade is marigold with a 3px slate progress bar along its foot; choosing a trade re-colours the preview stall's awning.

### Steps Board
- A pinned board where each step is ghost chalk until reached, then wipes in left to right, its tally marks draw in marigold and a chalk tick draws on. A thin marigold meter shows progress.

### Price-List FAQ
- On a board: each question is a Big Shoulders uppercase line, followed by a solid 2px chalk leader rule and a small 3px price chip. Open: rule and chip turn marigold, chip text slate. Hover tilts the chip -3deg. Answers expand by grid-row transition.

### Closing Awning and Sign-up
- The valance drops down over a tonal-striped awning band; centred display headline in canvas, then a canvas field with a full ticket inside. The field shows a 3px marigold outline on focus-within; it stacks below 560px.

### Motion
- **Spring** (`cubic-bezier(0.34, 1.56, 0.64, 1)`): objects with weight that tilt, drop or settle: tickets, trade rows, the stall sign, FAQ price chips, crate fills, the key switch.
- **Ease-out quart** (`cubic-bezier(0.25, 1, 0.5, 1)`): everything else, including tag swings, chalk wipes and stroke draws.
- Reduced motion turns off all animation under `.lp` and leaves drawn strokes in their finished state.

## Do's and Don'ts

### Do:
- **Do** make every primary action a marigold price ticket with its punched hole and resting tilt.
- **Do** keep awning stripes and valance scallops exactly one 48px module wide.
- **Do** set display type in Big Shoulders Display, 700 or heavier, uppercase, chalk on slate or slate on canvas.
- **Do** frame chalkboards in pine and hang hanging things from visible 2px strings.
- **Do** show status as bold text plus a 7px dot (Paid marigold, Packed hollow ring, Shipped solid chalk).
- **Do** let shadows fall straight down and blur.

### Don't:
- **Don't** use dot-pattern textures anywhere; the user refused them.
- **Don't** put eyebrow or kicker labels above headings.
- **Don't** render status as pills or filled badges.
- **Don't** use hard offset shadows.
- **Don't** use glass, blur panels or translucent frosted surfaces.
- **Don't** use marigold as decoration that is neither an action nor a live signal.
- **Don't** apply this system to the admin, or apply it to the merchant theme shown inside the preview stall.
