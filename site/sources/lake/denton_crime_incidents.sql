-- Public: Denton PD incidents from the current records system (2019-11-06 onward), one row each.
-- Locations are hundred-block, mid-block (published by the city at that level). Each point is
-- nudged up to 30 m in a fixed, per-incident direction so stacked incidents on one block stay
-- visible; treat positions as approximate.
-- Sex offense and human trafficking locations are dropped: the city withholds them, and the
-- handful that slipped through stay unpublished here.
-- Not published: incident_id, raw offense labels.
with base as (
    select
        *,
        offense_group in ('Sex Offenses', 'Human Trafficking') as suppress_location,
        -- deterministic jitter: uniform over a 30 m disk
        30 * sqrt((hash(incident_id || ':r') % 100000) / 100000.0)     as jitter_m,
        2 * pi() * (hash(incident_id || ':t') % 100000) / 100000.0     as jitter_theta
    from marts.fct_crime_incidents
    where era = 'current'
)
select
    occurred_on,
    datediff('day', date '1970-01-01', occurred_on)::integer                   as day_num,
    occurred_hour,
    occurred_isodow,
    is_midnight_timestamp,
    crime_category,
    crime_category_order,
    offense,
    case when not suppress_location then block_address end                     as block_address,
    case when not suppress_location and latitude is not null
         then round(latitude + jitter_m * cos(jitter_theta) / 111320.0, 6) end as lat,
    case when not suppress_location and latitude is not null
         then round(longitude + jitter_m * sin(jitter_theta)
                    / (111320.0 * cos(radians(latitude))), 6) end              as lon
from base
