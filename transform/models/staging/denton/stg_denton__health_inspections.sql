-- One row per restaurant inspection (permit x date).
--
-- The published file repeats every inspection hundreds of times (391k rows -> ~3.2k inspections):
-- each inspection is cross-joined with every historical variant of the restaurant's attributes.
-- Dates arrive in two formats (20240521 and 20240521000000). A handful of (permit, date) pairs
-- carry two different scores; we keep the lower one and flag it.
with src as (
    select distinct
        trim("PERMIT_NO")                                                   as permit_no,
        try_strptime(left(trim("HealthScoreDate"), 8), '%Y%m%d')::date      as inspected_on,
        try_cast("HealthScoreInt" as integer)                               as score,
        nullif(trim("RESULT"), '')                                          as result
    from {{ latest_snapshot(source('denton', 'health_scores')) }}
    where nullif(trim("PERMIT_NO"), '') is not null
)

select
    md5(permit_no || '|' || inspected_on)                as inspection_id,
    permit_no,
    inspected_on,
    min(score)                                           as score,
    case
        when min(score) >= 94 then 'A'
        when min(score) >= 87 then 'B'
        when min(score) >= 80 then 'C'
        when min(score) is not null then 'F'
    end                                                  as grade,
    -- if several results were recorded, keep the least favorable
    arg_min(result, case result
        when 'FAILED' then 1 when 'FAILED W/FEE' then 2 when 'CHECK NOTES' then 3
        when 'APP W/COND' then 4 when 'PASSED' then 5 when 'APPROVED' then 6 else 7 end) as result,
    count(distinct score) > 1                            as has_conflicting_scores
from src
where inspected_on is not null
group by permit_no, inspected_on
