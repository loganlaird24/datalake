---
title: Coffee markets
description: Arabica vs robusta prices since 1992, from IMF data via FRED.
---

```sql latest
select
    month,
    arabica_usd_cents_lb / 100.0   as arabica,
    robusta_usd_cents_lb / 100.0   as robusta,
    arabica_premium / 100.0        as premium,
    arabica_yoy,
    robusta_yoy
from lake.coffee_prices
order by month desc
limit 1
```

```sql prices
select
    month,
    arabica_usd_cents_lb / 100.0 as "Arabica",
    robusta_usd_cents_lb / 100.0 as "Robusta"
from lake.coffee_prices
order by month
```

```sql prices_long
unpivot ${prices} on "Arabica", "Robusta" into name bean value usd_lb
```

```sql premium
select
    month,
    arabica_premium / 100.0                                   as premium,
    arabica_usd_cents_lb / robusta_usd_cents_lb               as ratio
from lake.coffee_prices
order by month
```

```sql yoy
select month, arabica_yoy as "Arabica", robusta_yoy as "Robusta"
from lake.coffee_prices
where arabica_yoy is not null
order by month
```

```sql yoy_long
unpivot ${yoy} on "Arabica", "Robusta" into name bean value yoy
```

```sql annual
select
    year(month)                                   as year,
    avg(arabica_usd_cents_lb) / 100.0             as arabica,
    avg(robusta_usd_cents_lb) / 100.0             as robusta,
    avg(arabica_premium) / 100.0                  as premium
from lake.coffee_prices
group by 1
order by 1 desc
```

```sql peaks
select
    (select max(arabica_usd_cents_lb) from lake.coffee_prices) / 100.0  as arabica_peak,
    (select arg_max(month, arabica_usd_cents_lb) from lake.coffee_prices) as arabica_peak_month,
    (select max(robusta_usd_cents_lb) from lake.coffee_prices) / 100.0  as robusta_peak,
    (select arg_max(month, robusta_usd_cents_lb) from lake.coffee_prices) as robusta_peak_month,
    (select corr(arabica_usd_cents_lb, robusta_usd_cents_lb) from lake.coffee_prices) as correlation
```

Monthly world prices for the two coffee species that make up nearly all traded coffee.
**Arabica** (the "Other Mild Arabica" benchmark) is the specialty-grade bean;
**robusta** is hardier, higher in caffeine, and the base of most instant coffee and espresso blends.

_Latest month: <Value data={latest} column=month fmt="mmmm yyyy"/>. Prices are US dollars per pound._

<BigValue data={latest} value=arabica title="Arabica" fmt="usd2" comparison=arabica_yoy comparisonFmt="pct1" comparisonTitle="YoY"/>
<BigValue data={latest} value=robusta title="Robusta" fmt="usd2" comparison=robusta_yoy comparisonFmt="pct1" comparisonTitle="YoY"/>
<BigValue data={latest} value=premium title="Arabica premium" fmt="usd2"/>

## Three decades of prices

<LineChart
    data={prices_long}
    x=month
    y=usd_lb
    series=bean
    yFmt="usd2"
    yAxisTitle="USD / lb"
    colorPalette={['#c0703a', '#6c9bbf']}
/>

The two beans move together (correlation <Value data={peaks} column=correlation fmt="num2"/> across the full series), and both hit record highs in this cycle: arabica peaked at <Value data={peaks} column=arabica_peak fmt="usd2"/> in <Value data={peaks} column=arabica_peak_month fmt="mmm yyyy"/>, robusta at <Value data={peaks} column=robusta_peak fmt="usd2"/> in <Value data={peaks} column=robusta_peak_month fmt="mmm yyyy"/>.

## The arabica premium

How much more a pound of arabica costs than a pound of robusta.

<AreaChart
    data={premium}
    x=month
    y=premium
    yFmt="usd2"
    yAxisTitle="USD / lb"
    colorPalette={['#c0703a']}
/>

The premium is far less stable than either price. In 2024 robusta rallied harder than arabica and
the yearly average gap shrank to its narrowest since 2018; by 2025 arabica pulled away again.

<LineChart
    data={premium}
    x=month
    y=ratio
    yFmt="num1"
    yAxisTitle="Arabica ÷ Robusta"
    title="Price ratio"
    colorPalette={['#c0703a']}
/>

## Year-over-year change

<LineChart
    data={yoy_long}
    x=month
    y=yoy
    series=bean
    yFmt="pct0"
    colorPalette={['#c0703a', '#6c9bbf']}
/>

## Annual averages

<DataTable data={annual} rows=12>
    <Column id=year fmt="####"/>
    <Column id=arabica fmt="usd2"/>
    <Column id=robusta fmt="usd2"/>
    <Column id=premium title="Premium" fmt="usd2"/>
</DataTable>

---

**Source:** IMF Primary Commodity Prices, via FRED series
[PCOFFOTMUSDM](https://fred.stlouisfed.org/series/PCOFFOTMUSDM) and
[PCOFFROBUSDM](https://fred.stlouisfed.org/series/PCOFFROBUSDM).
**Pipeline:** `ingest/sources/fred.py` lands the CSVs → `stg_fred__coffee_prices` → `fct_coffee_prices_monthly` (dbt) → this page.
