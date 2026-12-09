# Interface: states, icons, imagery and ergonomics
Load when: always for product or app UI; for marketing pages that show controls.

**Interactive states.** Every interactive element has a designed state set, built from the same tokens:
| State | Treatment |
| --- | --- |
| default | as specified |
| hover | fill +6 % lighter or darker; cards lift with a 1 px border in the accent |
| pressed | fill −8 %; scale 98 % |
| focus | 2 px accent ring, 2 px offset (keyboard) |
| selected / active | accent fill with ink text, or accent border 2 px, plus a check or filled icon |
| disabled | 40 % opacity, no hover; keep the label readable |
| unavailable | muted fill, strikethrough or "Full" label, not clickable |
| loading | spinner or skeleton in place of the label; width unchanged |
The focus ring needs 3 : 1 against its ground: an accent blue on navy fails (about 2.4 : 1), so on dark grounds use a light tint of the accent (for example #8FA8FF on #0A1633, about 6 : 1).
**Interaction states frame.** Beside the page, deliver one frame titled "<Brand> — Interaction states" with:
- the key product flow, step by step, as the same card in each state (for example booking: hover and focus, loading, confirmed);
- one row per repeated element (tile, list row), showing default, hover, focus, selected and unavailable side by side with a caption and a one-line rule.
Show hover with a pointer icon (hand-pointing, fill, 32) on the hovered item. A loading button keeps its width.
Show at least the selected and unavailable states in a page where choice exists, and deliver a states board (button, chip, input, slot, card) beside product UI.

**Iconography.** One family (Phosphor). Regular weight for UI, fill only for active or selected. Sizes 16 (inline in small text), 20 (body, buttons), 24 (navigation, cards), 32 (feature). An icon in a button sits 8 from its label. Icon-only buttons are 40 / 48 targets. Never mix outline and filled icons in one row without a state reason.

**Imagery.** One treatment per page: same radius family, same scrim recipe, same colour grade. Fixed ratios: 16:9 (wide), 4:5 (portrait cards), 1:1 (thumbnails). Source images at ≥ 1.5× their display size; no watermarks, third-party logos or unreadable text on photos; keep the subject clear of overlapping cards.

**Ergonomics.** Touch targets ≥ 44 pt (iOS) / 48 dp (Android); pointer targets ≥ 40 px, never under 32. Minimum text 12 px, body 16 px. Contrast WCAG AA: 4.5:1 for text, 3:1 for large text and UI borders. Line length 45–75 characters. Mobile primary actions sit in the thumb zone (bottom third).

**Platform guidelines.**
- Web: 12-column grid; breakpoints 1440 / 1024 / 768 / 390; hover and focus states required.
- iOS (HIG): 390 × 844 frame, safe areas 47 top / 34 bottom, navigation bar 44, tab bar 49 + safe area, SF-like system spacing 16 margins.
- Android (Material 3): 360–412 wide, 16 margins, 8 dp grid, top app bar 64, navigation bar 80, FAB 56.
