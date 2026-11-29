{#
  Rows from the most recent landed copy of each file in a snapshot-style source.

  Denton republishes whole files (one per year/month/dataset). Every changed copy lands in a new
  ingested=YYYY-MM-DD partition, so raw holds the full history of versions. Staging should only
  see the newest copy of each logical file. Ordering comes from the manifest's ingested_at, not
  file names, so two copies landed on the same day still resolve correctly.

  What counts as "one logical file":
    * Datasets with a listing in _manifest/listings.parquet (written by the ingest script from
      the portal's current resource list): one file per listed resource, keyed by its origin URL
      (which carries the CKAN resource id). Two resources that share a name are both kept, and
      copies of resources the portal no longer lists (deleted, or re-created under a new id)
      are dropped rather than double-counted.
    * Datasets without a listing: keyed by file name (basename minus land's same-day
      __<hash8> suffix and extension).

  Requires the source's reader to expose the file path as _src_file, and
  _manifest/listings.parquet to exist (the Denton ingest writes it on every run).
#}
{% macro latest_snapshot(source_relation) -%}
(
    with src as (select * from {{ source_relation }}),
    manifest as (
        select
            '{{ env_var("LAKE_ROOT") }}/' || landed_path                                as path,
            source,
            dataset,
            origin,
            ingested_at,
            regexp_replace(landed_path, '^(.*)/ingested=[^/]+/([^.]+?)(__[0-9a-f]{8})?\..*$',
                           '\1/\2')                                                     as file_name_key
        from read_parquet('{{ env_var("LAKE_ROOT") }}/_manifest/ingestions.parquet')
    ),
    listings as (
        select distinct source, dataset, origin
        from read_parquet('{{ env_var("LAKE_ROOT") }}/_manifest/listings.parquet')
    ),
    keyed as (
        select
            m.path,
            m.ingested_at,
            case when l.origin is not null then 'resource:' || m.origin
                 else 'file:' || m.file_name_key end                                    as resource_key
        from manifest m
        left join listings l on l.source = m.source and l.dataset = m.dataset and l.origin = m.origin
        where l.origin is not null
           or not exists (select 1 from listings x where x.source = m.source and x.dataset = m.dataset)
    ),
    latest as (
        select path from keyed
        qualify row_number() over (partition by resource_key order by ingested_at desc) = 1
    )
    select src.* from src semi join latest on src._src_file = latest.path
)
{%- endmacro %}

{# The logical file a row came from, e.g. 2024_all_permits_issued (stable across re-landings). #}
{% macro resource_name(col='_src_file') -%}
regexp_extract({{ col }}, '/([^/.]+?)(__[0-9a-f]{8})?\.[^/]*$', 1)
{%- endmacro %}
