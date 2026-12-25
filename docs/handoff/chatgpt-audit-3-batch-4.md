# ChatGPT audit 3 (2026-12-25), batch 4: consent and GA4

Theme 0.24.1, pages version 26.

- **V-09** Consent Mode default in `inc/site.php`, printed before Tag Manager: in the EEA, the UK and Switzerland (`RBS_CONSENT_REGIONS`) analytics and ad storage are denied, so no `_ga` cookies are set there. No banner. Google resolves the region, so it works with cached pages. Elsewhere nothing changes.
- **N-08** "Allow user-provided data capabilities" switched off in container GTM-55J58VQK (version 2, 2026-12-25). Undo: Tag Manager > Versions > version 1 > Publish.
- Printable sheet preview can be scrolled with the keyboard (left over from N-07).

Before AdSense: add a Google-certified consent tool (CMP) that updates these defaults, and update policy sections 3, 4, 5 and 8.

## Rollback
Revert the merge commit of this PR and bump `RBS_PAGES_VERSION` again.
