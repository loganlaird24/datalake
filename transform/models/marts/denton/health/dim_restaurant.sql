-- One row per food establishment (health permit). Coordinates come from the city's file when
-- present, otherwise from the Census geocoder (exact street address).
with latest as (
    select
        permit_no,
        count(*)                                           as inspection_count,
        min(inspected_on)                                  as first_inspected_on,
        max(inspected_on)                                  as last_inspected_on,
        arg_max(score, inspected_on)                       as latest_score,
        arg_max(grade, inspected_on)                       as latest_grade,
        round(avg(score), 1)                               as avg_score
    from {{ ref('stg_denton__health_inspections') }}
    group by permit_no
)

select
    r.permit_no,
    r.name,
    r.address,
    r.establishment_type,
    r.cuisine,
    r.sub_cuisine,
    r.website,
    r.has_drive_thru,
    coalesce(r.latitude,  case when g.is_usable then g.latitude end)   as latitude,
    coalesce(r.longitude, case when g.is_usable then g.longitude end)  as longitude,
    case
        when r.latitude is not null then 'city'
        when g.is_usable            then 'census_geocoder'
    end                                                                 as coordinate_source,
    l.inspection_count,
    l.first_inspected_on,
    l.last_inspected_on,
    l.latest_score,
    l.latest_grade,
    l.avg_score,
    -- no inspection in ~2 years usually means closed or re-permitted
    l.last_inspected_on >= current_date - interval 2 year               as is_recently_inspected
from {{ ref('stg_denton__restaurants') }} r
left join latest l using (permit_no)
left join {{ ref('stg_census__geocodes') }} g
    on g.geocode_key = 'address:' || upper(r.address)
