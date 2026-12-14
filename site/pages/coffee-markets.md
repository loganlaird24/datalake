---
title: Coffee markets
description: Arabica vs robusta prices since 1992, from IMF data via FRED.
---

<script>
	const SOURCE = 'IMF Primary Commodity Prices, via FRED';
	const PRICE_NAMES = { arabica: 'Arabica', robusta: 'Robusta' };
</script>

```sql latest
with p as (
    select
        month,
        arabica_usd_cents_lb / 100.0                                   as arabica,
        robusta_usd_cents_lb / 100.0                                   as robusta,
        arabica_premium / 100.0                                        as premium,
        lag(arabica_usd_cents_lb, 12) over (order by month) / 100.0    as arabica_py,
        lag(robusta_usd_cents_lb, 12) over (order by month) / 100.0    as robusta_py,
        lag(arabica_premium, 12) over (order by month) / 100.0         as premium_py
    from lake.coffee_prices
)
select * from p
order by month desc
limit 1
```

```sql prices
select
    month,
    arabica_usd_cents_lb / 100.0 as arabica,
    robusta_usd_cents_lb / 100.0 as robusta
from lake.coffee_prices
order by month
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
select month, arabica_yoy as arabica, robusta_yoy as robusta
from lake.coffee_prices
where arabica_yoy is not null
order by month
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

<p class="lab-lede">
Monthly world prices for the two coffee species that make up nearly all traded coffee.
<strong>Arabica</strong> (the "Other Mild Arabica" benchmark) is the specialty-grade bean;
<strong>robusta</strong> is hardier, higher in caffeine, and the base of most instant coffee and espresso blends.
</p>

<div class="lab-stats">
    <StatTile data={latest} value=arabica reference=arabica_py period=month label="Arabica" context="USD/lb" decimals={2} better=none/>
    <StatTile data={latest} value=robusta reference=robusta_py period=month label="Robusta" context="USD/lb" decimals={2} better=none/>
    <StatTile data={latest} value=premium reference=premium_py period=month label="Arabica premium" context="USD/lb over robusta" decimals={2} better=none/>
</div>

## Three decades of prices

<BiChart
    data={prices}
    x=month
    y={['arabica', 'robusta']}
    names={PRICE_NAMES}
    unit="USD/lb"
    size="lg"
    title="Arabica and robusta move together, and both set records this cycle"
    subtitle="World price per pound, monthly average · since 1992"
    source={SOURCE}
/>

The two beans move together (correlation <Value data={peaks} column=correlation fmt="num2"/> across the full series), and both hit record highs in this cycle: arabica peaked at <Value data={peaks} column=arabica_peak fmt="usd2"/> in <Value data={peaks} column=arabica_peak_month fmt="mmm yyyy"/>, robusta at <Value data={peaks} column=robusta_peak fmt="usd2"/> in <Value data={peaks} column=robusta_peak_month fmt="mmm yyyy"/>.

## The arabica premium

How much more a pound of arabica costs than a pound of robusta.

<BiChart
    data={premium}
    x=month
    y=premium
    names={{ premium: 'Arabica premium' }}
    area={true}
    unit="USD/lb"
    title="The premium swings far more than either price"
    subtitle="Arabica price minus robusta price, monthly average"
    source={SOURCE}
/>

The premium is far less stable than either price. In 2024 robusta rallied harder than arabica and
the yearly average gap shrank to its narrowest since 2018; by 2025 arabica pulled away again.

<BiChart
    data={premium}
    x=month
    y=ratio
    names={{ ratio: 'Arabica ÷ robusta' }}
    unit="×"
    decimals={1}
    size="sm"
    title="Arabica as a multiple of the robusta price"
    subtitle="Arabica price ÷ robusta price, monthly"
    source={SOURCE}
/>

## Year-over-year change

<BiChart
    data={yoy}
    x=month
    y={['arabica', 'robusta']}
    names={PRICE_NAMES}
    percent={true}
    signed={true}
    title="Both beans regularly swing by double digits in a year"
    subtitle="Price change vs the same month a year earlier (PY), monthly"
    source={SOURCE}
/>

## Annual averages

<BiTable
    data={annual}
    sortable={true}
    scroll={true}
    title="Yearly average prices"
    subtitle="Average of the monthly prices · the current year is partial"
    source={SOURCE}
    columns={[
        { id: 'year', title: 'Year', format: 'year' },
        { id: 'arabica', title: 'Arabica', format: 'number', unit: 'USD/lb', decimals: 2 },
        { id: 'robusta', title: 'Robusta', format: 'number', unit: 'USD/lb', decimals: 2 },
        { id: 'premium', title: 'Premium', format: 'number', unit: 'USD/lb', decimals: 2, bars: true }
    ]}
/>

<div class="lab-source">

**Source:** IMF Primary Commodity Prices, via FRED series
[PCOFFOTMUSDM](https://fred.stlouisfed.org/series/PCOFFOTMUSDM) and
[PCOFFROBUSDM](https://fred.stlouisfed.org/series/PCOFFROBUSDM).
**Pipeline:** `ingest/sources/fred.py` lands the CSVs → `stg_fred__coffee_prices` → `fct_coffee_prices_monthly` (dbt) → this page.

</div>
