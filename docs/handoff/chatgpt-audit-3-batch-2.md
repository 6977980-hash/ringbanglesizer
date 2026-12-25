# ChatGPT audit 3 (2026-12-25), batch 2: privacy and analytics

Theme 0.23.1, pages version 24.

## What changed
- **V-08** privacy policy section 3 no longer says that no sizing data goes to Google Analytics; it matches section 1. The `rbs_mm` event field is no longer sent (the size already tells it).
- **V-10** policy says that old `?ask=NAME` links (made before 2026-11-12) do reach the hosting provider's logs. The links still work.
- **V-11** `resultTracker()` in `sizer.js`: one 6 s timer per tool, cancelled when the result is cleared, out of range, or the tool is closed. The starting size is not counted when a visitor only switches method (`chosen.match/mm/hand/photo`).
- **N-09** policy section 6 and the widget FAQ describe what is really stored.

## GA4 note
The `rbs_mm` custom dimension, if one exists, stops filling from this release. Nothing else changes in reports.

## Rollback
Revert the merge commit of this PR and bump `RBS_PAGES_VERSION` again, so the old policy text is synced back to the pages.
