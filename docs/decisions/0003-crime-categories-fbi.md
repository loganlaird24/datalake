# 0003: Denton crime grouped into 8 categories on FBI definitions

Status: Accepted · Date: 2026-11-29

## Context
Denton's incidents map to 34 NIBRS offense groups, too many for map colors or stacked charts.
The user asked for the law-enforcement standard grouping.

## Decision
`transform/seeds/nibrs_crime_categories.csv` maps every NIBRS offense to a `crime_category` and
an `fbi_crime_class` (violent / property / null), carried through `dim_crime_offense`,
`fct_crime_incidents` and `agg_crime_monthly`:

1. **Violent crime**: the FBI definition: murder & nonnegligent manslaughter, rape (incl. sodomy
   and sexual assault with an object), robbery, aggravated assault.
2. **Burglary**, 3. **Larceny-theft**, 4. **Motor vehicle theft**: the FBI's main property
   crimes, kept separate.
5. **Other crimes against persons**, 6. **Other property crime**: NIBRS crimes-against
   buckets for the rest.
7. **Drugs & alcohol**, 8. **Other / public order**: NIBRS crimes against society, split in two.

Arson is FBI property crime (`fbi_crime_class = property`) but too rare to map, so it sits in
"Other property crime". Category order and colors live in `site/components/crimeCategories.js`.
That's the dataviz skill's validated palette, red-first so violent crime is red.

## Trade-offs
- Not a single official taxonomy: it combines FBI violent/property crime (the old UCR Part I)
  with NIBRS crimes-against. That's why the seed keeps one row per offense, so it can be audited.
- 8 colors can't all be told apart on a map (every pair is adjacent; no 8-color set passes the
  all-pairs colorblind check). The map's legend can hide categories or isolate one, and
  tooltips name the category.

## Revisit when
A story needs a different cut (e.g. UCR Part I vs II only, or domestic-related flags): add a
column to the seed rather than editing categories in place.
