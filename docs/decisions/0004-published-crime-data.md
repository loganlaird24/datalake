# 0004: What Denton crime data the public site may publish

Status: Accepted · Date: 2026-11-29

## Context
Denton's portal publishes incident-level data with block addresses. Republishing it on an
interactive map makes it easier to find than the source does, so we set our own floor.

## Decision
The site's only path to data is `site/sources/lake/*.sql` (one file per published table). For
crime:
- **Never published:** incident IDs, raw offense labels (some historic ones are free text
  naming people or exact addresses; the mart already drops them), court/traffic case data
  (`fct_traffic_cases`, raw under `private/`).
- **Locations:** hundred-block only (as the city publishes), nudged up to 30 m in a fixed
  per-incident direction so stacked incidents stay visible.
- **Withheld locations:** sex offenses (the city withholds them; the few that slipped through
  are dropped) and human trafficking.
- **Map scope:** points come from the current records system only (2019-11-06 onward). Monthly
  counts go back to 2010 with the system change marked, because category mix shifts at that
  date are recording artifacts.

## Revisit when
Adding any new Denton dataset to `site/sources/`: apply the same review (identifiers, free
text, sensitive locations) before it's published.
