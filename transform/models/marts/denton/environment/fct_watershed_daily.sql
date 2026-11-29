-- Daily water quality per monitoring site (2014-2017), averaged from 15-minute sonde readings.
-- Dissolved oxygen below ~5 mg/L stresses fish; the min is kept to catch overnight sags.
select
    site,
    cast(read_at as date)                          as read_on,
    count(*)                                       as readings,
    round(avg(water_temp_c), 2)                    as avg_water_temp_c,
    round(avg(dissolved_oxygen_mg_l), 2)           as avg_dissolved_oxygen_mg_l,
    round(min(dissolved_oxygen_mg_l), 2)           as min_dissolved_oxygen_mg_l,
    round(avg(ph), 2)                              as avg_ph,
    round(avg(specific_conductance_us_cm), 1)      as avg_specific_conductance_us_cm,
    round(avg(turbidity_ntu), 1)                   as avg_turbidity_ntu,
    round(max(turbidity_ntu), 1)                   as max_turbidity_ntu,
    round(avg(depth_m), 3)                         as avg_depth_m
from {{ ref('stg_denton__watershed_readings') }}
group by all
