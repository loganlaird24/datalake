{#
  Normalize a street string toward the names in Census TIGER address ranges (geocode rules v2+).
  Found by probing the API: "LOOP 288" only matches as "STATE LOOP 288"; I-35E/W spellings
  vary ("S I35E", "S I 35 E HWY"); periods ("N. LOOP") and extra spaces break matches.
#}
{% macro geo_street(expr) -%}
regexp_replace(regexp_replace(regexp_replace(regexp_replace(
    upper(trim(regexp_replace(replace({{ expr }}, '.', ''), '\s+', ' ', 'g'))),
    '(^|\s)(STATE )?LOOP 288( HWY)?\b', '\1STATE LOOP 288'),
    '\bI\s*-?\s*35\s*([EW])\b( HWY)?', 'I 35\1'),
    '\bI\s*-?\s*35\b( HWY)?', 'I 35'),
    '\bIH 35', 'I 35')
{%- endmacro %}

{# Drop a trailing suite/unit ("1101 E MCKINNEY ST 101", "... STE 4B", "... #12"). #}
{% macro strip_unit(expr) -%}
regexp_replace(
  regexp_replace({{ expr }}, '\s+(STE|SUITE|UNIT|APT|BLDG|SPC|#)\s*#?[0-9A-Z-]+$', ''),
  '^(.*\s(ST|DR|RD|AVE|BLVD|LN|PKWY|HWY|WAY|CT|PL|TRL|CIR|PLZ|SQ|288|35E|35W|35))\s+#?[0-9A-Z-]+$', '\1')
{%- endmacro %}
