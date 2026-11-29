-- Standardized offense list (FBI NIBRS naming), one row per offense.
select distinct
    md5(offense)       as offense_id,
    offense,
    offense_group,
    crime_against,
    nibrs_group
from {{ ref('denton_offense_map') }}

union all

select md5('Unclassified'), 'Unclassified', 'Unclassified', 'Unknown', null
