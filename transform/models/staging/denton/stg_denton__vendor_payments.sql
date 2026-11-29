-- Every accounts payable disbursement: check/ACH register unioned with wire payments.
-- Payments are published as negatives; amount is the positive amount paid out (a positive
-- published value, e.g. a voided check, becomes negative).
with checks as (
    select 'check_ach' as payment_method, *
    from {{ latest_snapshot(source('denton', 'ap_checks')) }}
),

wires as (
    select 'wire' as payment_method, *
    from {{ latest_snapshot(source('denton', 'ap_wires')) }}
),

typed as (
    select
        payment_method,
        {{ clean('"Invoice Number"') }}                       as invoice_number,
        {{ parse_date('"Pay Date"') }}                        as paid_on,
        -1 * {{ parse_money('"Payment Amount"') }}            as amount,
        -- strip the payment-type suffixes the ERP appends ("... - PO", "... - ACH")
        regexp_replace({{ clean('"Supplier Name"') }}, '\s*-\s*(PO|ACH|WIRE|NON PO)$', '')
                                                              as supplier,
        {{ clean('"Department"') }}                           as department,
        {{ clean('"Account Charged"') }}                      as account,
        {{ resource_name() }}                                 as source_file
    from (select * from checks union all by name select * from wires)
),

numbered as (
    select
        *,
        row_number() over (partition by payment_method, invoice_number, paid_on, amount, supplier,
                           department, account order by source_file) as occurrence
    from typed
    where paid_on is not null and amount is not null
),

-- The city has published a wire file under the check register (FY2025: byte-identical files).
-- A check row that exactly matches a wire row is that mistake, not a second payment: keep the wire.
deduped as (
    select n.* from numbered n
    where not (n.payment_method = 'check_ach' and exists (
        select 1 from numbered w
        where w.payment_method = 'wire'
          and w.invoice_number is not distinct from n.invoice_number
          and w.paid_on = n.paid_on and w.amount = n.amount
          and w.supplier is not distinct from n.supplier
          and w.occurrence = n.occurrence
    ))
)

select
    md5(concat_ws('|', payment_method, invoice_number, paid_on, amount, supplier, department,
                  account, occurrence)) as payment_id,
    * exclude (source_file, occurrence)
from deduped
