---
title: Denton crime explorer
description: Where and when Denton police incidents happen, by crime category, since 2010.
---

<script>
	import { CATEGORIES, SLOTS } from '$lib/crimeCategories.js';
	import { TOKENS } from '$lib/designTokens.js';
	const SOURCE = 'City of Denton open data, police incidents';
	// Evidence charts take [light, dark] color pairs and switch with the theme.
	// Diverging: the design system cool arm below the baseline, its neutral mid, the warm arm above.
	const diverging = [TOKENS['viz.diverging.cool-4'], TOKENS['viz.diverging.cool-2'], TOKENS['viz.diverging.mid'], TOKENS['viz.diverging.warm-2'], TOKENS['viz.diverging.warm-4']];
	// Sequential: the caramel magnitude ramp, light to dark (dark mode flips so low values recede).
	const sequential = [TOKENS['viz.sequential.caramel.1'], TOKENS['viz.sequential.caramel.5'], TOKENS['viz.sequential.caramel.9']];
	const RECORDS_SWITCH = [{ x: 'Nov 2019', text: 'New records system' }];
</script>

```sql map_points
select day_num, crime_category, offense, block_address, lat, lon
from lake.denton_crime_incidents
where lat is not null
```

```sql coverage
select
    count(*)                                  as incidents,
    count(lat)                                as mapped,
    count(lat) / count(*)                     as mapped_share,
    min(occurred_on)                          as first_day,
    max(occurred_on)                          as last_day
from lake.denton_crime_incidents
```

```sql categories_list
select distinct crime_category, crime_category_order
from lake.denton_crime_categories
```

<p class="lab-lede">
Every incident Denton police have published since late 2019, plotted at its block. Pick a time
window, drag the slider or press play, and click categories to hide them or show only one.
</p>

<ChartCard title="Where incidents happen" subtitle="Police incidents by block and crime category · one time window at a time" source={SOURCE}>
    <CrimeMap data={map_points} height={580}/>
    <span slot="foot">
        <Value data={coverage} column=mapped fmt="#,##0"/> of <Value data={coverage} column=incidents fmt="#,##0"/>
        incidents (<Value data={coverage} column=mapped_share fmt="pct0"/>) from
        <Value data={coverage} column=first_day fmt="mmm d, yyyy"/> to <Value data={coverage} column=last_day fmt="mmm d, yyyy"/>
        have a location. Dots sit at the block, not the address, and are nudged up to 30 m so incidents on
        the same block don't hide each other. Sex offense locations are withheld by the city and never appear.
    </span>
</ChartCard>

## Trends and patterns

The category filter applies to everything below.

<Dropdown
    name=category
    data={categories_list}
    value=crime_category
    order=crime_category_order
    multiple=true
    selectAllByDefault=true
    title="Crime category"
/>

```sql monthly
select month, crime_category, sum(incidents) as incidents
from lake.denton_crime_monthly
where not is_partial_month
  and month >= '2010-01-01'
  and crime_category in ${inputs.category.value}
group by month, crime_category, crime_category_order
order by month, crime_category_order
```

```sql monthly_total
select month, sum(incidents) as incidents
from lake.denton_crime_monthly
where not is_partial_month
  and month >= '2010-01-01'
  and crime_category in ${inputs.category.value}
group by month
order by month
```

<BiChart
    data={monthly_total}
    x=month
    y=incidents
    names={{ incidents: 'Incidents' }}
    size="lg"
    annotations={RECORDS_SWITCH}
    title="Incidents per month since 2010"
    subtitle="Police incidents in the selected categories, per month · complete months only"
    note="The records system changed in November 2019; compare like with like on either side of it."
    source={SOURCE}
/>

The city switched records systems in November 2019. Some categories jump or drop around that
line because offenses started being recorded differently, not because crime changed: "all other
offenses" roughly triples, and drunkenness fades out, with none recorded after 2021. Compare like
with like on either side of it.

<BiMultiples
    data={monthly}
    facet=crime_category
    facetOrder={CATEGORIES}
    colors={SLOTS}
    x=month
    y=incidents
    chart={{ area: true, endLabels: true }}
/>

<p class="lab-note">One chart per category, each with its own scale: compare shapes, not heights.</p>

```sql yoy
with bounds as (select max(month) as current_month from lake.denton_crime_monthly),
counts as (
    select
        crime_category,
        crime_category_order,
        sum(incidents) filter (where month >= current_month - interval 12 month and month < current_month) as last_12,
        sum(incidents) filter (where month >= current_month - interval 24 month and month < current_month - interval 12 month) as prior_12,
        min(current_month) - interval 12 month   as window_start,
        min(current_month) - interval 1 day      as window_end
    from lake.denton_crime_monthly, bounds
    where crime_category in ${inputs.category.value}
    group by all
)
select *, last_12 / prior_12 - 1 as change
from counts
order by crime_category_order
```

```sql yoy_total
select sum(last_12) as last_12, sum(prior_12) as prior_12, sum(last_12) / sum(prior_12) - 1 as change
from ${yoy}
```

### Last 12 months vs the 12 before

<p class="lab-note">
<Value data={yoy} column=window_start fmt="mmm yyyy"/> to <Value data={yoy} column=window_end fmt="mmm yyyy"/>,
compared with the same months a year earlier. The latest weeks are usually a little low, because reports
are added late.
</p>

<BiTable
    data={yoy}
    totalData={yoy_total}
    totalLabel="All selected"
    title="Change in incidents, last 12 months vs the 12 before"
    subtitle="Police incidents per category · a fall is good"
    columns={[
        { id: 'crime_category', title: 'Category' },
        { id: 'last_12', title: 'Last 12 months', format: 'number', decimals: 0, scale: 'none' },
        { id: 'prior_12', title: 'Prior 12 months', format: 'number', decimals: 0, scale: 'none' },
        { id: 'change', title: 'Change', format: 'change', decimals: 1, bars: true, better: 'down' }
    ]}
/>

```sql seasonality
with monthly as (
    select
        crime_category,
        crime_category_order,
        month(month)                      as month_num,
        strftime(month, '%b')             as month_name,
        -- per day, so short months like February do not look quiet
        avg(incidents / days_in_month)    as avg_per_day
    from lake.denton_crime_monthly
    where era = 'current'
      and month >= '2020-01-01' and month < '2026-01-01'
      and crime_category in ${inputs.category.value}
    group by all
)
select
    *,
    avg_per_day / avg(avg_per_day) over (partition by crime_category) as seasonal_index
from monthly
order by crime_category_order, month_num
```

### Seasonality

<ChartCard
    title="Which months run busy or quiet, category by category"
    subtitle="Incidents per day in each month vs that category's own yearly average · 2020–2025"
    note="Warm cells run above average, blue cells below. 1.10 means 10% busier than a typical month. Hover a cell for its value."
    source={SOURCE}
>
<Heatmap
    data={seasonality}
    x=month_name
    xSort=month_num
    y=crime_category
    ySort=crime_category_order
    value=seasonal_index
    valueFmt="0.00"
    valueLabels=false
    colorScale={diverging}
    min={0.75}
    max={1.25}
    cellHeight={28}
    leftPadding={60}
/>
</ChartCard>

```sql hourly
select
    occurred_isodow::integer                                           as weekday_num,
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][occurred_isodow::integer] as weekday,
    occurred_hour::integer                                             as hour,
    count(*)                                                           as incidents
from lake.denton_crime_incidents
where not is_midnight_timestamp
  and crime_category in ${inputs.category.value}
group by all
order by weekday_num, hour
```

### Day of week and hour

<ChartCard
    title="When incidents happen in the week"
    subtitle="Incidents since November 2019 by weekday and the hour they occurred"
    note="Incidents logged at exactly midnight are left out: that is where the system puts unknown times."
    source={SOURCE}
>
<Heatmap
    data={hourly}
    x=hour
    y=weekday
    ySort=weekday_num
    value=incidents
    valueFmt="#,##0"
    valueLabels=false
    colorScale={sequential}
    cellHeight={24}
/>
</ChartCard>

```sql blocks
with bounds as (select max(occurred_on) as last_day from lake.denton_crime_incidents)
select
    block_address                 as block,
    count(*)                      as incidents,
    mode(offense)                 as top_offense
from lake.denton_crime_incidents, bounds
where block_address is not null
  and occurred_on > last_day - interval 365 day
  and crime_category in ${inputs.category.value}
group by all
order by incidents desc
limit 15
```

### Busiest blocks, last 12 months

Blocks on Loop 288 and University Drive lead, mostly for theft and shoplifting. A single block
can hold one large property, like a big store or an apartment complex, that generates many reports.

<BiTable
    data={blocks}
    title="The 15 blocks with the most incidents"
    subtitle="Police incidents in the selected categories, last 365 days"
    columns={[
        { id: 'block', title: 'Block' },
        { id: 'incidents', title: 'Incidents', format: 'number', decimals: 0, scale: 'none', bars: true },
        { id: 'top_offense', title: 'Most common offense' }
    ]}
/>

## About this data

```sql category_offenses
select
    crime_category,
    any_value(fbi_crime_class)                                        as fbi_class,
    string_agg(offense, ', ' order by incidents desc)                 as offenses,
    sum(incidents)                                                    as incidents
from lake.denton_crime_categories
where incidents > 0
group by crime_category, crime_category_order
order by crime_category_order
```

### What's in each category

The eight groups follow FBI definitions. **Violent crime** is the FBI's: murder, rape (including
sodomy and sexual assault with an object), robbery and aggravated assault. **Burglary**,
**larceny-theft** and **motor vehicle theft** are the FBI's three main property crimes, each kept
separate. Everything else uses the FBI's split into crimes against persons, property and society,
with society divided into drugs & alcohol and other public-order offenses. Arson counts as an
FBI property crime but is too rare to map on its own, so it sits in "Other property crime".

<BiTable
    data={category_offenses}
    title="NIBRS offenses in each category"
    subtitle="Most common first · all incidents since 2010"
    columns={[
        { id: 'crime_category', title: 'Category' },
        { id: 'offenses', title: 'NIBRS offenses, most common first', wrap: true },
        { id: 'incidents', title: 'Incidents', format: 'number' }
    ]}
/>

<div class="lab-source">

- **Source:** City of Denton open data portal, police incident records: one export for
  2009–2019 and one for November 2019 onward. Offense labels from both are mapped to FBI NIBRS
  names (`transform/seeds/denton_offense_map.csv`), then to the eight categories
  (`transform/seeds/nibrs_crime_categories.csv`).
- **Locations** are hundred-blocks geocoded with the free US Census geocoder, placed mid-block.
  About 86% of incidents since 2019 have one; DUI arrests on highways often don't.
- **Withheld:** the city doesn't publish locations for sex offenses; the few that came through,
  plus human trafficking incidents, are dropped here too.
- **Reporting lag:** the most recent week or two fill in as reports are added.
- **Pipeline:** `ingest/sources/denton.py` → `stg_denton__crime_incidents` → `fct_crime_incidents` (dbt) → this page.

</div>
