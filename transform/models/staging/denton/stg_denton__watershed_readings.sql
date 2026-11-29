-- 15-minute water quality readings from six creek/lake sondes, 2014-2018 (one file per site).
-- Rows where the sonde recorded nothing are dropped.
with src as (
    select *, {{ resource_name() }} as site_key
    from {{ latest_snapshot(source('denton', 'watershed_sensors')) }}
),

typed as (
    select
        site_key,
        list_aggregate(list_transform(string_split(site_key, '_'),
            w -> upper(w[1]) || w[2:]), 'string_agg', ' ')                    as site,
        cast({{ parse_date('"Date (MM/DD/YYYY)"') }} as timestamp)
            + try_cast("Time (hh:mm:ss)" as interval)                         as read_at,
        try_cast("Temp (degC)" as double)          as water_temp_c,
        try_cast("SpCond (uS/cm)" as double)       as specific_conductance_us_cm,
        try_cast("TDS (mg/L)" as double)           as total_dissolved_solids_mg_l,
        try_cast("Salinity (ppt)" as double)       as salinity_ppt,
        try_cast("DO (% Saturation)" as double)    as dissolved_oxygen_pct,
        try_cast("DO Conc (mg/L)" as double)       as dissolved_oxygen_mg_l,
        try_cast("Depth (m)" as double)            as depth_m,
        try_cast("pH (stu)" as double)             as ph,
        try_cast("Turbidity (NTU)" as double)      as turbidity_ntu,
        try_cast("CHl" as double)                  as chlorophyll
    from src
)

select md5(site_key || '|' || read_at) as reading_id, *
from typed
where read_at is not null
  and coalesce(water_temp_c, specific_conductance_us_cm, dissolved_oxygen_mg_l, ph,
               turbidity_ntu, depth_m) is not null
qualify row_number() over (partition by site_key, read_at order by water_temp_c nulls last) = 1
