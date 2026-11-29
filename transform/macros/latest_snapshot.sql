{#
  Rows from the most recent landed copy of each file in a snapshot-style source.

  Denton republishes whole files (one per year/month/dataset). Every changed copy lands in a new
  ingested=YYYY-MM-DD partition, so raw holds the full history of versions. Staging should only
  see the newest copy of each logical file ("resource key" = basename minus land's same-day
  __<hash8> suffix and extension). Ordering comes from the manifest's ingested_at, not file
  names, so two copies landed on the same day still resolve correctly.

  Requires the source's reader to expose the file path as _src_file.
#}
{% macro latest_snapshot(source_relation) -%}
(
    with src as (select * from {{ source_relation }}),
    manifest as (
        select
            '{{ env_var("LAKE_ROOT") }}/' || landed_path                                as path,
            ingested_at,
            regexp_replace(landed_path, '^(.*)/ingested=[^/]+/([^.]+?)(__[0-9a-f]{8})?\..*$',
                           '\1/\2')                                                     as resource_key
        from read_parquet('{{ env_var("LAKE_ROOT") }}/_manifest/ingestions.parquet')
    ),
    latest as (
        select path from manifest
        qualify row_number() over (partition by resource_key order by ingested_at desc) = 1
    )
    select src.* from src semi join latest on src._src_file = latest.path
)
{%- endmacro %}

{# The logical file a row came from, e.g. 2024_all_permits_issued (stable across re-landings). #}
{% macro resource_name(col='_src_file') -%}
regexp_extract({{ col }}, '/([^/.]+?)(__[0-9a-f]{8})?\.[^/]*$', 1)
{%- endmacro %}
