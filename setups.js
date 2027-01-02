/* Small drawings of what each strategy looks for. They are illustrations of the
   idea, not market data. window.setupSvg(kind) returns an SVG string. */
(function () {
  // price: the drawn price path. entry: where the idea gets in. lines: guide lines
  // or curves [points, label, x, y]. box: [x, y, w, h]. bars: extra bars.
  var D = {
    trend:    { price: '6,104 40,72 58,86 96,48 118,66 150,34', tail: '150,34 194,12', entry: [118, 66], lines: [['6,116 60,94 118,70 194,34', 'Average', 146, 72]] },
    short:    { price: '6,16 40,48 58,34 96,72 118,54 150,86', tail: '150,86 194,108', entry: [118, 54], lines: [['6,4 60,26 118,50 194,86', 'Average', 142, 46]] },
    range:    { price: '6,60 28,26 58,96 88,26 120,96', tail: '120,96 158,58', entry: [120, 96], lines: [['6,24 194,24', 'Ceiling', 150, 18], ['6,98 194,98', 'Floor', 160, 114]] },
    breakout: { price: '6,20 26,96 46,36 66,82 86,48 104,68 122,56 136,40', tail: '136,40 194,8', entry: [136, 40], lines: [['6,8 136,48', '', 0, 0], ['6,110 136,66', 'Squeeze', 62, 112]] },
    wide:     { price: '6,60 24,12 44,106 66,20 90,100 116,14 142,104', tail: '142,104 194,40', lines: [['6,60 194,60', 'Trade smaller', 104, 118]] },
    tight:    { price: '6,60 20,44 36,76 52,44 68,76 84,44 100,76', tail: '100,76 130,46', entry: [100, 76], lines: [['6,42 194,42', '', 0, 0], ['6,78 194,78', 'Small targets', 118, 96]] },
    volume:   { price: '6,70 34,60 58,68 84,52 108,44', tail: '108,44 194,12', entry: [108, 44], lines: [], bars: [[14, 10], [34, 14], [54, 9], [74, 18], [94, 36], [114, 30]] },
    opening:  { price: '6,60 16,40 30,78 44,42 58,70 78,38', tail: '78,38 130,20 194,10', entry: [78, 38], lines: [], box: [6, 40, 52, 38, 'First 15 min'] },
    profile:  { price: '40,40 70,58 96,92', tail: '96,92 134,62 194,54', entry: [96, 92], lines: [['30,58 194,58', 'Busiest price', 112, 50]], side: [8, 14, 24, 34, 28, 16, 9] },
    retest:   { price: '6,92 34,54 56,78 88,24 116,50', tail: '116,50 194,10', entry: [116, 50], lines: [['6,52 194,52', 'Old ceiling, now a floor', 58, 108]] },
    fib:      { price: '6,108 86,14 124,70', tail: '124,70 194,18', entry: [124, 70], lines: [['60,50 194,50', '38%', 170, 46], ['60,61 194,61', '50%', 170, 72], ['60,72 194,72', '62%', 170, 88]] },
    diverge:  { price: '6,20 40,56 62,36 104,68', tail: '104,68 194,22', entry: [104, 68], lines: [['40,60 104,72', '', 0, 0], ['40,108 104,92', 'Buying picks up', 112, 100]] },
    vwap:     { price: '6,84 34,46 60,62 88,34 112,56', tail: '112,56 194,16', entry: [112, 56], lines: [['6,76 60,68 112,58 194,42', 'VWAP', 160, 64]] }
  };
  window.setupSvg = function (kind) {
    var d = D[kind] || D.trend, o = '';
    if (d.box) o += '<rect class="su-box" x="' + d.box[0] + '" y="' + d.box[1] + '" width="' + d.box[2] + '" height="' + d.box[3] + '"/><text x="' + d.box[0] + '" y="' + (d.box[1] + d.box[3] + 15) + '">' + d.box[4] + '</text>';
    (d.side || []).forEach(function (w, i) { o += '<rect class="su-bar" x="0" y="' + (18 + i * 13) + '" width="' + w + '" height="10"/>'; });
    (d.bars || []).forEach(function (b) { o += '<rect class="su-bar" x="' + (b[0] - 7) + '" y="' + (118 - b[1]) + '" width="14" height="' + b[1] + '"/>'; });
    d.lines.forEach(function (l) { o += '<polyline class="su-guide" points="' + l[0] + '"/>' + (l[1] ? '<text x="' + l[2] + '" y="' + l[3] + '">' + l[1] + '</text>' : ''); });
    o += '<polyline class="su-price" points="' + d.price + '"/><polyline class="su-tail" points="' + d.tail + '"/>';
    if (d.entry) o += '<circle class="su-entry" cx="' + d.entry[0] + '" cy="' + d.entry[1] + '" r="5"/>';
    return '<svg class="su" viewBox="0 0 200 122" aria-hidden="true">' + o + '</svg>';
  };
  // The same idea drawn as candles, with the trade it would take in green
  window.setupCandles = function (kind) {
    var d = D[kind] || D.trend, pts = (d.price + ' ' + d.tail).split(' ').map(function (p) { return p.split(',').map(Number); }), x0 = pts[0][0], x1 = pts[pts.length - 1][0], n = Math.round((x1 - x0) / 10), w = (x1 - x0) / n, o = '';
    function y(x) { for (var i = 1; i < pts.length; i++) if (x <= pts[i][0]) { var a = pts[i - 1], b = pts[i], f = (x - a[0]) / (b[0] - a[0] || 1); return a[1] + (b[1] - a[1]) * f; } return pts[pts.length - 1][1]; }
    if (d.box) o += '<rect class="su-box" x="' + d.box[0] + '" y="' + d.box[1] + '" width="' + d.box[2] + '" height="' + d.box[3] + '"/>';
    d.lines.forEach(function (l) { o += '<polyline class="su-guide" points="' + l[0] + '"/>'; });
    if (d.entry) { var end = pts[pts.length - 1]; o += '<rect class="su-win" x="' + d.entry[0] + '" y="' + Math.min(end[1], d.entry[1]) + '" width="' + (end[0] - d.entry[0]) + '" height="' + Math.abs(d.entry[1] - end[1]) + '"/>'; }
    for (var i = 0; i < n; i++) {
      var a = y(x0 + i * w), b = y(x0 + (i + 1) * w), up = b <= a, c = up ? 'su-up' : 'su-dn', cx = x0 + (i + .5) * w, hi = Math.min(a, b), h = Math.max(3, Math.abs(a - b));
      o += '<path class="' + c + '" d="M' + cx.toFixed(1) + ' ' + (hi - 2 - i * 7 % 5).toFixed(1) + 'V' + (hi + h + 2 + i * 5 % 6).toFixed(1) + '"/><rect class="' + c + '" x="' + (cx - w * .33).toFixed(1) + '" y="' + hi.toFixed(1) + '" width="' + (w * .66).toFixed(1) + '" height="' + h.toFixed(1) + '"/>';
    }
    if (d.entry) o += '<circle class="su-entry" cx="' + d.entry[0] + '" cy="' + d.entry[1] + '" r="5"/>';
    return '<svg class="su" viewBox="0 0 200 122" aria-hidden="true">' + o + '</svg>';
  };
})();
