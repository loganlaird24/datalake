-- Every dollar the city paid out to a vendor, by any channel: AP checks/ACH, wires, and
-- purchasing cards. One row per payment or card transaction.
--
-- Caveat: card statements are themselves paid by wire (supplier JP MORGAN CHASE, account
-- P-CARD CLEARING ACCOUNT). Those wires are excluded here so card spend is not double counted.
select
    payment_id                                  as spend_id,
    payment_method                              as channel,
    paid_on                                     as spent_on,
    date_trunc('month', paid_on)                as spent_month,
    {{ fiscal_year('paid_on') }}                as fiscal_year,
    supplier                                    as payee,
    department,
    account,
    amount,
    invoice_number
from {{ ref('stg_denton__vendor_payments') }}
where not (account ilike '%P-CARD CLEARING%')

union all

select
    pcard_txn_id,
    'pcard',
    transacted_on,
    date_trunc('month', transacted_on),
    {{ fiscal_year('transacted_on') }},
    merchant,
    business_unit,
    account,
    amount,
    null
from {{ ref('stg_denton__pcard_transactions') }}
