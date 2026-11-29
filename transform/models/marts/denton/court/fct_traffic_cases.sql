-- One row per municipal court traffic case, with latest status. No defendant identifiers.
-- Coverage: "filed" monthly files start 2021-02, so violations before then appear only if the
-- case closed later (is_complete_coverage = false for those years).
select
    md5(docket_no)                                      as case_id,
    violation_at,
    violation_on,
    date_trunc('month', violation_on)                   as violation_month,
    year(violation_on)                                  as violation_year,
    violation_on >= date '2021-02-01'                   as is_complete_coverage,
    offense,
    case
        when offense ilike 'SPEED%'                                     then 'Speeding'
        when offense ilike '%REGISTRATION%' or offense ilike '%INSPECTION%' then 'Registration/Inspection'
        when offense ilike '%FINANCIAL RESPONSIBILIT%' or offense ilike '%INSURANCE%' then 'No Insurance'
        when offense ilike 'DL %' or offense ilike '%LICENSE%'          then 'License'
        when offense ilike '%RED LIGHT%' or offense ilike '%STOP SIGN%'
          or offense ilike '%TRAFFIC CONTROL%' or offense ilike '%YIELD%' then 'Signals & Signs'
        when offense ilike '%SEAT BELT%' or offense ilike '%CHILD%SAFETY%' then 'Restraints'
        when offense ilike '%PARK%'                                     then 'Parking'
        else 'Other'
    end                                                 as offense_category,
    status,
    status_at,
    is_closed,
    plea,
    convicted_on,
    convicted_on is not null                            as is_convicted,
    defendant_age_band,
    defendant_residency
from {{ ref('stg_denton__traffic_cases') }}
where violation_on <= current_date
