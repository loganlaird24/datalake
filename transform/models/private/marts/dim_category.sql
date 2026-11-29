select distinct
    category,
    category in ('Housing', 'Groceries', 'Gas') as is_essential
from {{ ref('stg_samplebank__transactions') }}
