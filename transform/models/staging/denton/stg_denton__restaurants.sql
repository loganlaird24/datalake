-- One row per food establishment permit, with its most commonly published attributes.
-- The source repeats each permit with every historical variant of name/cuisine/coordinates
-- (666 permits, ~890 attribute combinations). Without a validity date per variant, the mode is
-- the most defensible single value; n_name_variants shows where that is a simplification.
with src as (
    select
        trim("PERMIT_NO")                    as permit_no,
        nullif(trim("Name"), '')             as name,
        nullif(trim("Address"), '')          as address,
        nullif(trim("Type"), '')             as establishment_type,
        nullif(trim("Cuisine"), '')          as cuisine,
        nullif(trim("SubCuisine"), '')       as sub_cuisine,
        nullif(trim("Website"), '')          as website,
        nullif(trim("DriveThru"), '')        as drive_thru,
        try_cast("Lat" as double)            as latitude,
        try_cast("Long" as double)           as longitude
    from {{ latest_snapshot(source('denton', 'health_scores')) }}
    where nullif(trim("PERMIT_NO"), '') is not null
)

select
    permit_no,
    mode(name)                                   as name,
    mode(address)                                as address,
    -- the source uses both 'Casual' and 'Casual Dining'
    case mode(establishment_type) when 'Casual' then 'Casual Dining'
         else mode(establishment_type) end       as establishment_type,
    mode(cuisine)                                as cuisine,
    mode(sub_cuisine)                            as sub_cuisine,
    mode(website)                                as website,
    mode(drive_thru) = 'Yes'                     as has_drive_thru,
    mode(latitude) filter (where latitude between 32 and 34.5)       as latitude,
    mode(longitude) filter (where longitude between -98.5 and -96)   as longitude,
    count(distinct name)                         as n_name_variants
from src
group by permit_no
