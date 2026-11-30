-- One row per Denton PD incident, 2009-12 to today, with standardized offense and block location.
-- Offense labels from both eras are mapped to NIBRS names; anything unmapped is 'Unclassified'
-- (the raw label is not carried here: a few historic values are free text that names people
-- or exact addresses).
select
    i.incident_id,
    i.era,
    i.occurred_at,
    i.occurred_on,
    date_trunc('month', i.occurred_on)                 as occurred_month,
    year(i.occurred_on)                                as occurred_year,
    hour(i.occurred_at)                                as occurred_hour,
    dayname(i.occurred_at)                             as occurred_weekday,
    isodow(i.occurred_at)                              as occurred_isodow,
    -- many incidents are logged at exactly 00:00 when the time is unknown
    strftime(i.occurred_at, '%H:%M') = '00:00'         as is_midnight_timestamp,
    o.offense_id,
    o.offense,
    o.offense_group,
    o.crime_against,
    o.nibrs_group,
    o.crime_category,
    o.crime_category_order,
    o.fbi_crime_class,
    i.location_type,
    i.address_quality,
    l.location_id,
    i.block_address,
    i.street_name,
    l.latitude,
    l.longitude,
    coalesce(l.geocode_confidence, 'not_geocoded')      as geocode_confidence
from {{ ref('stg_denton__crime_incidents') }} i
left join {{ ref('denton_offense_map') }} m
    on m.raw_offense = i.offense_key
join {{ ref('dim_crime_offense') }} o
    on o.offense = coalesce(m.offense, 'Unclassified')
left join {{ ref('dim_crime_location') }} l
    on l.block_address = i.block_address
