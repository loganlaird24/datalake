-- Standardized offense list (FBI NIBRS naming), one row per offense.
-- crime_category: 8 map/dashboard groups built on FBI definitions (seeds/nibrs_crime_categories.csv):
-- FBI violent crime, the three big FBI property crimes, then NIBRS crimes against
-- persons / property / society for the rest (society split into drugs & alcohol vs other).
with offenses as (
    select distinct offense, offense_group, crime_against, nibrs_group
    from {{ ref('denton_offense_map') }}

    union all

    select 'Unclassified', 'Unclassified', 'Unknown', null
)

select
    md5(o.offense)                                      as offense_id,
    o.offense,
    o.offense_group,
    o.crime_against,
    o.nibrs_group,
    c.crime_category,
    list_position(
        ['Violent crime', 'Burglary', 'Larceny-theft', 'Motor vehicle theft',
         'Other crimes against persons', 'Other property crime',
         'Drugs & alcohol', 'Other / public order'],
        c.crime_category)                               as crime_category_order,
    c.fbi_crime_class
from offenses o
left join {{ ref('nibrs_crime_categories') }} c
    on c.offense = o.offense
