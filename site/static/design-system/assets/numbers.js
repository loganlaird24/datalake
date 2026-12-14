/* Brewed Insights number formatting, after the IBCS (International Business Communication
   Standards) rules for numbers. Zero dependencies; works in the browser (window.BrewedNumbers)
   and in Node (require / import). The Python twin is design-system/python/brewed.py; both are
   checked against the same examples in design-system/tests/numbers.json on every build.

   The rules, in short:
   - Three significant figures for a standalone value: 1.24 M, 12.4 M, 124 M.
   - Scale with k, M, bn (never "K", "MM" or "B"), separated by a narrow space. The unit
     (USD, nights, %) goes in the card's subtitle, said once, not on every number.
   - Negative numbers use a real minus sign (−), never a hyphen.
   - Changes always carry a sign (+4.3%, −1.2 pp). A change in a percentage is in
     percentage points (pp), never in percent of a percent.
   - Every change names what it is compared with: PY (previous year), PL (plan),
     FC (forecast), PP (previous period). AC is the actual value.
   - Good or bad is the reader's question, not the arrow's: a rise in costs is red. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BrewedNumbers = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var MINUS = '−';
  var NNBSP = ' '; // narrow no-break space, between a number and its scale or "pp"
  var SCALES = [['bn', 1e9], ['M', 1e6], ['k', 1e3]];
  var SCENARIOS = { AC: 'actual', PY: 'previous year', PL: 'plan', FC: 'forecast', PP: 'previous period', BU: 'budget' };

  var grouped = function (n, decimals) {
    return Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
  };
  var sign = function (n, always) { return n < 0 ? MINUS : always && n > 0 ? '+' : ''; };

  /* format(1243000) → "1.24 M"; format(0.724, { percent: true }) → "72.4%"
     options: scale 'auto' | 'none' | 'k' | 'M' | 'bn'; digits (significant, default 3);
              decimals (fixed; overrides digits); percent (value is a fraction); signed. */
  function format(value, o) {
    o = o || {};
    if (value === null || value === undefined || isNaN(value)) return '–';
    var v = o.percent ? value * 100 : value;
    var suffix = o.percent ? '%' : '';
    var div = 1;
    if (!o.percent) {
      var scale = o.scale || 'auto';
      if (scale === 'auto') { for (var i = 0; i < SCALES.length; i++) if (Math.abs(v) >= SCALES[i][1]) { suffix = NNBSP + SCALES[i][0]; div = SCALES[i][1]; break; } }
      else if (scale !== 'none') { for (var j = 0; j < SCALES.length; j++) if (SCALES[j][0] === scale) { suffix = NNBSP + scale; div = SCALES[j][1]; } }
    }
    var s = v / div;
    var decimals = o.decimals;
    if (decimals === undefined) {
      var digits = o.digits || 3;
      if (div === 1 && !o.percent && Number.isInteger(s)) decimals = 0;
      else {
        var intDigits = Math.abs(s) < 1 ? 1 : Math.floor(Math.log10(Math.abs(s))) + 1;
        decimals = Math.max(0, digits - intDigits);
      }
    }
    var rounded = Number(s.toFixed(decimals));
    // rounding can carry into the next scale: 999,950 → 1,000 k → 1.00 M
    if (div !== 1 && Math.abs(rounded) >= 1000 && o.scale === undefined && !o.percent) return format(Math.sign(value) * 1000 * div, o);
    return sign(rounded, o.signed) + grouped(rounded, decimals) + suffix;
  }

  /* delta(1243000, 1192000, { vs: 'PY' }) →
       { text: "+4.3%", label: "+4.3% vs PY", direction: "up", sentiment: "good", spoken: "Up 4.3% versus previous year, better" }
     options: as 'percent' (default) | 'absolute' | 'points' (for metrics that are percentages);
              better 'up' (default) | 'down' | 'none'; vs 'PY' | 'PL' | 'FC' | 'PP' | any label;
              decimals (default 1 for percent and points); plus format() options for 'absolute'. */
  function delta(actual, reference, o) {
    o = o || {};
    var as = o.as || 'percent', better = o.better || 'up', ref = o.vs || 'PY';
    var refName = SCENARIOS[ref] || ref;
    var out = { reference: ref, referenceName: refName };
    if (actual === null || reference === null || actual === undefined || reference === undefined || (as === 'percent' && reference === 0)) {
      return Object.assign(out, { value: null, text: '–', label: '– vs ' + ref, direction: 'flat', sentiment: 'neutral', spoken: 'No comparison with ' + refName });
    }
    var raw = as === 'percent' ? (actual - reference) / Math.abs(reference) : as === 'points' ? (actual - reference) * 100 : actual - reference;
    var dec = o.decimals !== undefined ? o.decimals : 1;
    var text, size;
    if (as === 'absolute') {
      text = format(raw, Object.assign({}, o, { signed: true }));
      size = format(Math.abs(raw), Object.assign({}, o, { signed: false }));
    } else {
      var shown = as === 'percent' ? raw * 100 : raw;
      var r = Number(shown.toFixed(dec));
      var unit = as === 'percent' ? '%' : NNBSP + 'pp';
      text = sign(r, true) + grouped(r, dec) + unit;
      size = grouped(r, dec) + (as === 'percent' ? '%' : ' percentage points');
    }
    var zero = /^[^1-9]*$/.test(text);
    var direction = zero ? 'flat' : raw > 0 ? 'up' : 'down';
    var sentiment = direction === 'flat' || better === 'none' ? 'neutral' : (direction === 'up') === (better === 'up') ? 'good' : 'bad';
    var spoken = direction === 'flat' ? 'Unchanged versus ' + refName
      : (direction === 'up' ? 'Up ' : 'Down ') + size + ' versus ' + refName + (sentiment === 'good' ? ', better' : sentiment === 'bad' ? ', worse' : '');
    return Object.assign(out, { value: raw, text: zero ? text.replace(/^[+−]/, '') : text, label: (zero ? text.replace(/^[+−]/, '') : text) + ' vs ' + ref, direction: direction, sentiment: sentiment, spoken: spoken });
  }

  /* column([1243000, 48200, 905000]) → { scale: "k", decimals: 0, values: ["1,243", "48", "905"] }
     A table column shares one scale and one number of decimals, so digits line up and the
     scale is said once, in the header ("Revenue, k USD"). Auto scale: the smallest of none, k,
     M, bn that keeps the largest value under 100,000 (five digits), so small values in the same
     column still show: 44,700 and 45, not 44.7 and 0.0. Decimals: enough for three significant
     figures on the largest value. Cells carry no scale or % sign; the header does.
     options: scale 'auto' | 'none' | 'k' | 'M' | 'bn'; decimals; digits; percent; signed. */
  function column(values, o) {
    o = o || {};
    var ok = function (v) { return v !== null && v !== undefined && !isNaN(v); };
    var mult = o.percent ? 100 : 1, scale = '', div = 1;
    var max = 0;
    values.forEach(function (v) { if (ok(v)) max = Math.max(max, Math.abs(v * mult)); });
    if (!o.percent) {
      var want = o.scale || 'auto';
      if (want === 'auto') {
        var steps = [['', 1], ['k', 1e3], ['M', 1e6], ['bn', 1e9]];
        for (var i = 0; i < steps.length; i++) { scale = steps[i][0]; div = steps[i][1]; if (max / div < 100000) break; }
      } else if (want !== 'none') { for (var j = 0; j < SCALES.length; j++) if (SCALES[j][0] === want) { scale = want; div = SCALES[j][1]; } }
    }
    var decimals = o.decimals;
    if (decimals === undefined) {
      var whole = div === 1 && !o.percent && values.every(function (v) { return !ok(v) || Number.isInteger(v); });
      var top = max / div;
      var intDigits = top < 1 ? 1 : Math.floor(Math.log10(top)) + 1;
      decimals = whole || top === 0 ? 0 : Math.max(0, (o.digits || 3) - intDigits);
    }
    return {
      scale: o.percent ? '%' : scale, decimals: decimals,
      values: values.map(function (v) {
        if (!ok(v)) return '–';
        var r = Number((v * mult / div).toFixed(decimals));
        return sign(r, o.signed) + grouped(r, decimals);
      }),
    };
  }

  return { format: format, delta: delta, column: column, SCENARIOS: SCENARIOS, MINUS: MINUS, NNBSP: NNBSP };
});
