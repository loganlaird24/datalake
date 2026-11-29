-- Budget vs actual by fiscal year, fund, business unit and account group. Amounts are positive
-- for both revenue and expense. The current fiscal year's actuals are year-to-date.
select
    fiscal_year,
    fiscal_year_label,
    fund_code,
    fund,
    business_unit_code,
    business_unit,
    account_group,
    account_type,
    sum(approved_budget)                                         as approved_budget,
    sum(modified_budget)                                         as modified_budget,
    sum(actual)                                                  as actual,
    sum(actual) - sum(modified_budget)                           as variance_vs_modified,
    round(sum(actual) / nullif(sum(modified_budget), 0), 4)      as pct_of_modified,
    fiscal_year >= {{ fiscal_year('current_date') }}             as is_year_to_date
from {{ ref('stg_denton__budget_actuals') }}
group by all
