-- Every address we want coordinates for, keyed by geocode_key. The geocoder
-- (ingest/sources/census_geocode.py) reads this file and only sends keys it has never cached
-- under the current rule version.
--
-- candidates: street strings to try in order, normalized by geo_street() (rule v3):
--   * hundred-blocks try mid-block first (27XX -> 2750, 2751), then the block start
--     (2700, 2701), since short blocks may not reach 50. Both parities: TIGER ranges are per
--     side of the street and many segments only carry the odd side.
--   * restaurant addresses try as published, then without a trailing suite/unit
with crime_blocks as (
    select distinct
        'block:' || block_address                                     as geocode_key,
        'crime_block'                                                 as kind,
        {{ geo_street('block_address') }}                             as street
    from {{ ref('stg_denton__crime_incidents') }}
    where block_address is not null
),

restaurants as (
    select distinct
        'address:' || upper(address)                                  as geocode_key,
        'restaurant'                                                  as kind,
        {{ geo_street('address') }}                                   as street
    from {{ ref('stg_denton__restaurants') }}
    where address is not null and (latitude is null or longitude is null)
),

candidates as (
    select geocode_key, kind,
        [regexp_replace(street, '^([0-9]*)XX\s', '\150 '),
         regexp_replace(street, '^([0-9]*)XX\s', '\151 '),
         regexp_replace(street, '^([0-9]*)XX\s', '\100 '),
         regexp_replace(street, '^([0-9]*)XX\s', '\101 ')]           as candidates
    from crime_blocks
    union all
    select geocode_key, kind, [street, {{ strip_unit('street') }}]
    from restaurants
)

select
    geocode_key,
    kind,
    -- '050 MAIN ST' -> '50 MAIN ST' for blocks under 100; keep order, drop duplicates
    list_filter(cleaned, (c, i) -> list_position(cleaned, c) = i)      as candidates,
    'DENTON'  as city,
    'TX'      as state
from (
    select *, list_transform(candidates, c -> regexp_replace(c, '^0+([0-9])', '\1')) as cleaned
    from candidates
)
