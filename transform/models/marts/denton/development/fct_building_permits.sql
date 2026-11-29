-- One row per building permit issued (2020 onward), with its utility-release activity.
with releases as (
    select
        permit_no,
        count(*)                                        as release_count,
        min(completed_on)                               as first_release_on,
        max(completed_on)                               as last_release_on
    from {{ ref('stg_denton__building_releases') }}
    group by permit_no
)

select
    p.permit_no,
    p.issued_on,
    date_trunc('month', p.issued_on)                    as issued_month,
    year(p.issued_on)                                   as issued_year,
    {{ fiscal_year('p.issued_on') }}                    as fiscal_year,
    p.permit_category,
    p.permit_subtype,
    -- coarse bucket for charts
    case
        when p.permit_category ilike 'RESIDENTIAL%' or p.permit_subtype ilike 'RESIDENTIAL%' then 'Residential'
        when p.permit_category ilike 'COMMERCIAL%'  or p.permit_subtype ilike 'COMMERCIAL%'  then 'Commercial'
        else 'Other'
    end                                                 as sector,
    p.permit_category ilike '%NEW%'                     as is_new_construction,
    p.status,
    p.description,
    p.site_address,
    p.parcel_id,
    p.contractor,
    p.job_value,
    -- Ancillary permits (meters, construction trailers, grading, temp CO) often repeat the
    -- whole project's value: one $600M TxDOT job appears on three of them. Only building
    -- permits count toward construction value; sum construction_value, not job_value.
    p.permit_category in ('COMMERCIAL', 'RESIDENTIAL', 'BUILDING',
                          'COMMERCIALALTERATION', 'RESIDENTIALALTERATIO')   as is_building_permit,
    case when p.permit_category in ('COMMERCIAL', 'RESIDENTIAL', 'BUILDING',
                                    'COMMERCIALALTERATION', 'RESIDENTIALALTERATIO')
         then p.job_value end                                               as construction_value,
    p.fees_charged,
    p.fees_paid,
    coalesce(r.release_count, 0)                        as release_count,
    r.first_release_on,
    r.last_release_on
from {{ ref('stg_denton__building_permits') }} p
left join releases r using (permit_no)
