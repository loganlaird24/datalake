-- Monthly incident counts by offense group: the backbone for trend charts.
-- The current month is partial; is_partial_month flags it.
select
    occurred_month,
    offense_group,
    crime_against,
    count(*)                                                  as incidents,
    count(*) filter (where latitude is not null)              as incidents_mapped,
    occurred_month = date_trunc('month', current_date)        as is_partial_month
from {{ ref('fct_crime_incidents') }}
group by all
