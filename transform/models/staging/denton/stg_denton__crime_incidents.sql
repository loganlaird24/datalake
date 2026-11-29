-- One row per Denton PD incident, 2009 to today: the frozen historic file (2008-12 .. 2019-11-05)
-- unioned with the live file (2019-11-06 ..). The two eras have different schemas and labels.
--
-- Addresses are published at hundred-block precision ("27XX W UNIVERSITY DR"). block_address is
-- the normalized street string used as the geocoding key (see ingest/sources/census_geocode.py);
-- address_quality says why a row has no key.
with historic as (
    select
        'historic'                      as era,
        crime                           as offense_raw,
        try_cast(incidentdatetime as timestamp) as occurred_at,
        trim(publicadress)              as address_raw,
        nullif(trim(locname), '')       as location_type,
        null::varchar                   as city_raw
    from {{ latest_snapshot(source('denton', 'crime_historic')) }}
),

current_ as (
    select
        'current'                       as era,
        "Crime"                         as offense_raw,
        try_strptime("Date/Time", '%Y-%m-%d %H:%M') as occurred_at,
        -- current addresses carry " <CITY> TX" at the end; split it off
        regexp_replace(trim("Public_Address"), '\s+(DENTON\s+)?TX$', '')   as address_raw,
        null::varchar                   as location_type,
        case
            when regexp_matches(trim("Public_Address"), '(^|\s)DENTON\s+TX$')
                 and not regexp_matches(trim("Public_Address"), 'COUNTY\s+DENTON\s+TX$') then 'DENTON'
            when regexp_matches(trim("Public_Address"), '\sTX$') then 'OTHER'
        end                             as city_raw
    from {{ latest_snapshot(source('denton', 'crime_current')) }}
),

unioned as (
    select * from historic
    union all by name
    select * from current_
),

normalized as (
    select
        *,
        upper(trim(regexp_replace(offense_raw, '\s+', ' ', 'g')))           as offense_key,
        upper(trim(regexp_replace(address_raw, '\s+', ' ', 'g')))           as addr
    from unioned
),

classified as (
    select
        *,
        case
            when addr is null or addr = ''                         then 'missing'
            when addr = 'DATA SUPPRESSED'                          then 'suppressed'
            when city_raw = 'OTHER'                                then 'out_of_city'
            when addr like '%//%' or addr like '% / %'             then 'intersection'
            when regexp_matches(addr, '^[0-9]*XX\s')               then 'block'
            else                                                        'street_only'
        end as address_quality
    from normalized
),

numbered as (
    select
        *,
        -- identical rows are possible (two offenses, same place and minute); number them so the
        -- content-based id stays unique and stable across refreshes
        row_number() over (
            partition by era, occurred_at, offense_key, addr order by offense_key
        ) as occurrence
    from classified
)

select
    md5(concat_ws('|', era, occurred_at, offense_key, addr, occurrence)) as incident_id,
    era,
    occurred_at,
    cast(occurred_at as date)                                            as occurred_on,
    offense_key,
    location_type,
    address_quality,
    case when address_quality = 'block' then addr end                    as block_address,
    case when address_quality in ('street_only', 'block')
         then regexp_replace(addr, '^[0-9]*XX\s+', '') end               as street_name,
    case when address_quality = 'intersection' then addr end             as intersection
from numbered
where occurred_at is not null
