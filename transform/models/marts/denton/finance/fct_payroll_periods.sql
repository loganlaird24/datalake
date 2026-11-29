-- City payroll per pay period (biweekly). Note: the city's FY2025 file is published empty, so
-- the series currently stops at FY2024.
select
    paid_on,
    period_end_on,
    {{ fiscal_year('paid_on') }}                                   as fiscal_year,
    employees,
    gross_salaries,
    fica_medicare,
    insurance,
    retirement,
    total_disbursed,
    round(gross_salaries / nullif(employees, 0), 2)                as gross_salary_per_employee,
    round(total_disbursed / nullif(employees, 0), 2)               as total_cost_per_employee
from {{ ref('stg_denton__payroll_costs') }}
