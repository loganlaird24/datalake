/* Brewed Insights tables: column formatting, sorting, inline bars, phone labels and scroll fades
   for .bi-table. Load after numbers.js (it formats columns with BrewedNumbers.column).

   <div class="bi-table-wrap">
     <table class="bi-table bi-table--sortable">
       <caption><span class="bi-table__title">Arabica led on volume</span>
                <span class="bi-table__subtitle">Exports, 2026 year to date</span></caption>
       <thead><tr>
         <th scope="col">Origin</th>
         <th scope="col" data-format data-unit="t" data-bars>Volume</th>          → header gets "k t"
         <th scope="col" data-format="change" data-better="up" data-bars>vs PY</th> → +4.3 style, % in header
       </tr></thead>
       <tbody><tr><th scope="row">Brazil</th><td data-value="1243000"></td><td data-value="0.043"></td></tr></tbody>
     </table>
   </div>

   Header attributes (on the column's <th>):
     data-format             format the column's data-value cells: one scale, one number of decimals
       ="percent"            values are fractions; the header says %
       ="change"             a percent change: signed, the header says %
     data-scale, data-decimals, data-signed   override the column's choices (see numbers.js column())
     data-unit="USD"         said once in the header, after the scale ("k USD")
     data-bars               inline bars scaled to the column's largest value
       with data-better="up|down" on a change column, the bars turn green or red; a cell's own
       data-better wins, for rows where falling is good (costs)
     data-sort="none"        leaves a column out of .bi-table--sortable
   Cells: data-value is the raw number (also what sorting uses); data-sort overrides the sort key.
   Rows in <tfoot> (totals) are formatted with their column but never sorted or barred. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BrewedTables = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  var each = function (list, fn) { Array.prototype.forEach.call(list, fn); };
  var num = function (s) {
    if (s === undefined || s === null) return NaN;
    var t = String(s).replace(/[\s, ]/g, '').replace('−', '-').replace(/^\+/, '');
    return t === '' || t === '–' ? NaN : Number(t);
  };

  // column index of each cell, counting colspans
  function cellsByColumn(row) {
    var out = [], i = 0;
    each(row.cells, function (c) { out[i] = c; i += c.colSpan || 1; });
    return out;
  }
  function headerRow(table) { return table.tHead && table.tHead.rows[table.tHead.rows.length - 1]; }
  function bodyRows(table) {
    var rows = [];
    each(table.tBodies, function (b) { each(b.rows, function (r) { rows.push(r); }); });
    return rows;
  }
  function footRows(table) { return table.tFoot ? Array.prototype.slice.call(table.tFoot.rows) : []; }

  var sprite = function () {
    var use = typeof document !== 'undefined' && document.querySelector('use[href*="icons.svg#"]');
    return use ? use.getAttribute('href').split('#')[0] : '/design-system/dist/icons.svg';
  };
  var icon = function (name) {
    return '<svg class="bi-icon bi-icon--sm" aria-hidden="true"><use href="' + sprite() + '#' + name + '"></use></svg>';
  };

  function formatColumns(table) {
    var N = typeof BrewedNumbers !== 'undefined' ? BrewedNumbers : null;
    var head = headerRow(table);
    if (!head || !N) return;
    cellsByColumn(head).forEach(function (th, col) {
      if (!th || th.dataset.format === undefined || th.dataset.formatted) return;
      var kind = th.dataset.format;
      var rows = bodyRows(table).concat(footRows(table));
      var cells = rows.map(function (r) { return cellsByColumn(r)[col]; }).filter(function (c) { return c && c.dataset.value !== undefined; });
      var o = { percent: kind === 'percent' || kind === 'change', signed: kind === 'change' || th.dataset.signed !== undefined };
      if (th.dataset.scale) o.scale = th.dataset.scale;
      if (th.dataset.decimals) o.decimals = Number(th.dataset.decimals);
      var out = N.column(cells.map(function (c) { return c.dataset.value === '' ? null : Number(c.dataset.value); }), o);
      cells.forEach(function (c, i) { c.textContent = out.values[i]; c.classList.add('bi-table__num'); });
      th.classList.add('bi-table__num');
      var unit = [out.scale, th.dataset.unit].filter(Boolean).join('\u00A0');
      if (unit) th.insertAdjacentHTML('beforeend', '<span class="bi-table__unit">' + unit + '</span>');
      th.dataset.formatted = '';
    });
  }

  function addBars(table) {
    var head = headerRow(table);
    if (!head) return;
    cellsByColumn(head).forEach(function (th, col) {
      if (!th || th.dataset.bars === undefined || th.dataset.barred) return;
      var cells = bodyRows(table).map(function (r) { return cellsByColumn(r)[col]; }).filter(Boolean);
      var vals = cells.map(function (c) { return num(c.dataset.value !== undefined ? c.dataset.value : c.textContent); });
      var max = Math.max.apply(null, vals.map(function (v) { return isNaN(v) ? 0 : Math.abs(v); }));
      var better = th.dataset.better;
      cells.forEach(function (c, i) {
        if (isNaN(vals[i]) || !max) return;
        var b = c.dataset.better || better;   // a row can override: costs are better when they fall
        var tone = !b || b === 'none' || vals[i] === 0 ? '' : (vals[i] > 0) === (b === 'up') ? ' bi-table__bar--good' : ' bi-table__bar--bad';
        c.insertAdjacentHTML('beforeend', '<span class="bi-table__bar' + tone + '" style="--_v:' + (Math.abs(vals[i]) / max).toFixed(3) + '" aria-hidden="true"></span>');
      });
      th.dataset.barred = '';
    });
  }

  function stackLabels(table) {
    if (!table.classList.contains('bi-table--stack')) return;
    var head = headerRow(table);
    if (!head) return;
    var labels = cellsByColumn(head).map(function (th) {
      if (!th) return '';
      var copy = th.cloneNode(true);
      each(copy.querySelectorAll('.bi-table__unit, svg'), function (n) { n.remove(); });
      return copy.textContent.trim();
    });
    bodyRows(table).concat(footRows(table)).forEach(function (r) {
      cellsByColumn(r).forEach(function (c, col) { if (c && !c.dataset.label && labels[col]) c.dataset.label = labels[col]; });
    });
  }

  function sortKey(cell) {
    if (!cell) return '';
    if (cell.dataset.sort !== undefined) return cell.dataset.sort;
    if (cell.dataset.value !== undefined) return cell.dataset.value;
    return cell.textContent.trim();
  }

  /* sort(table, columnIndex, 'ascending' | 'descending'): reorders each tbody's rows. Numbers sort
     as numbers, empty cells last, ties keep their order. */
  function sort(table, col, direction) {
    var head = headerRow(table);
    var rows = bodyRows(table);
    var keys = rows.map(function (r) { return sortKey(cellsByColumn(r)[col]); });
    var numeric = keys.every(function (k) { return k === '' || k === '–' || !isNaN(num(k)); });
    var dir = direction === 'ascending' ? 1 : -1;
    var order = rows.map(function (r, i) { return i; }).sort(function (a, b) {
      var x = keys[a], y = keys[b];
      if (numeric) {
        x = num(x); y = num(y);
        if (isNaN(x) || isNaN(y)) return isNaN(x) === isNaN(y) ? a - b : isNaN(x) ? 1 : -1;
        return x === y ? a - b : (x - y) * dir;
      }
      var c = String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' });
      return c === 0 ? a - b : c * dir;
    });
    order.forEach(function (i) { rows[i].parentNode.appendChild(rows[i]); });
    cellsByColumn(head).forEach(function (th, i) {
      if (!th) return;
      var btn = th.querySelector('.bi-table__sort');
      if (i === col) th.setAttribute('aria-sort', direction); else th.removeAttribute('aria-sort');
      if (btn) btn.querySelector('svg').outerHTML = icon(i === col ? (direction === 'ascending' ? 'caret-up' : 'caret-down') : 'caret-up-down');
    });
  }

  function makeSortable(table) {
    if (!table.classList.contains('bi-table--sortable') || table.dataset.sortable !== undefined) return;
    // grouped tables (group headings, subtotals) can't be re-sorted without breaking the groups
    if (table.querySelector('tbody .bi-table__group, tbody .bi-table__subtotal, tbody .bi-table__total')) return;
    var head = headerRow(table);
    if (!head) return;
    table.dataset.sortable = '';
    cellsByColumn(head).forEach(function (th, col) {
      if (!th || th.dataset.sort === 'none') return;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bi-table__sort';
      each(Array.prototype.slice.call(th.childNodes), function (n) {
        if (!(n.classList && n.classList.contains('bi-table__unit'))) btn.appendChild(n);
      });
      btn.insertAdjacentHTML('beforeend', icon('caret-up-down'));
      th.insertBefore(btn, th.firstChild);
      btn.addEventListener('click', function () {
        var now = th.getAttribute('aria-sort');
        var numeric = th.classList.contains('bi-table__num');
        // numbers start largest first, words start A to Z; a second click flips it
        var next = now ? (now === 'ascending' ? 'descending' : 'ascending') : numeric ? 'descending' : 'ascending';
        sort(table, col, next);
      });
    });
  }

  function watchScroll(wrap) {
    if (wrap.dataset.watched !== undefined) return;
    wrap.dataset.watched = '';
    var table = wrap.querySelector('.bi-table');
    var title = table && (table.querySelector('caption .bi-table__title') || table.querySelector('caption'));
    var update = function () {
      var over = wrap.scrollWidth - wrap.clientWidth > 1;
      var start = over && wrap.scrollLeft > 1;
      var end = over && wrap.scrollLeft < wrap.scrollWidth - wrap.clientWidth - 1;
      var more = start && end ? 'both' : start ? 'start' : end ? 'end' : '';
      if (more) wrap.dataset.more = more; else delete wrap.dataset.more;
      // a box that scrolls must be reachable by keyboard, and named
      if (over && !wrap.hasAttribute('tabindex')) {
        wrap.tabIndex = 0;
        wrap.dataset.focusAdded = '';
        if (!wrap.hasAttribute('role')) wrap.setAttribute('role', 'region');
        if (!wrap.hasAttribute('aria-label') && !wrap.hasAttribute('aria-labelledby') && title) wrap.setAttribute('aria-label', title.textContent.trim() + ' (scrolls sideways)');
      } else if (!over && wrap.dataset.focusAdded !== undefined) {
        wrap.removeAttribute('tabindex');
        delete wrap.dataset.focusAdded;
      }
    };
    wrap.addEventListener('scroll', update, { passive: true });
    if (typeof ResizeObserver !== 'undefined') new ResizeObserver(update).observe(wrap);
    update();
  }

  function render(root) {
    root = root || document;
    each(root.querySelectorAll('table.bi-table'), function (t) {
      formatColumns(t);
      addBars(t);
      stackLabels(t);
      makeSortable(t);
    });
    each(root.querySelectorAll('.bi-table-wrap'), watchScroll);
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { render(); });
    else render();
  }

  return { render: render, sort: sort };
});
