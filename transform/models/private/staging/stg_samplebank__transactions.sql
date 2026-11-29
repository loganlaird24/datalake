-- Typed, renamed, deduped bank transactions.
-- Identical rows within one export are real (two coffees, same day, same price), so each gets an
-- occurrence number; re-landing an overlapping export then dedupes on (natural key, occurrence).
with src as (
    select * from {{ source('samplebank', 'transactions') }}
),
typed as (
    select
        strptime("Posting Date", '%m/%d/%Y')::date   as posted_on,
        trim("Description")                          as description,
        "Category"                                   as category,
        cast("Amount" as decimal(12, 2))             as amount,
        lower(trim("Type"))                          as txn_type,
        filename
    from src
),
numbered as (
    select *, row_number() over (
        partition by filename, posted_on, description, amount order by description
    ) as occurrence
    from typed
)
select
    md5(concat_ws('|', posted_on, description, amount, occurrence)) as transaction_id,
    * exclude (filename, occurrence)
from numbered
qualify row_number() over (partition by transaction_id order by filename desc) = 1
