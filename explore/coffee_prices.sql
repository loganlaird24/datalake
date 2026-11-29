-- Scratch: run with `wh` or `duckdb data/warehouse.duckdb < explore/coffee_prices.sql`

-- Yearly average and how wide the arabica premium got
select
    year(month)                         as yr,
    round(avg(arabica_usd_cents_lb), 1) as arabica,
    round(avg(robusta_usd_cents_lb), 1) as robusta,
    round(max(arabica_premium), 1)      as max_premium
from marts.fct_coffee_prices_monthly
group by 1
order by 1 desc
limit 10;

-- What has been landed, and when
select ingested_at, source, dataset, private, landed_path, bytes
from read_parquet('data/_manifest/ingestions.parquet')
order by ingested_at desc;
