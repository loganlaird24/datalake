-- Analysis-ready monthly coffee prices: arabica vs robusta, spread, and YoY change.
with p as (
    select month, bean, price_usd_cents_lb from {{ ref('stg_fred__coffee_prices') }}
),
wide as (
    pivot p on bean using first(price_usd_cents_lb) group by month
)
select
    month,
    round(arabica, 2)                                   as arabica_usd_cents_lb,
    round(robusta, 2)                                   as robusta_usd_cents_lb,
    round(arabica - robusta, 2)                         as arabica_premium,
    round(arabica / lag(arabica, 12) over w - 1, 4)     as arabica_yoy,
    round(robusta / lag(robusta, 12) over w - 1, 4)     as robusta_yoy
from wide
window w as (order by month)
order by month
