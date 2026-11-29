-- City purchasing-card transactions, FY2017 onward. Cardholder names are dropped.
with src as (
    select * from {{ latest_snapshot(source('denton', 'pcard')) }}
),

typed as (
    select
        {{ parse_date('"TRANSACTION DATE"') }}                                   as transacted_on,
        {{ parse_date('"POSTING DATE"') }}                                       as posted_on,
        {{ clean('"MERCHANT NAME"') }}                                           as merchant,
        {{ parse_money('"TRANSACTION AMOUNT"') }}                                as amount,
        -- "402110 - P&R-PM-ATHLETICS" / "LIBRARY"
        nullif(regexp_extract({{ clean('"BUSINESS UNIT DISCRIPTION"') }}, '^(\d+)\s*-', 1), '') as business_unit_code,
        regexp_replace({{ clean('"BUSINESS UNIT DISCRIPTION"') }}, '^\d+\s*-\s*', '')           as business_unit,
        -- "6332-SMALL TOOLS & INSTRUMENTS" / "303001.6389 RECREATION PROGRAM"
        nullif(regexp_extract({{ clean('"ACCOUNT DESCRIPTION"') }}, '(\d{4})[\s-]', 1), '')    as object_account,
        regexp_replace({{ clean('"ACCOUNT DESCRIPTION"') }}, '^[\d.]+\s*-?\s*', '')            as account,
        {{ resource_name() }}                                                    as source_file
    from src
)

select
    md5(concat_ws('|', transacted_on, posted_on, merchant, amount, business_unit, account,
        row_number() over (partition by transacted_on, posted_on, merchant, amount, business_unit,
                           account order by source_file))) as pcard_txn_id,
    * exclude (source_file)
from typed
where transacted_on is not null
