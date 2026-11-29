-- Guardrail: no model in a publishable schema may expose columns that identify private people.
-- Court and permit sources carry defendant names, home addresses, ZIPs, exact ages, homeowner
-- and cardholder names; staging is responsible for dropping them.
select table_schema, table_name, column_name
from information_schema.columns
where table_schema in ('staging', 'intermediate', 'marts')
  and lower(column_name) in (
      'name', 'nam_last', 'nam_first', 'address', 'street', 'apt', 'zip', 'nam_r_zip1', 'age',
      'owner_name', 'card holder', 'cardholder', 'citation', 'cit_citation_no'
  )
  -- restaurant name/address are businesses, not people
  and not (table_name in ('stg_denton__restaurants', 'dim_restaurant', 'fct_health_inspections')
           and lower(column_name) in ('name', 'address'))
  -- skip dbt's transient build relations (<model>__dbt_tmp/_int/_backup): this test has no refs,
  -- so it can run while a model is mid-rebuild, and those copies carry the model's columns
  -- under a name the exemption above doesn't match. The finished model is still checked.
  and not regexp_matches(table_name, '__dbt_(tmp|int|backup)$')
