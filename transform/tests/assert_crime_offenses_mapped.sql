-- Fails when a raw offense label that is not in seeds/denton_offense_map.csv shows up more than a
-- handful of times: the city has introduced a new category and the seed needs a row.
-- (One-off free-text values are tolerated; they become 'Unclassified'.)
select offense_key, count(*) as incidents
from {{ ref('stg_denton__crime_incidents') }} i
anti join {{ ref('denton_offense_map') }} m on m.raw_offense = i.offense_key
group by offense_key
having count(*) > 5
