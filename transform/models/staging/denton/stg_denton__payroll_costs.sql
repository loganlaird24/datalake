-- City payroll totals per pay period, FY2012 onward. Column names drift by year
-- ("Salaries" vs "Gross Salaries", "Retirement" vs "Total Retirement"); coalesce them.
with src as (
    select * from {{ latest_snapshot(source('denton', 'payroll_costs')) }}
)

select
    {{ parse_date('"Pay Date"') }}                                   as paid_on,
    {{ parse_date('"Payroll Period End Date"') }}                    as period_end_on,
    try_cast(regexp_replace("Total Employees", '[^0-9]', '', 'g') as integer) as employees,
    {{ parse_money('coalesce("Gross Salaries", "Salaries")') }}     as gross_salaries,
    {{ parse_money('"FICA Medicare"') }}                             as fica_medicare,
    {{ parse_money('"Insurance"') }}                                 as insurance,
    {{ parse_money('coalesce("Total Retirement", "Retirement")') }} as retirement,
    {{ parse_money('"Total Disbursed"') }}                           as total_disbursed
from src
where {{ parse_date('"Pay Date"') }} is not null
qualify row_number() over (partition by paid_on order by total_disbursed desc nulls last) = 1
