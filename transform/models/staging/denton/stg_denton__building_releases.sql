-- One row per utility release inspection (gas/electric meter, temp power, ...), 2021 onward.
-- Free-text notes are dropped (they can contain names and phone numbers).
with src as (
    select * from {{ latest_snapshot(source('denton', 'building_releases')) }}
),

typed as (
    select
        {{ clean('"PERMIT_NO"') }}               as permit_no,
        {{ parse_date('"Completed_date"') }}     as completed_on,
        {{ clean('"InspectionType"') }}          as release_type,
        {{ clean('"RESULT"') }}                  as result,
        {{ clean('"PERMITTYPE"') }}              as permit_type,
        upper({{ clean('"SITE_ADDR"') }})        as site_address,
        {{ clean('"INSPECTOR"') }}               as inspector_code
    from src
)

select
    md5(concat_ws('|', permit_no, completed_on, release_type, site_address,
        row_number() over (partition by permit_no, completed_on, release_type, site_address
                           order by result))) as release_id,
    *
from typed
where completed_on is not null
