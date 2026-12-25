# ChatGPT final check (2026-12-25): four fixes

Theme 0.24.2, pages version 27. No conversion maths changed.

- **Sizes that contradict each other** ("US 7 (EU 70)", "2.6 (50 mm)"): "Will it fit?" gives no verdict. It says the sizes do not match and shows one button per size. `readParts` compares every pair, so the order does not matter. Limits: `RING_TOL` 0.6 mm, `BANGLE_TOL` 1.6 mm (half a bangle size).
- **Bangle "diameter", "dia", "across"**: the number is read as a diameter, so "diameter 190 mm" is out of range. Without a word, 190 mm and 7.5 in are still read as the distance around.
- **Converter**: says when the closest half size is smaller (EU 76, EU 64, EU 69, India 24, India 29). Past the last chart size it no longer suggests the next half size up.
- **Accuracy wording**: home FAQ, How We Measure FAQ, bangle photo text and photo result say "designed to". These are design targets; the phone and caliper test is still open.

## Rollback
Revert the merge commit of this PR and set `RBS_PAGES_VERSION` to a new, higher number.
