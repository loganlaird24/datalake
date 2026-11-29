-- Operating budget vs actuals, one row per (fiscal year, fund, business unit, object, subsidiary).
-- Source is a JD Edwards extract: revenues are stored as credits (negative). We keep the raw
-- sign in *_raw and expose amounts as positive for both revenue and expense.
with src as (
    select * from {{ latest_snapshot(source('denton', 'budget_actuals')) }}
),

typed as (
    select
        {{ clean('"FISCAL_YEAR"') }}                                   as fiscal_year_label,
        try_cast(right({{ clean('"FISCAL_YEAR"') }}, 4) as integer)    as fiscal_year,
        {{ clean('"FUND"') }}                                          as fund_code,
        {{ clean('"FUND_DESC"') }}                                     as fund,
        {{ clean('"GBMCU"') }}                                         as business_unit_code,
        {{ clean('"GMDL01"') }}                                        as business_unit,
        {{ clean('"ACCOUNT_DESCRIPTION"') }}                           as account_group,
        {{ clean('"GBOBJ"') }}                                         as object_account,
        {{ clean('"GBSUB"') }}                                         as subsidiary,
        {{ clean('"COSTTYPE_DESC"') }}                                 as cost_type,
        {{ parse_money('"APPROVED"') }}                                as approved_raw,
        {{ parse_money('"MODIFIED"') }}                                as modified_raw,
        {{ parse_money('"ACTUAL"') }}                                  as actual_raw
    from src
),

classified as (
    select
        *,
        case
            when cost_type ilike '%revenue%' then 'Revenue'
            when cost_type ilike '%expense%' or cost_type ilike '%job cost%' then 'Expense'
            -- older years leave cost type blank; JDE object accounts 4xxx are revenue
            when object_account like '4%' then 'Revenue'
            else 'Expense'
        end as account_type
    from typed
)

select
    md5(concat_ws('|', fiscal_year, fund_code, business_unit_code, object_account, subsidiary,
        row_number() over (partition by fiscal_year, fund_code, business_unit_code,
                           object_account, subsidiary order by actual_raw))) as budget_line_id,
    * exclude (approved_raw, modified_raw, actual_raw),
    case when account_type = 'Revenue' then -1 else 1 end * approved_raw  as approved_budget,
    case when account_type = 'Revenue' then -1 else 1 end * modified_raw  as modified_budget,
    case when account_type = 'Revenue' then -1 else 1 end * actual_raw    as actual,
    approved_raw, modified_raw, actual_raw
from classified
where fiscal_year is not null
