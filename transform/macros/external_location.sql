{# Write external models to $LAKE_ROOT/lake/<schema>/<model>.parquet instead of a flat folder. #}
{%- macro external_location(relation, config) -%}
  {%- set format = config.get('format', 'parquet') -%}
  {{- adapter.external_root() }}/{{ relation.schema }}/{{ relation.identifier }}.{{ format }}
{%- endmacro -%}
