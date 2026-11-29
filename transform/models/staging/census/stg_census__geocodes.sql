-- One trusted geocode per key, under the pinned rule version and Census benchmark.
--
-- Non-exact matches are the geocoder's best guess and can be wrong in obvious ways: probing
-- showed "1125 E UNIVERSITY DR" returned as "1125 W UNIVERSITY DR", across town. A match
-- whose street direction (N/S/E/W) differs from the input is kept for inspection but marked
-- not usable, so it never lands on a map.
with ranked as (
    select *
    from {{ source('census', 'geocodes') }}
    where rule_version = '{{ var("geocode_rule_version") }}'
      and benchmark = '{{ var("geocode_benchmark") }}'
    qualify row_number() over (partition by geocode_key order by geocoded_at desc) = 1
),

checked as (
    select
        *,
        nullif(regexp_extract(input_address,   '^[0-9]+\s+([NSEW])\s', 1), '') as input_dir,
        nullif(regexp_extract(matched_address, '^[0-9]+\s+([NSEW])\s', 1), '') as matched_dir,
        regexp_extract(matched_address, ',\s*([^,]+),\s*TX', 1)              as matched_city
    from ranked
)

select
    geocode_key,
    input_address,
    candidate_rank,
    match_status,
    match_type,
    matched_address,
    matched_city,
    longitude,
    latitude,
    tiger_line_id,
    side,
    coalesce(input_dir <> matched_dir, false)                     as is_direction_mismatch,
    match_status = 'Match' and not coalesce(input_dir <> matched_dir, false) as is_usable,
    case
        when match_status <> 'Match'                    then 'none'
        when coalesce(input_dir <> matched_dir, false)  then 'rejected'
        when match_type = 'Exact' and candidate_rank = 1 then 'high'
        else                                                 'medium'
    end                                                           as confidence,
    benchmark,
    rule_version,
    geocoded_at
from checked
