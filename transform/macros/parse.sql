{# Money as published by Denton: "-8,344.20", " $(180.00)", " (500.00)", " 5,474,107.61 ". #}
{% macro parse_money(expr) -%}
(case when regexp_matches({{ expr }}, '[(-]') then -1 else 1 end
 * try_cast(nullif(regexp_replace({{ expr }}, '[^0-9.]', '', 'g'), '') as decimal(18, 2)))
{%- endmacro %}

{# Dates in any of: 2026-01-02, 2026-01-02T00:00:00, 10/2/2025, 11/04/11, 10/06/2026 11:21AM. #}
{% macro parse_date(expr) -%}
(case
    when regexp_matches(trim({{ expr }}), '^\d{4}-\d{2}-\d{2}')
        then try_cast(left(trim({{ expr }}), 10) as date)
    when regexp_matches(trim({{ expr }}), '^\d{1,2}/\d{1,2}/\d{4}')
        then try_strptime(regexp_extract(trim({{ expr }}), '^\d{1,2}/\d{1,2}/\d{4}'), '%m/%d/%Y')::date
    when regexp_matches(trim({{ expr }}), '^\d{1,2}/\d{1,2}/\d{2}\b')
        then try_strptime(regexp_extract(trim({{ expr }}), '^\d{1,2}/\d{1,2}/\d{2}'), '%m/%d/%y')::date
end)
{%- endmacro %}

{# Trimmed, empty-as-null text. #}
{% macro clean(expr) -%}
nullif(trim(regexp_replace({{ expr }}, '\s+', ' ', 'g')), '')
{%- endmacro %}
