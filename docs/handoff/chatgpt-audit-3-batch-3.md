# ChatGPT audit 3 (2026-12-25), batch 3: precision, wording, small fixes

Theme 0.24.0, pages version 25.

- **V-05** switching units keeps the exact mm (`convertOnUnitChange` returns a reader), so the size never changes.
- **V-06** the converter shows the picked size first. If the size is a chart row (`rowFor`), it shows that row. Otherwise it shows the nearest US quarter, UK half letter and EU whole mm (`between`), and the closest standard half size on its own line.
- **V-07** US labels round to a quarter first (7.99 reads as US 8).
- **V-12, V-19** accuracy text separates phone, monitor and coin; "bank card, or an ID card of the same size"; no year in `seo_title`. The accuracy figures are still design targets, not test results.
- **N-03** bangle fit note no longer talks about ring quarter sizes.
- **N-04** Save, Share and Size card appear only after the visitor has a result, or taps "Yes, this is my size" on the starting size.
- **N-05** size 7 page quotes the chart's N½ and O; a content test checks it.
- **N-06** Share inside the widget links to the full tool.
- **N-07** tables that scroll sideways can be reached with the keyboard.

Not done, waits on Ali: batch 4 (consent banner V-09, GA4 user-provided data N-08), phone and caliper accuracy test.

## Rollback
Revert the merge commit of this PR and bump `RBS_PAGES_VERSION` again so the old page text is synced back.
