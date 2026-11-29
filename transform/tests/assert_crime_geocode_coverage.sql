{{ config(severity='warn') }}
-- Warns when fewer than 90% of block-addressed incidents have usable coordinates: either the
-- geocoder has not run since new blocks appeared, or a rule change made things worse.
select
    count(*)                                        as block_incidents,
    count(*) filter (where latitude is not null)    as mapped,
    round(count(*) filter (where latitude is not null) / count(*), 3) as coverage
from {{ ref('fct_crime_incidents') }}
where address_quality = 'block'
having count(*) filter (where latitude is not null) / count(*) < 0.90
