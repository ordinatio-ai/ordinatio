# Design Principles — Extracted from Best-in-Class Sites

> Derived from: Harvey.ai, Odd Ritual Golf, Monpaco.fr, Manet.agency
> Last updated: April 11, 2026

## 1. RESTRAINT IN TYPE SCALE

Every site uses **5-6 font sizes max** on the entire page. No in-between sizes.

| Site | Sizes Used |
|---|---|
| Harvey | 14, 16, 20, 32, 48, 72 |
| Odd Ritual | 14, 16, 18, 22, 32, 42 |
| Monpaco | 16, 19, 24, 29, 38, 54 |
| Manet | 18, 36, 44, 48, 58, 72 |

**Principle:** Pick 5-6 sizes. Each jump should be dramatic (at least 1.3x). Never use a size between two established steps.

## 2. WEIGHT DOES LESS THAN YOU THINK

None of these sites use heavy bold. Harvey's hero heading is weight **400**. Manet's is **400**. Odd Ritual's largest text is **500**. The hierarchy comes from **size** and **color**, not boldness.

| Site | Heaviest weight used | Where |
|---|---|---|
| Harvey | 500 (medium) | Section headings only |
| Odd Ritual | 600 | Buttons only |
| Monpaco | 700 | One hero headline |
| Manet | 700 | One blog heading |

**Principle:** Default to 400. Use 500 for emphasis. Reserve 600-700 for one element per page max (usually a CTA or hero). If everything is bold, nothing is.

## 3. NEGATIVE LETTER-SPACING ON LARGE TEXT

Every site applies negative letter-spacing on headings >24px. This tightens the characters and creates a premium, editorial feel.

| Site | Large text letter-spacing |
|---|---|
| Harvey | -0.0125em (72px), -0.01em (32-48px) |
| Odd Ritual | -1.26px on 42px (-0.03em) |
| Manet | -0.72px on 72px (-0.01em), -0.576px on 58px |

**Principle:** Apply `letter-spacing: -0.01em` on anything above 24px. Go to `-0.02em` for 60px+.

## 4. LINE-HEIGHT COMPRESSES AS TEXT GROWS

Body text needs breathing room (1.5-1.7). Large headings need to be tight (1.0-1.1). There's a consistent inverse relationship.

| Size Range | Line Height |
|---|---|
| 14-16px (body) | 1.3-1.5 |
| 20-24px (subtitle) | 1.2-1.3 |
| 32-48px (heading) | 1.05-1.1 |
| 58-72px (hero) | 1.0-1.1 |

**Principle:** `line-height = 1.5 - (fontSize - 16) * 0.008`. Larger text = tighter leading.

## 5. SPACING IS A SMALL, RIGID SCALE

Harvey uses exactly 3 spacing values: 64, 128, 160. No site uses more than 4-5 spacing values for section padding.

| Site | Spacing Values |
|---|---|
| Harvey | 64, 128, 160 |
| Odd Ritual | 0, 20, 240 |
| Monpaco | 50, 80, 100 |
| Manet | 0, 80, 125 |

**Principle:** Define 3-4 spacing values. Use only those. Asymmetric (different top vs bottom) is deliberate and common.

## 6. SECTIONS OWN THEIR FULL VIEWPORT

Every site's major sections are at least 100vh. Harvey, Odd Ritual, and Manet all use full-viewport sections as the primary content unit.

**Principle:** Each section is a "slide" — it should fill the screen. Content is vertically centered within it. The user scrolls between "slides."

## 7. CONTENT IS LEFT-ALIGNED OR CENTER-LEFT

None of these sites center everything. Harvey puts its sizzle text left-aligned at 40% width. Manet left-aligns at roughly 20% from left edge. Odd Ritual splits into asymmetric grids.

**Principle:** Don't center by default. Left-align major text blocks. Center only when symmetry is the point (CTA, footer).

## 8. ONLY 2-3 TEXT COLORS

| Site | Text Colors |
|---|---|
| Harvey | Dark (#0f0e0d), Medium (#706d66), Faint (10-30% opacity) |
| Odd Ritual | Black, White, Gray (#686060) |
| Monpaco | Warm white (#ffdcd2), Blue (#5f69ff), Dark (#1e1e1c) |
| Manet | White (#fff), Gray (rgba 255 0.6), Dark gray |

**Principle:** One dark, one medium, one faint. Never more than 3 text colors. Accent color appears in elements (buttons, borders) but rarely in body text.

## 9. CONTAINER WIDTH IS GENEROUS

| Site | Max Width | Side Padding |
|---|---|---|
| Harvey | 1728px | 32px |
| Odd Ritual | None (full bleed) | 0px |
| Monpaco | 1540px | 20px |
| Manet | None (full bleed) | ~32px |

**Principle:** Don't constrain content to 1100px. Use 1440-1728px or full-bleed. Let content breathe.

## 10. SCROLL-DRIVEN TRANSITIONS, NOT DECORATION

Every site uses scroll-triggered animations, but they're always functional — revealing content, highlighting the active item, transitioning between sections. No decorative animations that don't serve the content.

**Principle:** Animation should reveal or emphasize. If removing the animation doesn't lose information, the animation is decoration — cut it.

## Our Design System Values

Based on these 10 principles, our system uses:

```
Type:     14 / 16 / 20 / 32 / 48 / 72
Weight:   400 (default) / 500 (emphasis) / 600 (CTA only)
Spacing:  64 / 128 / 160
Container: 1440px, 32px side padding
Colors:   Dark, Medium (0.6 opacity), Faint (0.2 opacity)
Letters:  normal (body), -0.01em (>24px), -0.02em (>60px)
Line-ht:  1.5 (body), 1.3 (20px), 1.1 (32px), 1.05 (48px+)
```
