{# City of Denton fiscal year runs Oct 1 - Sep 30 and is named for the year it ends (FY2026 = Oct 2025 - Sep 2026). #}
{% macro fiscal_year(date_expr) -%}
(year({{ date_expr }}) + case when month({{ date_expr }}) >= 10 then 1 else 0 end)
{%- endmacro %}
