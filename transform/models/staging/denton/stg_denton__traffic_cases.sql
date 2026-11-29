-- One row per municipal court traffic violation (docket), with its latest known status.
-- Sources: monthly "violations filed" and "cases closed" files; a docket can appear in several
-- months as its status changes, so we keep the most recent status. Older monthly files use
-- ISO timestamps, newer ones '10/06/2026 11:21AM'.
--
-- PRIVACY: the raw files carry defendant name, street address, ZIP and exact age. None of
-- those leave this model; only an age band and a coarse residency bucket are kept, and the
-- citation number (which links to the named DSC list) is dropped.
with src as (
    select 'filed' as listing, * from {{ latest_snapshot(source('denton_private', 'traffic_violations')) }}
    union all by name
    select 'closed' as listing, * from {{ latest_snapshot(source('denton_private', 'traffic_closed_cases')) }}
),

typed as (
    select
        {{ clean('viol_docket_no') }}                                                as docket_no,
        coalesce(try_strptime(trim(ct_viol_date), '%m/%d/%Y %I:%M%p'), try_cast(trim(ct_viol_date) as timestamp))                        as violation_at,
        {{ clean('cod_desc1') }}                                                     as offense,
        {{ clean('viol_status') }}                                                   as status_code,
        {{ clean('stc_desc') }}                                                      as status,
        coalesce(try_strptime(trim(ct_viol_status_date), '%m/%d/%Y %I:%M%p'), try_cast(trim(ct_viol_status_date) as timestamp))                 as status_at,
        {{ clean('plea') }}                                                          as plea_code,
        {{ parse_date('conviction_date') }}                                          as convicted_on,
        try_cast(trim(age) as integer)                                               as age,
        upper({{ clean('nam_r_city') }})                                             as res_city,
        upper({{ clean('nam_r_state') }})                                            as res_state,
        listing
    from src
)

select
    docket_no,
    violation_at,
    cast(violation_at as date)                                    as violation_on,
    offense,
    status_code,
    status,
    status_at,
    case plea_code when 'NC' then 'No Contest' when 'GL' then 'Guilty'
                   when 'NG' then 'Not Guilty' else plea_code end as plea,
    convicted_on,
    case
        when age is null or age < 14 or age > 100 then 'Unknown'
        when age < 21 then 'Under 21'
        when age < 25 then '21-24'
        when age < 35 then '25-34'
        when age < 45 then '35-44'
        when age < 55 then '45-54'
        when age < 65 then '55-64'
        else '65+'
    end                                                           as defendant_age_band,
    case
        when res_city = 'DENTON' and res_state = 'TX' then 'Denton resident'
        when res_state = 'TX'                         then 'Other Texas'
        when res_state is not null                    then 'Out of state'
        else 'Unknown'
    end                                                           as defendant_residency,
    listing = 'closed' or status_code = 'CL'                      as is_closed
from typed
where docket_no is not null
qualify row_number() over (
    partition by docket_no order by status_at desc nulls last, (listing = 'closed') desc
) = 1
