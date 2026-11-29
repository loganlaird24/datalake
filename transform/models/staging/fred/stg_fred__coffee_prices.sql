-- One row per (month, series). Unpivots each per-series CSV into long form and
-- keeps the value from the most recent ingestion if a month was re-landed.
with raw as (
    select * from {{ source('fred', 'coffee_prices') }}
),
long as (
    unpivot raw
    on columns(* exclude (observation_date, filename, ingested))
    into name series_id value price_usd_cents_lb
),
ranked as (
    select
        cast(observation_date as date)                         as month,
        series_id,
        case series_id
            when 'PCOFFOTMUSDM' then 'arabica'
            when 'PCOFFROBUSDM' then 'robusta'
        end                                                    as bean,
        try_cast(price_usd_cents_lb as double)                 as price_usd_cents_lb,
        ingested                                               as ingested_on,
        row_number() over (partition by series_id, observation_date
                           order by ingested desc, filename desc)             as rn
    from long
)
select * exclude (rn), month::varchar || '|' || series_id as price_id
from ranked
where rn = 1 and price_usd_cents_lb is not null
