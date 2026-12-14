/* Brewed Insights charts: line, column and bar charts drawn to the chart anatomy rules.
   https://www.brewedinsights.me/design-system/charts.html

   Put a spec in a JSON script inside any element with data-chart, and load numbers.js first:

     <div data-chart>
       <script type="application/json">
         { "type": "line", "x": ["Jan", "Feb", "Mar"],
           "series": [{ "name": "AC 2026", "scenario": "ac", "values": [4.1, 4.4, 4.9] },
                      { "name": "PY 2025", "scenario": "py", "values": [3.8, 3.9, 4.0] }],
           "unit": "USD", "reference": [{ "value": 4.5, "label": "Target" }] }
       </script>
     </div>

   Or call BrewedCharts.render(element, spec). Spec fields:
     type        "line" | "column" | "bar" (horizontal, ranked)
     x           category labels (dates, months, names)
     series      [{ name, values, scenario: "ac"|"py"|"pl"|"fc", color: 1-8|"muted", area,
                    forecastFrom: a category where the forecast (FC) part starts, forecastName }]
     unit        unit after the scale, e.g. "USD" gives "kUSD"; percent: true for shares
     scale, decimals, percent, signed   number options, as for BrewedNumbers.column()
     zero        false lets a line chart's value axis leave out zero (bars always keep it)
     labels      "all" | "none": value labels (bars default to all, columns to none)
     endLabels   false turns off the labels at the ends of lines
     legend      true or false to force the legend on or off
     highlight   a category name (or list) to color; the rest go gray (one series only)
     reference   [{ value, label }]: target, average or limit lines
     annotations [{ x, text, series }]: a note pinned to one point
     size        "sm" | "md" | "lg" plot height (lines and columns)
     alt         the chart's accessible description (one is written if missing)
     xLabel      header for the category column of the table view
   Text from the spec is always inserted as text, never as HTML. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./numbers.js'));
  else root.BrewedCharts = factory(root.BrewedNumbers);
})(typeof self !== 'undefined' ? self : this, function (N) {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var NBSP = ' ';
  var DIV = { k: 1e3, M: 1e6, bn: 1e9 };
  var uid = 0;
  var ok = function (v) { return v !== null && v !== undefined && v !== '' && !isNaN(v); };

  // ---------- scales: pure functions, also run by the build in Node ----------
  // A "nice" tick step (1, 2, 2.5 or 5 times a power of ten) giving about `count` ticks.
  function niceStep(span, count) {
    var raw = span / Math.max(1, count);
    var mag = Math.pow(10, Math.floor(Math.log10(raw)));
    var r = raw / mag;
    return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 2.5 ? 2.5 : r <= 5 ? 5 : 10) * mag;
  }
  // Ticks covering [lo, hi], starting and ending on a tick.
  function ticks(lo, hi, count) {
    if (lo === hi) { if (lo === 0) hi = 1; else if (lo > 0) lo = 0; else hi = 0; }
    var step = niceStep(hi - lo, count);
    var a = Math.floor(lo / step + 1e-9) * step, b = Math.ceil(hi / step - 1e-9) * step;
    var out = [];
    for (var i = 0, v = a; v <= b + step / 2; i++, v = a + i * step) out.push(Number(v.toPrecision(12)));
    return { values: out, step: step };
  }
  // Decimals a tick step needs: 0.25 → 2, 5 → 0.
  function stepDecimals(step) {
    for (var d = 0; d < 6; d++) if (Math.abs(Math.round(step * Math.pow(10, d)) - step * Math.pow(10, d)) < 1e-6) return d;
    return 6;
  }
  // One scale for the whole chart, as for a table column; the unit is printed once.
  // Charts switch scale earlier than tables (k from 10,000, M from 10 million) so tick
  // labels stay short: "40" under "k USD" rather than "40,000".
  function chartScale(values, spec) {
    if (spec.scale || spec.percent) return spec.scale;
    var max = 0;
    values.forEach(function (v) { if (ok(v)) max = Math.max(max, Math.abs(v)); });
    return max >= 1e10 ? 'bn' : max >= 1e7 ? 'M' : max >= 1e4 ? 'k' : 'none';
  }
  function numberFormat(values, spec) {
    var col = N.column(values, { scale: chartScale(values, spec), decimals: spec.decimals, percent: spec.percent });
    var mult = spec.percent ? 100 : 1, div = DIV[col.scale] || 1;
    var unit = spec.percent ? '%' : [col.scale, spec.unit].filter(Boolean).join(NBSP);
    var text = function (v, decimals) {
      if (!ok(v)) return '–';
      return N.format(v * mult / div, { scale: 'none', decimals: decimals === undefined ? col.decimals : decimals, signed: spec.signed });
    };
    return { unit: unit, text: text, tick: function (v, step) { return text(v, stepDecimals(step * mult / div)); } };
  }

  // ---------- spec ----------
  var SCEN = ['ac', 'py', 'pl', 'fc'];
  function normalize(spec) {
    var s = Object.assign({}, spec);
    s.type = ['line', 'column', 'bar'].indexOf(s.type) >= 0 ? s.type : 'line';
    s.x = (s.x || s.categories || []).map(String);
    var list = s.series || [];
    s.series = list.map(function (d, i) {
      var sc = d.scenario ? String(d.scenario).toLowerCase() : null;
      if (SCEN.indexOf(sc) < 0) sc = null;
      var color = d.color !== undefined && d.color !== null ? String(d.color) : sc || (list.length === 1 ? 'ac' : String(i + 1));
      var fc = d.forecastFrom !== undefined ? s.x.indexOf(String(d.forecastFrom)) : -1;
      return { name: String(d.name || 'Series ' + (i + 1)), scenario: sc, color: color, area: !!d.area, fcFrom: fc, fcName: String(d.forecastName || 'FC'),
        values: s.x.map(function (_, j) { var v = (d.values || [])[j]; return ok(v) ? Number(v) : null; }) };
    });
    var hl = s.highlight === undefined || s.highlight === null ? [] : [].concat(s.highlight).map(String);
    s.pointColor = function (si, i) {
      if (!hl.length || s.series.length !== 1) return s.series[si].color;
      return hl.indexOf(s.x[i]) >= 0 ? '1' : 'muted';
    };
    s.reference = (s.reference || []).filter(function (r) { return ok(r.value); });
    s.annotations = s.annotations || [];
    s.labels = s.labels || (s.type === 'bar' ? 'all' : 'none');
    return s;
  }
  var isComparison = function (se) { return se.scenario === 'py' || se.scenario === 'pl'; };
  // A forecast: the whole series (scenario "fc") or its tail (forecastFrom).
  var isFc = function (se, i) { return se.scenario === 'fc' || (se.fcFrom >= 0 && i >= se.fcFrom); };
  var pointName = function (se, i) { return se.scenario !== 'fc' && isFc(se, i) ? se.fcName : se.name; };
  function keyKind(spec, se) {
    if (spec.type === 'line') return se.scenario === 'fc' ? 'dot' : isComparison(se) ? 'dash' : 'line';
    return se.scenario === 'pl' ? 'outline' : se.scenario === 'fc' ? 'hatch' : 'block';
  }
  var KIND = { line: 'Line chart', column: 'Column chart', bar: 'Bar chart' };
  function describe(spec, fmt) {
    if (spec.alt) return spec.alt;
    var u = fmt.unit ? NBSP + fmt.unit : '';
    var parts = [KIND[spec.type] + (spec.series.length > 1 ? ' of ' + spec.series.map(function (s) { return s.name; }).join(', ') : '')];
    if (spec.type === 'bar') {
      var s = spec.series[0], best = -1;
      s.values.forEach(function (v, i) { if (ok(v) && (best < 0 || v > s.values[best])) best = i; });
      parts.push(spec.x.length + ' categories' + (best >= 0 ? '; highest ' + spec.x[best] + ' at ' + fmt.text(s.values[best]) + u : ''));
    } else {
      parts.push(spec.x[0] + ' to ' + spec.x[spec.x.length - 1]);
      spec.series.forEach(function (se) {
        for (var i = se.values.length - 1; i >= 0; i--) if (ok(se.values[i])) { parts.push(se.name + ' ends at ' + fmt.text(se.values[i]) + u + ' (' + spec.x[i] + ')'); break; }
      });
    }
    return parts.join('. ') + '.';
  }

  // ---------- DOM helpers ----------
  function E(name, attrs, parent) {
    var el = document.createElementNS(NS, name);
    for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) el.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(el);
    return el;
  }
  function H(tag, cls, parent, text) {
    var el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    if (parent) parent.appendChild(el);
    return el;
  }
  var sprite = function () {
    var use = document.querySelector('use[href*="icons.svg#"]');
    return use ? use.getAttribute('href').split('#')[0] : '/design-system/dist/icons.svg';
  };
  function icon(name) {
    var svg = E('svg', { class: 'bi-icon', 'aria-hidden': 'true' });
    E('use', { href: sprite() + '#' + name }, svg);
    return svg;
  }
  function lengthOf(node, name, fallback) {
    var v = getComputedStyle(node).getPropertyValue(name).trim();
    if (!v) return fallback;
    if (/rem$/.test(v)) return parseFloat(v) * parseFloat(getComputedStyle(document.documentElement).fontSize);
    return parseFloat(v) || fallback;
  }
  // r: corner radius on the data end only; the baseline end stays square.
  function barPath(x, y, w, h, r, horizontal, negative) {
    r = Math.max(0, Math.min(r, (horizontal ? h : w) / 2, horizontal ? w : h));
    if (!horizontal) {
      if (!negative) return 'M' + x + ',' + (y + h) + 'V' + (y + r) + 'A' + r + ',' + r + ' 0 0 1 ' + (x + r) + ',' + y + 'H' + (x + w - r) + 'A' + r + ',' + r + ' 0 0 1 ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z';
      return 'M' + x + ',' + y + 'V' + (y + h - r) + 'A' + r + ',' + r + ' 0 0 0 ' + (x + r) + ',' + (y + h) + 'H' + (x + w - r) + 'A' + r + ',' + r + ' 0 0 0 ' + (x + w) + ',' + (y + h - r) + 'V' + y + 'Z';
    }
    if (!negative) return 'M' + x + ',' + y + 'H' + (x + w - r) + 'A' + r + ',' + r + ' 0 0 1 ' + (x + w) + ',' + (y + r) + 'V' + (y + h - r) + 'A' + r + ',' + r + ' 0 0 1 ' + (x + w - r) + ',' + (y + h) + 'H' + x + 'Z';
    return 'M' + (x + w) + ',' + y + 'H' + (x + r) + 'A' + r + ',' + r + ' 0 0 0 ' + x + ',' + (y + r) + 'V' + (y + h - r) + 'A' + r + ',' + r + ' 0 0 0 ' + (x + r) + ',' + (y + h) + 'H' + (x + w) + 'Z';
  }

  // ---------- table view: the same numbers, reachable without a pointer ----------
  function buildTable(spec, fmt, label) {
    var wrap = H('div', 'bi-table-wrap');
    var t = H('table', 'bi-table bi-table--compact', wrap);
    t.setAttribute('aria-label', label);
    var hr = H('tr', null, H('thead', null, t));
    H('th', null, hr, spec.xLabel || '').setAttribute('scope', 'col');
    spec.series.forEach(function (se) {
      var th = H('th', 'bi-table__num', hr, se.name);
      th.setAttribute('scope', 'col');
      if (fmt.unit) H('span', 'bi-table__unit', th, fmt.unit);
    });
    var body = H('tbody', null, t);
    spec.x.forEach(function (c, i) {
      var tr = H('tr', null, body);
      H('th', null, tr, c).setAttribute('scope', 'row');
      spec.series.forEach(function (se) { H('td', 'bi-table__num', tr, fmt.text(se.values[i])); });
    });
    return wrap;
  }

  // ---------- render ----------
  function render(host, rawSpec) {
    if (host._biChart) host._biChart.destroy();
    var spec = normalize(rawSpec);
    var values = [];
    spec.series.forEach(function (s) { s.values.forEach(function (v) { if (ok(v)) values.push(v); }); });
    var fmt = numberFormat(values, spec);
    var alt = describe(spec, fmt);
    var id = 'bi-chart-' + (++uid);

    Array.prototype.slice.call(host.childNodes).forEach(function (n) {
      if (!(n.nodeName === 'SCRIPT' && n.type === 'application/json')) host.removeChild(n);
    });
    host.classList.add('bi-chart');
    host.classList.toggle('bi-chart--bars', spec.type === 'bar');
    if (spec.size === 'sm' || spec.size === 'lg') host.classList.add('bi-chart--' + spec.size);

    var top = H('div', 'bi-chart__top', host);
    var legend = H('ul', 'bi-legend', top);
    legend.setAttribute('aria-label', 'Legend');
    spec.series.forEach(function (se) {
      var li = H('li', 'bi-legend__item', legend);
      var kind = keyKind(spec, se);
      H('span', 'bi-legend__key bi-chart__series--' + se.color + (kind === 'block' ? '' : ' bi-legend__key--' + kind), li).setAttribute('aria-hidden', 'true');
      li.appendChild(document.createTextNode(se.name));
      if (se.fcFrom >= 0 && se.scenario !== 'fc') {
        var lf = H('li', 'bi-legend__item', legend);
        H('span', 'bi-legend__key bi-chart__series--' + se.color + ' bi-legend__key--' + (spec.type === 'line' ? 'dot' : 'hatch'), lf).setAttribute('aria-hidden', 'true');
        lf.appendChild(document.createTextNode(se.fcName));
      }
    });
    var toggle = H('button', 'bi-button bi-button--ghost bi-button--sm', top);
    toggle.type = 'button';
    toggle.setAttribute('aria-pressed', 'false');
    var setToggle = function (table) {
      toggle.textContent = '';
      toggle.appendChild(icon(table ? (spec.type === 'line' ? 'chart-line-up' : 'chart-bar') : 'table'));
      toggle.appendChild(document.createTextNode(table ? 'Chart' : 'Table'));
      toggle.setAttribute('aria-label', table ? 'Show the chart' : 'Show the numbers as a table');
    };
    setToggle(false);

    var plot = H('div', 'bi-chart__plot', host);
    plot.tabIndex = 0;
    plot.setAttribute('role', 'group');
    plot.setAttribute('aria-label', alt + ' Use the arrow keys to read the values.');
    var svg = E('svg', { class: 'bi-chart__svg', 'aria-hidden': 'true', focusable: 'false' }, plot);
    var tip = H('div', 'bi-tooltip', plot);
    tip.hidden = true;
    var live = H('div', 'bi-sr-only', host);
    live.setAttribute('aria-live', 'polite');
    var tableBox = H('div', 'bi-chart__table', host);
    tableBox.hidden = true;
    tableBox.appendChild(buildTable(spec, fmt, alt));

    toggle.addEventListener('click', function () {
      var on = toggle.getAttribute('aria-pressed') !== 'true';
      toggle.setAttribute('aria-pressed', String(on));
      plot.hidden = on; tableBox.hidden = !on;
      setToggle(on);
    });

    var state = { width: 0, active: -1, geo: null, layers: null };

    function measure(text, cls) {
      var t = E('text', { class: cls }, svg);
      t.textContent = text;
      var w = t.getComputedTextLength();
      svg.removeChild(t);
      return w;
    }
    function fit(text, cls, max) {
      if (measure(text, cls) <= max) return text;
      var s = text;
      while (s.length > 1 && measure(s + '…', cls) > max) s = s.slice(0, -1);
      return s + '…';
    }
    function text(parent, x, y, str, cls, anchor, baseline) {
      var t = E('text', { x: x, y: y, class: cls, 'text-anchor': anchor || 'start', 'dominant-baseline': baseline || 'middle' }, parent);
      t.textContent = str;
      return t;
    }

    function draw() {
      var W = plot.clientWidth;
      if (!W) return;
      state.width = W;
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      hide();
      var P = function (n, fb) { return lengthOf(host, '--bi-chart-' + n, fb); };
      var g = {
        barMax: P('bar-max', 24), radius: P('bar-radius', 4), gap: P('bar-gap', 2), row: P('bar-row', 36),
        marker: P('marker-size', 8), tickGap: P('tick-gap', 8), labelGap: P('label-gap', 8),
        hatch: P('hatch', 6), leader: P('leader', 28), tickSpacing: P('tick-spacing', 48),
      };
      var probe = E('text', { class: 'bi-chart__value' }, svg);
      probe.textContent = '0';
      var fontPx = parseFloat(getComputedStyle(probe).fontSize) || 14;
      svg.removeChild(probe);
      g.line = Math.ceil(fontPx * 1.4);
      var defs = E('defs', {}, svg);
      var layers = {};
      ['band', 'grid', 'bars', 'refs', 'areas', 'lines', 'dots', 'labels', 'notes', 'hover', 'hit'].forEach(function (k) { layers[k] = E('g', {}, svg); });
      spec.series.forEach(function (se, si) {
        if ((se.scenario !== 'fc' && se.fcFrom < 0) || spec.type === 'line') return;
        var holder = E('g', { class: 'bi-chart__series--' + se.color }, defs);
        var pat = E('pattern', { id: id + '-hatch-' + si, width: g.hatch, height: g.hatch, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, holder);
        E('line', { x1: 0, y1: 0, x2: 0, y2: g.hatch, class: 'bi-chart__hatch' }, pat);
      });
      state.layers = layers;
      state.geo = spec.type === 'bar' ? drawBars(W, g, layers) : drawVertical(W, g, layers);
      E('rect', { x: 0, y: 0, width: W, height: state.geo.height, class: 'bi-chart__hit' }, layers.hit);
      layers.hover.setAttribute('pointer-events', 'none');
      if (state.active >= 0 && document.activeElement === plot) show(state.active);
    }

    // Lines and columns: categories along x, one value axis on the left.
    function drawVertical(W, g, L) {
      var Hh = plot.clientHeight;
      var n = spec.x.length, isLine = spec.type === 'line';
      var all = values.concat(spec.reference.map(function (r) { return r.value; }));
      var lo = Math.min.apply(null, all.length ? all : [0]), hi = Math.max.apply(null, all.length ? all : [1]);
      if (!isLine || spec.zero !== false) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
      var tk = ticks(lo, hi, Math.max(2, Math.floor((Hh - g.line * 2) / g.tickSpacing)));
      var t0 = tk.values[0], t1 = tk.values[tk.values.length - 1];
      // Direct labels before gridlines: columns labeled on every cap drop the value axis.
      var labelAll = !isLine && spec.labels === 'all';
      var labelled = spec.series.filter(function (se) { return !isComparison(se); });
      if (labelAll) {
        var widest = 0;
        labelled.forEach(function (se) { se.values.forEach(function (v) { if (ok(v)) widest = Math.max(widest, measure(fmt.text(v), 'bi-chart__value')); }); });
        if (widest > W / n - g.gap * 2) labelAll = false;
      }
      var tickText = tk.values.map(function (v) { return fmt.tick(v, tk.step); });
      var left = labelAll ? 0 : Math.max.apply(null, tickText.map(function (s) { return measure(s); })) + g.tickGap;
      var showUnit = !!fmt.unit;
      var top = showUnit ? Math.round(g.line * 1.5) : Math.ceil(g.line / 2);
      if (labelAll) top = Math.max(top, g.line + g.labelGap);
      var bottom = g.line + g.tickGap;
      // End labels on lines: the value (and the name, with several series).
      var ends = [];
      if (isLine && spec.endLabels !== false) {
        spec.series.forEach(function (se, si) {
          for (var i = n - 1; i >= 0; i--) if (ok(se.values[i])) {
            var val = fmt.text(se.values[i]);
            var name = spec.series.length > 1 || se.fcFrom >= 0 ? pointName(se, i) : '';
            ends.push({ si: si, i: i, val: val, name: name, w: measure(val, 'bi-chart__value') + (name ? measure(NBSP + name, 'bi-chart__name') : 0) });
            break;
          }
        });
      }
      var endW = ends.reduce(function (m, e) { return Math.max(m, e.w); }, 0);
      var right = g.marker / 2 + 2;
      if (ends.length && endW + g.labelGap + g.marker / 2 <= W * 0.35) right = endW + g.labelGap + g.marker / 2;
      else ends = [];
      var pw = Math.max(10, W - left - right), ph = Math.max(10, Hh - top - bottom);
      var y = function (v) { return top + (1 - (v - t0) / (t1 - t0)) * ph; };
      var band = pw / Math.max(1, n);
      var x = function (i) { return isLine ? (n === 1 ? left + pw / 2 : left + i * pw / (n - 1)) : left + band * (i + 0.5); };
      var yBase = y(Math.min(Math.max(0, t0), t1));

      // Value axis: unit on top, ticks, hairline grid, baseline at zero.
      if (!labelAll) {
        if (showUnit) text(L.grid, 0, Math.round(g.line * 0.5), fmt.unit, 'bi-chart__unit');
        tk.values.forEach(function (v, k) {
          var yy = Math.round(y(v)) + 0.5;
          if (v !== 0) E('line', { x1: left, x2: W - right + (isLine ? g.marker / 2 : 0), y1: yy, y2: yy, class: 'bi-chart__grid' }, L.grid);
          text(L.grid, left - g.tickGap, yy, tickText[k], null, 'end');
        });
      } else if (showUnit) text(L.grid, 0, Math.round(g.line * 0.5), fmt.unit, 'bi-chart__unit');
      if (t0 <= 0 && t1 >= 0) {
        var yz = Math.round(y(0)) + 0.5;
        E('line', { x1: labelAll ? 0 : left, x2: W - right + (isLine ? g.marker / 2 : 0), y1: yz, y2: yz, class: 'bi-chart__axis' }, L.grid);
      }
      // Category labels, thinned from the latest one back so they never collide.
      var catW = Math.max.apply(null, spec.x.map(function (c) { return measure(c); }).concat([0]));
      var spacing = isLine ? (n > 1 ? pw / (n - 1) : pw) : band;
      var every = Math.max(1, Math.ceil((catW + g.tickGap * 1.5) / spacing));
      spec.x.forEach(function (c, i) {
        if ((n - 1 - i) % every) return;
        var cx = x(i), w = measure(c), anchor = 'middle';
        if (cx - w / 2 < 0) anchor = 'start', cx = Math.max(0, cx - (isLine ? 0 : w / 2));
        if (cx + w / 2 > W && anchor === 'middle') anchor = 'end', cx = Math.min(W, cx + (isLine ? 0 : w / 2));
        text(L.grid, cx, Hh - bottom + g.tickGap, c, null, anchor, 'hanging');
      });

      var geo = { height: Hh, n: n, isLine: isLine, x: x, y: y, top: top, bottom: Hh - bottom, left: left, right: W - right, band: band, W: W };

      if (!isLine) {
        var k = spec.series.length;
        var w = Math.max(2, Math.min(g.barMax, (band * 0.72 - g.gap * (k - 1)) / k));
        var groupW = k * w + g.gap * (k - 1);
        geo.groupW = groupW;
        spec.series.forEach(function (se, si) {
          se.values.forEach(function (v, i) {
            if (!ok(v)) return;
            var bx = x(i) - groupW / 2 + si * (w + g.gap), yv = y(v), neg = v < 0;
            var kind = isFc(se, i) ? 'fc' : se.scenario === 'pl' ? 'pl' : '';
            var cls = 'bi-chart__bar bi-chart__series--' + spec.pointColor(si, i) + (kind ? ' bi-chart__bar--' + kind : '');
            var outline = kind ? 0.75 : 0;  // keep the outline inside the bar
            var p = E('path', { class: cls, d: barPath(bx + outline, Math.min(yv, yBase) + (neg ? 0 : outline), w - outline * 2, Math.abs(yBase - yv) - outline, g.radius, false, neg) }, L.bars);
            if (kind === 'fc') p.style.fill = 'url(#' + id + '-hatch-' + si + ')';
            if (labelAll && !isComparison(se)) text(L.labels, bx + w / 2, neg ? yv + g.labelGap : yv - g.labelGap, fmt.text(v), 'bi-chart__value', 'middle', neg ? 'hanging' : 'auto');
          });
        });
      }
      drawRefs(geo, g, L, true);
      if (isLine) {
        spec.series.forEach(function (se, si) {
          var cls = 'bi-chart__series--' + se.color;
          var d = '', dfc = '', area = '', run = [], prev = null;
          var flush = function () {
            if (run.length > 1 && se.area) area += 'M' + run[0][0] + ',' + yBase + 'L' + run.map(function (p) { return p.join(','); }).join('L') + 'L' + run[run.length - 1][0] + ',' + yBase + 'Z';
            run = [];
          };
          se.values.forEach(function (v, i) {
            if (!ok(v)) { flush(); return; }
            var pt = [x(i), y(v)];
            if (se.scenario !== 'fc' && isFc(se, i)) dfc += (dfc ? 'L' : 'M' + (prev && i === se.fcFrom ? prev.join(',') + 'L' : '')) + pt.join(',');
            else d += (run.length ? 'L' : 'M') + pt.join(',');
            run.push(pt);
            prev = pt;
          });
          flush();
          if (area) E('path', { d: area, class: 'bi-chart__area ' + cls }, L.areas);
          if (d) E('path', { d: d, class: 'bi-chart__line ' + cls + (se.scenario ? ' bi-chart__line--' + se.scenario : '') }, L.lines);
          if (dfc) E('path', { d: dfc, class: 'bi-chart__line bi-chart__line--fc ' + cls }, L.lines);
          if (!isComparison(se)) {
            for (var i = n - 1; i >= 0; i--) if (ok(se.values[i])) { E('circle', { cx: x(i), cy: y(se.values[i]), r: g.marker / 2, class: 'bi-chart__dot ' + cls }, L.dots); break; }
          }
        });
        // End labels never stack: a label that would collide is left to the legend.
        var placed = [];
        ends.forEach(function (e) {
          var ey = y(spec.series[e.si].values[e.i]);
          if (placed.some(function (p) { return Math.abs(p - ey) < g.line; })) { e.skip = true; return; }
          placed.push(ey);
          var t = text(L.labels, x(e.i) + g.marker / 2 + g.labelGap, ey, '', null);
          var tv = E('tspan', { class: 'bi-chart__value' }, t); tv.textContent = e.val;
          if (e.name) { var tn = E('tspan', { class: 'bi-chart__name' }, t); tn.textContent = NBSP + e.name; }
        });
        // A legend for two or more series, unless every line is named at its end.
        // A forecast tail needs its key, so a chart with one always keeps the legend.
        var hasFc = spec.series.some(function (se) { return se.fcFrom >= 0; });
        var allNamed = ends.length === spec.series.length && ends.every(function (e) { return !e.skip && e.i === n - 1; });
        legend.hidden = !hasFc && (spec.series.length < 2 || allNamed);
      } else legend.hidden = spec.series.length < 2;
      if (spec.legend === true || spec.legend === false) legend.hidden = !spec.legend;
      drawNotes(geo, g, L);
      return geo;
    }

    // Horizontal bars: one row per category, labeled at the tip; no value axis.
    function drawBars(W, g, L) {
      var n = spec.x.length, k = spec.series.length;
      var refTop = spec.reference.length || fmt.unit ? g.line + g.tickGap : 0;
      var Hh = refTop + n * g.row;
      svg.style.height = Hh + 'px';
      var all = values.concat(spec.reference.map(function (r) { return r.value; }));
      var lo = Math.min(0, Math.min.apply(null, all.length ? all : [0])), hi = Math.max(0, Math.max.apply(null, all.length ? all : [1]));
      var catMax = Math.min(W * 0.4, Math.max.apply(null, spec.x.map(function (c) { return measure(c, 'bi-chart__category'); }).concat([0])));
      var posW = 0, negW = 0;
      spec.series.forEach(function (se) { se.values.forEach(function (v) { if (ok(v)) { var w = measure(fmt.text(v), 'bi-chart__value') + g.labelGap; if (v < 0) negW = Math.max(negW, w); else posW = Math.max(posW, w); } }); });
      if (spec.labels !== 'all') posW = negW = 0;
      var left = catMax + g.tickGap * 2 + negW, right = W - posW - g.marker / 2;
      var span = hi - lo || 1;
      var x = function (v) { return left + (v - lo) / span * (right - left); };
      var x0 = x(0);
      var w = Math.max(2, Math.min(g.barMax, (g.row * 0.64 - g.gap * (k - 1)) / k));
      var groupW = k * w + g.gap * (k - 1);
      var rowY = function (i) { return refTop + i * g.row; };
      if (fmt.unit) text(L.grid, 0, Math.round(g.line * 0.5), fmt.unit, 'bi-chart__unit');
      spec.x.forEach(function (c, i) {
        var cy = rowY(i) + g.row / 2;
        var t = text(L.grid, 0, cy, fit(c, 'bi-chart__category', catMax), 'bi-chart__category');
        if (t.textContent !== c) { var title = E('title', {}, t); title.textContent = c; }
        spec.series.forEach(function (se, si) {
          var v = se.values[i];
          if (!ok(v)) return;
          var by = cy - groupW / 2 + si * (w + g.gap), neg = v < 0, xv = x(v);
          var kind = isFc(se, i) ? 'fc' : se.scenario === 'pl' ? 'pl' : '';
          var outline = kind ? 0.75 : 0;
          var p = E('path', { class: 'bi-chart__bar bi-chart__series--' + spec.pointColor(si, i) + (kind ? ' bi-chart__bar--' + kind : ''),
            d: barPath(Math.min(x0, xv) + (neg ? outline : 0), by + outline, Math.abs(xv - x0) - outline, w - outline * 2, g.radius, true, neg) }, L.bars);
          if (kind === 'fc') p.style.fill = 'url(#' + id + '-hatch-' + si + ')';
          if (spec.labels === 'all') text(L.labels, neg ? xv - g.labelGap : xv + g.labelGap, by + w / 2, fmt.text(v), 'bi-chart__value', neg ? 'end' : 'start');
        });
      });
      var xa = Math.round(x0) + 0.5;
      E('line', { x1: xa, x2: xa, y1: refTop, y2: Hh, class: 'bi-chart__axis' }, L.grid);
      legend.hidden = spec.legend === true || spec.legend === false ? !spec.legend : k < 2;
      var geo = { height: Hh, n: n, bars: true, top: refTop, row: g.row, rowY: rowY, x: x, left: left, right: right, W: W };
      drawRefs(geo, g, L, false);
      return geo;
    }

    function drawRefs(geo, g, L, horizontal) {
      spec.reference.forEach(function (r) {
        var label = [r.label, fmt.text(r.value)].filter(Boolean).join(' ');
        if (horizontal) {
          var yy = Math.round(geo.y(r.value)) + 0.5;
          E('line', { x1: geo.left, x2: geo.right, y1: yy, y2: yy, class: 'bi-chart__ref' }, L.refs);
          text(L.refs, geo.right, yy - g.tickGap / 2, label, 'bi-chart__ref-label', 'end', 'auto');
        } else {
          var xx = Math.round(geo.x(r.value)) + 0.5;
          E('line', { x1: xx, x2: xx, y1: geo.top, y2: geo.height, class: 'bi-chart__ref' }, L.refs);
          var lw = measure(label, 'bi-chart__ref-label');
          var anchor = xx + lw / 2 > geo.W ? 'end' : xx - lw / 2 < 0 ? 'start' : 'middle';
          text(L.refs, xx, geo.top - g.tickGap, label, 'bi-chart__ref-label', anchor, 'auto');
        }
      });
    }

    // Annotations: a leader from the point to a short note, above it if there is room.
    function drawNotes(geo, g, L) {
      spec.annotations.forEach(function (a) {
        var i = spec.x.indexOf(String(a.x));
        var se = spec.series[a.series || 0];
        if (i < 0 || !se || !ok(se.values[i])) return;
        var px = geo.x(i), py = geo.y(se.values[i]);
        var gap = geo.isLine ? g.marker / 2 + 2 : 2;
        var up = py - g.leader - g.line > geo.top - g.line / 2;
        var y1 = up ? py - gap : py + gap, y2 = up ? py - g.leader : py + g.leader;
        E('line', { x1: px, x2: px, y1: y1, y2: y2, class: 'bi-chart__leader' }, L.notes);
        if (geo.isLine) E('circle', { cx: px, cy: py, r: g.marker / 2, class: 'bi-chart__dot bi-chart__series--' + se.color }, L.notes);
        var tw = measure(String(a.text), 'bi-chart__note');
        var anchor = px - tw / 2 < geo.left ? 'start' : px + tw / 2 > geo.W ? 'end' : 'middle';
        text(L.notes, anchor === 'start' ? px - g.tickGap : anchor === 'end' ? px + g.tickGap : px, up ? y2 - g.tickGap / 2 : y2 + g.tickGap / 2, String(a.text), 'bi-chart__note', anchor, up ? 'auto' : 'hanging');
      });
    }

    // ---------- hover and keyboard: one tooltip lists every series at that category ----------
    function hide() {
      tip.hidden = true;
      var h = svg.querySelectorAll('.bi-chart__band, .bi-chart__crosshair, .bi-chart__hover-dot');
      Array.prototype.forEach.call(h, function (n) { n.parentNode.removeChild(n); });
    }
    function show(i) {
      var geo = state.geo;
      if (!geo || i < 0 || i >= geo.n) return;
      hide();
      state.active = i;
      var layersHover = state.layers.hover, layersBand = state.layers.band;
      var ax, ay;
      if (geo.bars) {
        E('rect', { x: 0, y: geo.rowY(i), width: geo.W, height: geo.row, class: 'bi-chart__band', rx: 4 }, layersBand);
        ax = geo.right; ay = geo.rowY(i);
      } else if (geo.isLine) {
        ax = geo.x(i); ay = geo.top;
        E('line', { x1: Math.round(ax) + 0.5, x2: Math.round(ax) + 0.5, y1: geo.top, y2: geo.bottom, class: 'bi-chart__crosshair' }, layersHover);
        spec.series.forEach(function (se) {
          if (ok(se.values[i])) E('circle', { cx: ax, cy: geo.y(se.values[i]), r: 4, class: 'bi-chart__dot bi-chart__hover-dot bi-chart__series--' + se.color }, layersHover);
        });
      } else {
        var bw = Math.min(geo.band, geo.groupW + 16);
        E('rect', { x: geo.x(i) - bw / 2, y: geo.top, width: bw, height: geo.bottom - geo.top, class: 'bi-chart__band', rx: 4 }, layersBand);
        ax = geo.x(i) + bw / 2 - 8; ay = geo.top;
      }
      tip.textContent = '';
      H('p', 'bi-tooltip__title', tip, spec.x[i] + (fmt.unit ? ' · ' + fmt.unit : ''));
      var spoken = [];
      spec.series.forEach(function (se) {
        var row = H('div', 'bi-tooltip__row', tip);
        H('span', 'bi-tooltip__key bi-chart__series--' + spec.pointColor(spec.series.indexOf(se), i), row);
        H('span', 'bi-tooltip__value', row, fmt.text(se.values[i]));
        H('span', 'bi-tooltip__name', row, pointName(se, i));
        spoken.push(pointName(se, i) + ' ' + fmt.text(se.values[i]) + (fmt.unit ? NBSP + fmt.unit : ''));
      });
      tip.hidden = false;
      var tw = tip.offsetWidth, off = 12;
      var left = ax + off + tw > geo.W ? ax - off - tw : ax + off;
      if (geo.bars) left = Math.min(geo.W - tw, Math.max(0, geo.right - tw));
      tip.style.transform = 'translate(' + Math.max(0, Math.round(left)) + 'px,' + Math.round(geo.bars ? (ay + geo.row + tip.offsetHeight > geo.height ? ay - tip.offsetHeight - 4 : ay + geo.row) : ay) + 'px)';
      live.textContent = spec.x[i] + ': ' + spoken.join(', ');
    }
    function indexAt(evt) {
      var geo = state.geo, r = svg.getBoundingClientRect();
      var px = evt.clientX - r.left, py = evt.clientY - r.top;
      if (geo.bars) return Math.floor((py - geo.top) / geo.row);
      if (geo.isLine) return geo.n === 1 ? 0 : Math.round((px - geo.left) / ((geo.right - geo.left) / (geo.n - 1)));
      return Math.floor((px - geo.left) / geo.band);
    }
    plot.addEventListener('pointermove', function (e) {
      var i = indexAt(e);
      if (i < 0 || i >= state.geo.n) { hide(); return; }
      if (i !== state.active || tip.hidden) show(i);
    });
    plot.addEventListener('pointerleave', function () { if (document.activeElement !== plot) hide(); });
    plot.addEventListener('focus', function () { show(state.active >= 0 ? state.active : spec.x.length - 1); });
    plot.addEventListener('blur', hide);
    plot.addEventListener('keydown', function (e) {
      var n = spec.x.length, i = state.active < 0 ? n - 1 : state.active;
      var next = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
      if (e.key === 'Escape') { hide(); return; }
      if (next === undefined) return;
      e.preventDefault();
      show(Math.max(0, Math.min(n - 1, next)));
    });

    var ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(function () { if (plot.clientWidth !== state.width) draw(); }) : null;
    if (ro) ro.observe(plot);
    draw();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { draw(); });

    var api = { spec: spec, redraw: draw, destroy: function () { if (ro) ro.disconnect(); host._biChart = null; } };
    host._biChart = api;
    return api;
  }

  function renderAll(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll('[data-chart]'), function (el) {
      var src = el.querySelector('script[type="application/json"]');
      if (!src) return;
      try { render(el, JSON.parse(src.textContent)); }
      catch (err) { if (typeof console !== 'undefined') console.error('BrewedCharts: bad spec in', el, err); }
    });
  }
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { renderAll(); });
    else renderAll();
  }
  return { render: render, renderAll: renderAll, ticks: ticks, niceStep: niceStep, format: numberFormat, describe: function (spec) { var s = normalize(spec); var v = []; s.series.forEach(function (x) { x.values.forEach(function (n) { if (ok(n)) v.push(n); }); }); return describe(s, numberFormat(v, s)); } };
});
