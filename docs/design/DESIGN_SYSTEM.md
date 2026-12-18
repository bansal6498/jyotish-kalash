# Jyotish Kalash — design system

The Home screen (redesign of 2026-12-04) is the **reference design** for the whole app.
Every new screen uses the same colours, type, shapes and patterns. Reference image:
[home-reference.webp](home-reference.webp) (the empty chip row under "Bedroom / Main door" in
that capture is a known rendering bug, not part of the design).

Code: tokens in `mobile/src/theme/` (`colors.ts`, `typography.ts`, `spacing.ts`), shared
pieces in `mobile/src/features/home/ui.tsx` (`SerifText`, `SectionTitle`, `Gradient`).
Do not hard-code new colours when a token exists; add a token if a colour is reused.

## Look and feel

Night sky and gold, taken from the logo. Dark navy surfaces with gold accents for
"hero" and feature content; warm ivory page background for lists and reading content.
Calm, premium, devotional — no bright saffron/red blocks, no flat grey Material look.

## Priorities

The app earns from consultations (astrologer, Vastu), the shop (gemstones, Rudraksha, yantras,
puja items) and pooja/remedies. Screens put those first and keep them one tap away; free
content (horoscope, Kundli, Panchang, tips) is compact and sits below, to bring people back.
Keep Home short: about two screens on a 6" phone.

## Colour

| Token | Hex | Use |
|---|---|---|
| `night` | `#10152B` | Hero background, dark cards, text/icons on gold |
| `nightBar` | `#181C3A` | Tab bar, dark card base, gradient end stop |
| `nightRaised` | `#25265E` | Raised surfaces on navy, icon colour on ivory chips |
| `violet` | `#6854A5` | Secondary accent on navy |
| `gold` | `#D6AE68` | Primary accent: CTAs, active states, rings, big numbers |
| `goldDeep` | `#7A5A22` | Gold-coloured text on ivory (AA contrast) |
| `goldWash` | `#F3EDE0` | Pale gold button/panel on ivory |
| `ivory` | `#F8F6F0` | Page background; primary text on navy |
| `lavender` | `#C9C6E3` | Secondary text on navy |
| `lavenderMuted` | `#B9B6D6` | Tertiary text, inactive tab icons |
| `ink` | `#10152B` | Primary text on ivory |
| `inkMuted` | `#5E5B78` | Secondary text on ivory |
| `hairline` | `#ECE6D8` | Card borders on ivory |

Feature accents (used inside one section, on navy):
- Kundli Matching: rose `#E59AB5` (icon), `#F0B4C9` (text); gradient `#3A2B5E → nightBar`.
- Vastu: teal `#7FD1B9`; gradient `#1D3A44 → nightBar`. On Home, Vastu is part of the "Astrologer & Vastu" booking card, whose icon is a gold North Indian Kundli chart that also reads as a floor plan.
- Shop & Services booking card: plum gradient `#4A2C5E → nightBar`, gold bag icon, "Explore" CTA.
- Kundli card gradient: `#2B2A6B → nightBar`.
- Status: good = green, neutral = gold, bad = rose/red pill (e.g. "Inauspicious") on a
  translucent tint of the same colour.

Translucent gold is used a lot: `rgba(214,174,104,0.14–0.16)` for active pills and CTA
backgrounds, `0.28–0.3` for card borders on navy, `0.08` for halos.

## Typography

- **Headings / display:** Tiro Devanagari Hindi (`serifFamily`, via `SerifText` /
  `SectionTitle`). Section titles ~22px ink on ivory; card titles 20px ivory on navy;
  the hero date number is large gold serif.
- **Body / UI:** Noto Sans (English) and Noto Sans Devanagari (Hindi) through `AppText`
  (`fontFamily(language, weight)`), weights regular/medium/bold.
- Sizes: body 14–16, caption 12–13, eyebrow labels 11.5 bold with letter-spacing 1
  (e.g. "TODAY'S VASTU TIP").
- Every string goes through i18n (en + hi); Devanagari needs the taller line heights
  already in `textVariants`.

## Shape and spacing

- Screen side margin **20**. Gap between sections **28**; title → content **12**.
- Card radius **24** (big feature cards), **20** (row cards), **12–16** (inner panels/buttons).
- Pills/chips fully rounded (radius = height/2), height 34–36, horizontal padding 12–14.
- Hero bottom corners rounded (~28) where the navy meets the ivory page.
- Min touch target 48 (`touchTarget`).
- Shadows via RN `boxShadow`, soft and dark: `0 12px 28px rgba(0,0,0,0.28)` on navy cards,
  lighter on ivory cards.

## Component patterns

- **Inner screens**: `NavyHeader` (`mobile/src/components/NavyHeader.tsx`) on an ivory page:
  serif title, one-line subtitle, gold-ringed round buttons (`NavyIconButton`), optional
  fact tiles under the title. Content below in white cards (radius 20–22, hairline border).
- General tokens: `primary` = navy (filled buttons, selected chips/tabs, links on ivory),
  `primarySoft` = pale gold, `background` = ivory, `text` = ink — so shared form controls
  already match.

- **Navy hero** with faint gold concentric rings and small stars in the background,
  greeting + name, avatar button top-right (gold ring).
- **Info chips** on navy: translucent fill, thin border, label muted + value bold.
- **Timeline / data panel** on navy: bordered rounded panel, small labels in lavender,
  values bold ivory, gold markers.
- **Feature card** (Kundli style): vertical gradient card, 84px gold-ringed medallion with
  radial glow and line icon, serif title, short muted body, pill CTA "View →" in the
  accent colour on its translucent tint. Optional gold badge (e.g. "36").
- **Selectable circle chips** (horoscope signs): 54px circles, 26px stroke icons
  (stroke 1.7, round caps); selected = navy fill, gold icon, gold ring + glow; label under.
- **Topic chips** (Vastu): pill with icon + label; selected = solid accent fill, dark text.
- **Row card**: dark navy rounded row — avatar/icon left, bold title + muted subtitle,
  gold solid button right ("Book").
- **Primary button**: solid gold, `night` text, radius 12–14, full width in cards.
- **Secondary button on ivory**: `goldWash` fill, `goldDeep` bold text.
- **Ivory cards**: white/ivory surface, `hairline` border, radius 20–24.
- **Tile grid** (Spiritual discovery): 3 columns, white tiles, round tinted icon well,
  bold label, muted "Coming soon" sub-label.
- **Icons**: thin line style (Ionicons outline or custom SVG strokes ~1.5–1.7), gold on
  navy, `nightRaised`/accent on ivory.
- **Tab bar**: `nightBar` background, gold active icon/label inside a 44×28 pill with
  `rgba(214,174,104,0.16)`, inactive `lavenderMuted`.
- **Status bar**: light content over navy.
- Gradients: `Gradient` from `features/home/ui.tsx` (react-native-svg), absolutely filling
  the card; card has `overflow: 'hidden'`.
