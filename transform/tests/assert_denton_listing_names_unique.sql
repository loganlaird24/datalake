{{ config(severity='warn') }}
-- Warns when the city lists two resources with the same name in one dataset. latest_snapshot()
-- keeps both (they are different resources), so in a dataset whose staging model does not
-- dedupe on a business key their rows would be counted twice. Datasets listed below dedupe
-- (traffic: one row per docket; permits: per permit_no; payroll: per pay date) and are exempt.
-- If this fires, check whether the pair are duplicates and dedupe that staging model.
select dataset, name, count(*) as resources, list(resource_id) as resource_ids
from read_parquet('{{ env_var("LAKE_ROOT") }}/_manifest/listings.parquet')
where source = 'denton'
  and dataset not in ('traffic_violations', 'traffic_closed_cases', 'building_permits', 'payroll_costs')
group by dataset, name
having count(*) > 1
