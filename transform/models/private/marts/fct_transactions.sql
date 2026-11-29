select
    transaction_id,
    posted_on,
    date_trunc('month', posted_on)::date as month,
    description                          as merchant,
    category,
    amount,
    amount < 0                           as is_spend
from {{ ref('stg_samplebank__transactions') }}
