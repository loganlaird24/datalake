-- Public: Denton PD incidents per month x crime category, full history (2009-12 onward).
-- era marks the records-system change on 2019-11-06; category mix shifts there are recording
-- changes, not crime changes.
select
    occurred_month                    as month,
    crime_category,
    crime_category_order,
    era,
    -- for per-day rates (short months like February would otherwise look quiet)
    day(last_day(occurred_month))::integer as days_in_month,
    sum(incidents)::integer           as incidents,
    bool_or(is_partial_month)         as is_partial_month
from marts.agg_crime_monthly
group by all
