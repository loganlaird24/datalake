---
title: Brewed Insights Lab
description: Data projects built on a one-laptop lakehouse (DuckDB, dbt, Parquet), by Brewed Insights.
hide_title: true
---

```sql coffee_latest
select
    month,
    arabica_usd_cents_lb / 100.0 as arabica
from lake.coffee_prices
order by month desc
limit 1
```

```sql coffee_span
select min(month) as first_month from lake.coffee_prices
```

```sql crime_totals
select
    sum(incidents)  as incidents,
    min(month)      as first_month
from lake.denton_crime_monthly
```

<div class="mt-2 mb-8">
  <h1 class="markdown text-3xl font-bold tracking-tight mb-3">Brewed Insights Lab</h1>
  <p class="markdown text-lg text-base-content-muted max-w-2xl">
    Data projects built end to end: public data is collected, modeled and tested in a small
    lakehouse on one laptop, then published here as dashboards. Every number on this site is
    computed from that data when the site is built.
  </p>
</div>

<div class="grid gap-4 sm:grid-cols-2 not-prose">

  <a href="/coffee-markets" class="group block rounded-lg border border-base-300 bg-base-100 p-5 no-underline transition-colors hover:border-primary">
    <div class="text-xs font-semibold uppercase tracking-wider text-base-content-muted">Dashboard</div>
    <div class="mt-1 text-xl font-bold text-base-content group-hover:text-primary">Coffee markets</div>
    <p class="mt-2 text-sm text-base-content-muted">
      Monthly arabica and robusta world prices: trends, the arabica premium, and
      year-over-year swings since <Value data={coffee_span} column=first_month fmt="yyyy"/>
    </p>
    <div class="mt-4 flex items-baseline gap-2 text-sm text-base-content-muted">
      <span class="text-lg font-semibold text-base-content"><Value data={coffee_latest} column=arabica fmt="usd2"/></span>
      <span>per lb arabica, <Value data={coffee_latest} column=month fmt="mmm yyyy"/></span>
    </div>
  </a>

  <a href="/denton-crime" class="group block rounded-lg border border-base-300 bg-base-100 p-5 no-underline transition-colors hover:border-primary">
    <div class="text-xs font-semibold uppercase tracking-wider text-base-content-muted">Explorer</div>
    <div class="mt-1 text-xl font-bold text-base-content group-hover:text-primary">Denton crime explorer</div>
    <p class="mt-2 text-sm text-base-content-muted">
      Where and when Denton, Texas police incidents happen: an animated map by crime category,
      long-run trends, seasonality and time of day.
    </p>
    <div class="mt-4 flex items-baseline gap-2 text-sm text-base-content-muted">
      <span class="text-lg font-semibold text-base-content"><Value data={crime_totals} column=incidents fmt="#,##0"/></span>
      <span>incidents since <Value data={crime_totals} column=first_month fmt="yyyy"/></span>
    </div>
  </a>

  <a href="/lakehouse" class="group block rounded-lg border border-base-300 bg-base-100 p-5 no-underline transition-colors hover:border-primary sm:col-span-2">
    <div class="text-xs font-semibold uppercase tracking-wider text-base-content-muted">How it is built</div>
    <div class="mt-1 text-xl font-bold text-base-content group-hover:text-primary">The lakehouse behind this site</div>
    <p class="mt-2 text-sm text-base-content-muted">
      The architecture, the tools and why they were picked, how data is tested, what is kept
      private, and the full dbt documentation with lineage for every published table.
    </p>
  </a>

</div>
