-- One row per building permit issued (2020 onward; one source file per calendar year).
-- OWNER_NAME is dropped: for residential permits it is a private homeowner's name.
with src as (
    select * from {{ latest_snapshot(source('denton', 'building_permits')) }}
)

select
    {{ clean('"PERMIT_NO"') }}                              as permit_no,
    {{ parse_date('"ISSUED_DATE"') }}                       as issued_on,
    {{ clean('"PERMIT_CATEGORY"') }}                        as permit_category,
    {{ clean('"PERMIT_SUBTYPE"') }}                         as permit_subtype,
    {{ clean('"STATUS"') }}                                 as status,
    {{ clean('"PERMIT_NAME"') }}                            as description,
    upper({{ clean('"SITE_ADDR"') }})                       as site_address,
    {{ clean('"SITE_APN"') }}                               as parcel_id,
    {{ clean('"CONTRACTOR_NAME"') }}                        as contractor,
    {{ parse_money('"JOB_VALUE"') }}                        as job_value,
    {{ parse_money('"FEES_CHARGED"') }}                     as fees_charged,
    {{ parse_money('"FEES_PAID"') }}                        as fees_paid
from src
where {{ clean('"PERMIT_NO"') }} is not null
-- a permit can appear in two yearly files if re-issued; keep the latest issue
qualify row_number() over (partition by permit_no order by issued_on desc nulls last) = 1
