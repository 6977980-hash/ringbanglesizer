# ChatGPT audit 3 (2026-12-25), batch 1: wrong sizes

Theme 0.23.0 (pages version unchanged at 23). Report with every finding: https://claude.ai/artifact/BSqMmo466zR77SMn2bLVwN

## What changed
- **V-01** `converter.js`: a measurement outside 13.7-24.2 mm shows a warning only, no size table.
- **V-02, N-01** `sizer.js` (`parseRing`, `parseBangle`): the whole text has to make sense. Minus signs, impossible fractions and left-over words are "could not read"; impossible sizes get a range message. New: several systems in one text (`US 7 (EU 54)`, `2.6 (60.3 mm)`), no-space forms (`EU54`), inches (`0.68 in`, `7.5 in` around a bangle), decimal comma.
- **V-03** `EU 14`: asks which scale the shop meant, with buttons (`shop.picks`).
- **V-04, N-02** bangle hand and photo: no size above 3.4 or below 1.10; a message instead, so Save, Share, Size card and Will it fit are not available. `nearestBangleUp()` now returns null above the chart.

## Rules to keep
- mm in the text wins over a size with a country, which wins over a bare number (`rank`).
- Photo keeps its 0.8 mm tolerance, so 83.4 mm still counts as 3.4.
- "14 in" is India 14; "in" means inches only below 4.

## Rollback
Revert the merge commit of this PR; no database or page content is involved.
