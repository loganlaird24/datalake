{{ config(severity='warn') }}
-- Warns when the city publishes the same file under both the check register and the wire
-- payments dataset (happened for FY2025). Staging already drops the duplicate check rows;
-- this makes the source error visible so the gap in check payments is not silently missed.
with m as (
    select dataset, landed_path, sha256
    from read_parquet('{{ env_var("LAKE_ROOT") }}/_manifest/ingestions.parquet')
    where source = 'denton' and dataset in ('ap_checks', 'ap_wires')
)
select c.landed_path as check_file, w.landed_path as wire_file
from m c join m w on c.sha256 = w.sha256
where c.dataset = 'ap_checks' and w.dataset = 'ap_wires'
