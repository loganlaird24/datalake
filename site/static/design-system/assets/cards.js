/* Brewed Insights data cards: fills change labels and sparklines from data attributes.
   Needs assets/numbers.js first. Load both with defer:
     <script src="/design-system/assets/numbers.js" defer></script>
     <script src="/design-system/assets/cards.js" defer></script>

   Change label (IBCS: signed, colored by good/bad, names what it's compared with):
     <span class="bi-delta" data-delta data-actual="1243000" data-reference="1192000"
           data-vs="PY" data-better="up" data-as="percent"></span>
     → ▲ +4.3% vs PY, green, and "Up 4.3% versus previous year, better" for screen readers.
     data-as: percent (default) | points (for metrics that are percentages) | absolute
     data-better: up (default) | down (costs, wait times) | none

   Sparkline (solid line = actual, dashed = reference, dot = the value on the card):
     <div class="bi-sparkline" data-sparkline data-values="1.02,1.05,…,1.24"
          data-reference="1.00,1.01,…,1.19" data-label="Revenue by month, last 12 months"></div>
     The label is read out together with a summary: start, end, low and high.

   Both also work from script: BrewedCards.delta(actual, reference, options) returns markup,
   BrewedCards.sparkline(values, reference) returns an <svg> string, BrewedCards.render(root)
   fills everything inside root (call it after adding cards to the page). */
(function () {
  var script = document.currentScript;
  var sprite = (script && script.src ? script.src.replace(/assets\/cards\.js(\?.*)?$/, 'dist/icons.svg') : '/design-system/dist/icons.svg');
  var N = window.BrewedNumbers;
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ICON = { up: 'arrow-up', down: 'arrow-down', flat: 'minus' };

  function deltaParts(d) {
    return '<svg class="bi-icon" aria-hidden="true"><use href="' + sprite + '#' + ICON[d.direction] + '"></use></svg>' +
      '<span aria-hidden="true">' + esc(d.text) + ' <span class="bi-delta__vs">vs ' + esc(d.reference) + '</span></span>' +
      '<span class="bi-sr-only">' + esc(d.spoken) + '</span>';
  }
  function delta(actual, reference, o) {
    var d = N.delta(actual, reference, o);
    return '<span class="bi-delta bi-delta--' + d.sentiment + '">' + deltaParts(d) + '</span>';
  }

  function points(values, lo, hi) {
    var n = values.length, span = hi - lo || 1;
    return values.map(function (v, i) {
      var x = n === 1 ? 100 : (i / (n - 1)) * 100;
      var y = 36 - ((v - lo) / span) * 32;   // 4px clear top and bottom in a 40-unit box
      return x.toFixed(2) + ' ' + y.toFixed(2);
    });
  }
  function sparkline(values, reference, label) {
    var all = values.concat(reference || []);
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    var p = points(values, lo, hi), last = p[p.length - 1];
    var ref = reference && reference.length ? '<path class="bi-sparkline__ref" d="M' + points(reference, lo, hi).join(' L') + '"/>' : '';
    return '<svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="' + esc(label || '') + '">' + ref +
      '<path class="bi-sparkline__line" d="M' + p.join(' L') + '"/>' +
      '<path class="bi-sparkline__dot" d="M' + last + ' h0"/></svg>';
  }
  var nums = function (s) { return s ? s.split(',').map(Number).filter(function (n) { return !isNaN(n); }) : null; };
  function summary(values, opts) {
    var f = function (v) { return N.format(v, opts); };
    var lo = Math.min.apply(null, values), hi = Math.max.apply(null, values);
    return 'from ' + f(values[0]) + ' to ' + f(values[values.length - 1]) + ', low ' + f(lo) + ', high ' + f(hi);
  }

  function render(root) {
    root = root || document;
    Array.prototype.forEach.call(root.querySelectorAll('[data-delta]'), function (el) {
      var o = { vs: el.dataset.vs, better: el.dataset.better, as: el.dataset.as };
      var d = N.delta(Number(el.dataset.actual), Number(el.dataset.reference), o);
      el.classList.remove('bi-delta--good', 'bi-delta--bad', 'bi-delta--neutral');
      el.classList.add('bi-delta', 'bi-delta--' + d.sentiment);
      el.innerHTML = deltaParts(d);
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-sparkline]'), function (el) {
      var v = nums(el.dataset.values);
      if (!v || !v.length) return;
      var fmtOpts = el.dataset.percent !== undefined ? { percent: true } : {};
      var label = (el.dataset.label ? el.dataset.label + ': ' : 'Trend: ') + summary(v, fmtOpts);
      el.innerHTML = sparkline(v, nums(el.dataset.reference), label);
    });
  }

  window.BrewedCards = { delta: delta, sparkline: sparkline, render: render };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { render(); }); else render();
})();
