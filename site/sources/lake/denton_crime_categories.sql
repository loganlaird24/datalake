-- Public: which NIBRS offenses make up each crime category, with incident counts (all years).
select
    o.crime_category,
    o.crime_category_order,
    o.fbi_crime_class,
    o.offense_group,
    o.offense,
    count(i.offense_id)::integer      as incidents
from marts.dim_crime_offense o
left join marts.fct_crime_incidents i using (offense_id)
group by all
