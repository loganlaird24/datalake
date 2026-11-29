-- One row per restaurant inspection, with the change since that restaurant's previous one.
select
    i.inspection_id,
    i.permit_no,
    i.inspected_on,
    date_trunc('month', i.inspected_on)                                    as inspected_month,
    year(i.inspected_on)                                                   as inspected_year,
    i.score,
    i.grade,
    i.result,
    i.has_conflicting_scores,
    row_number() over w                                                    as inspection_seq,
    lag(i.score) over w                                                    as previous_score,
    i.score - lag(i.score) over w                                          as score_change,
    i.inspected_on - lag(i.inspected_on) over w                            as days_since_previous,
    row_number() over (partition by i.permit_no order by i.inspected_on desc) = 1 as is_latest,
    r.name,
    r.establishment_type,
    r.cuisine
from {{ ref('stg_denton__health_inspections') }} i
left join {{ ref('stg_denton__restaurants') }} r using (permit_no)
window w as (partition by i.permit_no order by i.inspected_on)
