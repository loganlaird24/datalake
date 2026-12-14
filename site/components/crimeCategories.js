// Crime categories in display order (matches crime_category_order in the dbt marts) and their
// colors as [light, dark] pairs. One source of truth for the map and the charts, so a category
// keeps its color everywhere and when filters remove others.
//
// Colors: the design system's categorical palette (viz.categorical.1-8), assigned in category
// order as its rules ask ("in order, never skip or cycle"; "color follows the entity").
// SLOTS gives each category's slot number, for charts.js (color: 1-8).
// On a map every pair of colors is adjacent and no 8-color set separates for every kind of
// color vision, so the map legend lets readers hide or isolate categories and the tooltip names
// each dot's category.
import { TOKENS } from './designTokens.js';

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

export const SLOTS = Object.fromEntries(CATEGORIES.map((c, i) => [c, i + 1]));

export const COLORS = Object.fromEntries(
	CATEGORIES.map((c, i) => [c, TOKENS[`viz.categorical.${i + 1}`]])
);
