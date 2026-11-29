-- One row per published hundred-block, with Census coordinates where the geocode is usable.
-- Coordinates are interpolated along the street segment at mid-block: treat them as
-- block-level, not the incident's actual location.
with blocks as (
    select
        block_address,
        any_value(street_name)       as street_name,
        count(*)                     as incident_count,
        min(occurred_on)             as first_incident_on,
        max(occurred_on)             as last_incident_on
    from {{ ref('stg_denton__crime_incidents') }}
    where block_address is not null
    group by block_address
)

select
    md5(b.block_address)                                     as location_id,
    b.block_address,
    b.street_name,
    try_cast(regexp_extract(b.block_address, '^([0-9]*)XX', 1) || '00' as integer) as block_start,
    case when g.is_usable then g.latitude end                as latitude,
    case when g.is_usable then g.longitude end               as longitude,
    coalesce(g.confidence, 'not_geocoded')                   as geocode_confidence,
    g.matched_address,
    g.tiger_line_id,
    b.incident_count,
    b.first_incident_on,
    b.last_incident_on
from blocks b
left join {{ ref('stg_census__geocodes') }} g
    on g.geocode_key = 'block:' || b.block_address
