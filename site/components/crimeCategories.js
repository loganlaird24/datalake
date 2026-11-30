// Crime categories in display order (matches crime_category_order in the dbt marts) and their
// colors as [light, dark] pairs. One source of truth for the map and the Evidence charts, so a
// category keeps its color everywhere and when filters remove others.
//
// Palette: the dataviz skill's validated 8-slot categorical palette, re-ordered red-first so
// Violent crime reads as red. The order passes the adjacent-pair CVD and normal-vision checks
// in both modes (scripts/validate_palette.js). On a map every pair is adjacent and no 8-color
// set passes, so the map legend lets readers hide or isolate categories and the tooltip names
// each dot's category.
export const CATEGORIES = [
	'Violent crime',
	'Burglary',
	'Larceny-theft',
	'Motor vehicle theft',
	'Other crimes against persons',
	'Other property crime',
	'Drugs & alcohol',
	'Other / public order'
];

export const COLORS = {
	'Violent crime': ['#ec4647', '#eb6263'],
	Burglary: ['#257de0', '#338ced'],
	'Larceny-theft': ['#f47230', '#e76624'],
	'Motor vehicle theft': ['#00b894', '#00a888'],
	'Other crimes against persons': ['#f2a600', '#d28e05'],
	'Other property crime': ['#ee7fac', '#e24d8b'],
	'Drugs & alcohol': ['#008a17', '#0aac23'],
	'Other / public order': ['#6a4ce2', '#9887ef']
};
