# Visual quality rubric
Load when: scoring a design or running benchmarks.

Weighted score = Σ(score × weight) / 100. Pass: weighted ≥ 3.5, no axis below 2, no deterministic failure. Subjective axes are scored by humans first; AI critic scores are recorded separately and labelled self-assessment.

| Axis | Weight | Kind |
| --- | ---: | --- |
| Art direction | 15 | subjective |
| Typography | 15 | subjective |
| Composition | 15 | subjective |
| Visual hierarchy | 10 | subjective |
| Spacing and rhythm | 10 | subjective |
| Brand coherence | 10 | subjective |
| Originality | 10 | subjective |
| Accessibility | 5 | deterministic |
| Implementation readiness | 5 | mixed |
| Native Figma structure | 5 | deterministic |

Levels (1 / 3 / 5; 2 and 4 sit between)
- Art direction: 1 no discernible idea; 3 coherent but familiar; 5 a nameable concept every choice serves.
- Typography: 1 default faces, flat scale, broken wrapping; 3 sound pairing and scale with minor measure or leading faults; 5 deliberate pairing, clear roles, measure 45–75, refined leading.
- Composition: 1 stacked blocks without focal point; 3 clear focal point, conventional grid; 5 purposeful asymmetry, active negative space, memorable structure.
- Visual hierarchy: 1 several elements compete; 3 order readable with effort; 5 three-second squint gives the intended order.
- Spacing and rhythm: 1 arbitrary or touching gaps; 3 consistent but uniform; 5 one scale with deliberate compression and release.
- Brand coherence: 1 could be any brand; 3 fits the category; 5 fits this brand's personality sliders and voice.
- Originality: 1 three or more anti-patterns; 3 one anti-pattern or no signature move; 5 none plus a signature move.
- Accessibility: 1 any contrast or size failure in primary content; 3 failures only in decorative or tertiary text; 5 all checks pass.
- Implementation readiness: 1 placeholder copy, inconsistent values; 3 realistic copy, a few one-off values; 5 realistic copy, tokens reused, buildable intent.
- Native Figma structure: 1 unnamed or detached layers; 3 Auto Layout with generic names; 5 Auto Layout throughout, named groups, keyed key layers, styles reused.

Deterministic checks: text contrast vs nearest filled ancestor; body ≥ 16 px; line height ≥ 1.4× for body; fixed-width body measure 35–90 characters (width ÷ (fontSize × 0.5)); ≤ 2 font families; action height ≥ 44 px; no font fallback warning; every stack named or keyed; node count ≤ 200.
