/* Daytime dashboard (8:00am - 6:30pm). Plain ES5, XMLHttpRequest, no flexbox, so it runs on older iPads.
   Emoji are limited to the original 2010 set so they show on iOS 6. */
(function () {
  var HOME = { lat: -31.920, lon: 115.835 };
  var AIRPORT = { brg: 100, km: 12.6 };            // Perth Airport from Mount Hawthorn
  var DATA_URLS = ["data/", "https://raw.githubusercontent.com/dsampsonlawyer-collab/Wakeuphelper/data/"];
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August",
                "September", "October", "November", "December"];

  var weather = null, planes = null, built = false, L = null;

  function $(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12); }
  function parseYmd(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function daysBetween(a, b) { return Math.round((addDays(b, 0) - addDays(a, 0)) / 86400000); }
  function fmtTime(d) {
    var h = d.getHours(), m = d.getMinutes(), ap = h >= 12 ? "pm" : "am";
    h = h % 12; if (h === 0) h = 12;
    return h + ":" + pad2(m) + " " + ap;
  }
  function dayOfYear(d) { return daysBetween(new Date(d.getFullYear(), 0, 1), d); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function emo(e) { return '<span class="emo">' + e + '</span>'; }
  function title(t) { return '<div class="ct">✦ ' + t + ' ✦</div>'; }

  function getJSON(name, ok, i) {
    i = i || 0;
    if (i >= DATA_URLS.length) return;
    try {
      var x = new XMLHttpRequest();
      x.open("GET", DATA_URLS[i] + name + "?t=" + new Date().getTime(), true);
      x.onreadystatechange = function () {
        if (x.readyState !== 4) return;
        var d = null;
        if (x.status === 200) { try { d = JSON.parse(x.responseText); } catch (e) { d = null; } }
        if (d) ok(d); else getJSON(name, ok, i + 1);
      };
      x.send();
    } catch (e) { getJSON(name, ok, i + 1); }
  }

  /* ---------------------------------------------------------------- school status & countdowns */
  function schoolStatus(d) {
    var key = ymd(d), dow = d.getDay();
    if (PUBLIC_HOLIDAYS[key]) return { icon: "🎉", text: "Public holiday", sub: PUBLIC_HOLIDAYS[key], kind: "holiday" };
    if (dow === 0 || dow === 6) return { icon: "🎈", text: "Weekend", sub: "No school today!", kind: "weekend" };
    for (var i = 0; i < SCHOOL_TERMS.length; i++) {
      var t = SCHOOL_TERMS[i];
      if (key >= t[0] && key <= t[1]) {
        var start = parseYmd(t[0]);
        var monday = addDays(start, -((start.getDay() + 6) % 7));
        var week = Math.floor(daysBetween(monday, d) / 7) + 1;
        return { icon: "🎒", text: "School day", sub: "Term " + t[2] + " · Week " + week, kind: "school" };
      }
    }
    var first = SCHOOL_TERMS[0][0], last = SCHOOL_TERMS[SCHOOL_TERMS.length - 1][1];
    if (key >= first && key <= last) return { icon: "☀️", text: "School holidays", sub: "No school today!", kind: "hols" };
    return { icon: "📅", text: DAYS[dow], sub: "", kind: "unknown" };
  }
  function tomorrowLine(d) {
    var t = addDays(d, 1), s = schoolStatus(t), label = "Tomorrow: ";
    if (s.kind === "school") return label + "school 🎒";
    if (s.kind === "holiday") return label + s.sub + " 🎉";
    if (s.kind === "weekend") return label + "weekend 🎈";
    if (s.kind === "hols") return label + "holidays ☀️";
    return "";
  }
  function countdowns(d) {
    var key = ymd(d), ev = [], i;
    for (var k in PUBLIC_HOLIDAYS) {
      if (PUBLIC_HOLIDAYS.hasOwnProperty(k) && k > key && PUBLIC_HOLIDAYS[k].indexOf("Christmas") < 0 && PUBLIC_HOLIDAYS[k].indexOf("Boxing") < 0) {
        ev.push({ d: parseYmd(k), icon: "🎉", text: PUBLIC_HOLIDAYS[k] });
      }
    }
    for (i = 0; i < SCHOOL_TERMS.length; i++) {
      var t = SCHOOL_TERMS[i];
      if (t[0] > key) ev.push({ d: parseYmd(t[0]), icon: "🎒", text: "Back to school" });
      var hs = addDays(parseYmd(t[1]), 1);
      if (ymd(hs) > key) ev.push({ d: hs, icon: "☀️", text: "Holidays" });
    }
    ev.sort(function (a, b) { return a.d - b.d; });
    // Countdown to a special day (24 December), shown all year round
    var eve = new Date(d.getFullYear(), 11, 24, 12), out = [], seen = {};
    if (ymd(eve) < key) eve = new Date(d.getFullYear() + 1, 11, 24, 12);
    var ne = daysBetween(d, eve);
    out.push('<span class="chip special">' + emo("🎁") + (ne === 0 ? ' It\'s the special day! ' + emo("🎉") :
      ' <b>' + ne + '</b> day' + (ne === 1 ? '' : 's') + ' until the special day ' + emo("✨")) + '</span>');
    for (i = 0; i < ev.length && out.length < 2; i++) {
      var n = daysBetween(d, ev[i].d);
      if (n < 1 || n > 70 || seen[ev[i].text]) continue;
      seen[ev[i].text] = 1;
      out.push('<span class="chip">' + emo(ev[i].icon) + ' ' + esc(ev[i].text) + ' in <b>' + n + '</b> sleep' + (n === 1 ? '' : 's') + '</span>');
    }
    return out.join(' ');
  }

  /* ---------------------------------------------------------------- sun & moon */
  function sunTimes(date, lat, lng) {
    var rad = Math.PI / 180, dayMs = 86400000, J1970 = 2440588, J2000 = 2451545;
    var noon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
    var lw = rad * -lng, phi = rad * lat;
    var d = noon.valueOf() / dayMs - 0.5 + J1970 - J2000;
    var n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
    var ds = 0.0009 + lw / (2 * Math.PI) + n;
    var M = rad * (357.5291 + 0.98560028 * ds);
    var C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
    var Lg = M + C + rad * 102.9372 + Math.PI;
    var dec = Math.asin(Math.sin(rad * 23.4397) * Math.sin(Lg));
    var Jnoon = J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * Lg);
    var w = Math.acos((Math.sin(rad * -0.833) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));
    var a = 0.0009 + (w + lw) / (2 * Math.PI) + n;
    var Jset = J2000 + a + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * Lg);
    var Jrise = Jnoon - (Jset - Jnoon);
    function fromJ(j) { return new Date((j + 0.5 - J1970) * dayMs); }
    return { rise: fromJ(Jrise), set: fromJ(Jset) };
  }
  function moonInfo(date) {
    var syn = 29.530588853, ref = Date.UTC(2000, 0, 6, 18, 14) / 86400000;
    var age = ((date.getTime() / 86400000 - ref) % syn + syn) % syn, p = age / syn;
    var names = [[1.85, "New moon"], [5.54, "Waxing crescent"], [9.23, "First quarter"], [12.92, "Waxing gibbous"],
                 [16.61, "Full moon"], [20.30, "Waning gibbous"], [23.99, "Last quarter"], [27.68, "Waning crescent"], [99, "New moon"]];
    var name = "";
    for (var i = 0; i < names.length; i++) if (age < names[i][0]) { name = names[i][1]; break; }
    return { p: p, name: name, lit: Math.round((1 - Math.cos(2 * Math.PI * p)) / 2 * 100),
             toFull: Math.round(p < 0.5 ? (0.5 - p) * syn : (1.5 - p) * syn) };
  }
  function moonSVG(p, size) {
    // Seen from the Southern Hemisphere: a waxing moon is lit on the left.
    var R = 40, waning = p > 0.5, q = waning ? 1 - p : p;
    var c = Math.cos(2 * Math.PI * q), rx = Math.abs(c) * R, sweep = c > 0 ? 0 : 1;
    var path = "M0," + (-R) + " A" + R + "," + R + " 0 0,1 0," + R + " A" + rx.toFixed(2) + "," + R + " 0 0," + sweep + " 0," + (-R) + " Z";
    return '<svg width="' + size + '" height="' + size + '" viewBox="-50 -50 100 100">' +
      '<circle r="47" fill="#fff4c2" opacity=".25"/><circle r="' + R + '" fill="#4a3f5c"/>' +
      '<path d="' + path + '" fill="#fff1b8"' + (!waning ? ' transform="scale(-1,1)"' : '') + '/>' +
      '<circle r="' + R + '" fill="none" stroke="#e8d9a8" stroke-width="1.5"/></svg>';
  }
  function sunArcSVG(rise, set, now, W, maxH) {
    var H = Math.round(Math.min(W * 0.36, maxH || 999)), m = 14, base = H - 6, rx = (W - 2 * m) / 2, ry = H - 20, cx = W / 2;
    var t = (now - rise) / (set - rise), up = t >= 0 && t <= 1;
    t = Math.max(0, Math.min(1, t));
    var sx = cx - rx * Math.cos(Math.PI * t), sy = base - ry * Math.sin(Math.PI * t);
    var s = '<svg width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' +
      '<line x1="4" y1="' + base + '" x2="' + (W - 4) + '" y2="' + base + '" stroke="#b9a07a" stroke-width="2"/>' +
      '<path d="M' + m + ',' + base + ' A' + rx + ',' + ry + ' 0 0,1 ' + (W - m) + ',' + base + '" fill="none" stroke="#e0b44c" stroke-width="2.5" stroke-dasharray="5,5"/>';
    if (up) {
      // filled path travelled so far
      s += '<path d="M' + m + ',' + base + ' A' + rx + ',' + ry + ' 0 0,1 ' + sx.toFixed(1) + ',' + sy.toFixed(1) + '" fill="none" stroke="#f0a020" stroke-width="4"/>';
    }
    s += '<circle cx="' + sx.toFixed(1) + '" cy="' + sy.toFixed(1) + '" r="16" fill="#ffe680" opacity="' + (up ? .5 : .15) + '"/>' +
      '<circle cx="' + sx.toFixed(1) + '" cy="' + sy.toFixed(1) + '" r="10" fill="' + (up ? '#ffc21a' : '#c9b48a') + '" stroke="#e08a00" stroke-width="1.5"/></svg>';
    return s;
  }

  /* ---------------------------------------------------------------- weather helpers */
  function wmo(code) {
    if (code === 0) return ["☀️", "Sunny"];
    if (code === 1) return ["☀️", "Mostly sunny"];
    if (code === 2) return ["⛅", "Partly cloudy"];
    if (code === 3) return ["☁️", "Cloudy"];
    if (code === 45 || code === 48) return ["🌁", "Foggy"];
    if (code >= 51 && code <= 57) return ["☔", "Drizzle"];
    if (code >= 61 && code <= 67) return ["☔", "Rain"];
    if (code >= 71 && code <= 77) return ["❄️", "Snow"];
    if (code >= 80 && code <= 82) return ["☔", "Showers"];
    if (code >= 95) return ["⚡", "Storms"];
    return ["⛅", ""];
  }
  var DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  function dirShort(deg) { return DIRS[Math.floor(((deg % 360) + 22.5) / 45) % 8]; }
  function uvWord(uv) {
    if (uv >= 11) return "Extreme"; if (uv >= 8) return "Very high"; if (uv >= 6) return "High";
    if (uv >= 3) return "Moderate"; return "Low";
  }
  function arrowSVG(deg, size) {
    // arrow points the way the wind is blowing TO
    return '<svg width="' + size + '" height="' + size + '" viewBox="-10 -10 20 20" style="vertical-align:middle">' +
      '<g transform="rotate(' + ((deg + 180) % 360) + ')"><path d="M0,-8 L5,0 L1.6,0 L1.6,8 L-1.6,8 L-1.6,0 L-5,0Z" fill="#4a7aa0"/></g></svg>';
  }
  function tempColour(t) {
    if (t >= 35) return "#d9480f"; if (t >= 30) return "#f76707"; if (t >= 25) return "#f59f00";
    if (t >= 20) return "#94b33d"; if (t >= 15) return "#4dabf7"; return "#4263eb";
  }

  /* ---------------------------------------------------------------- fun fact picture */
  var FACT_ICONS = [
    ["octopus", "🐙"], ["venus", "🌍"], ["mars", "🌍"], ["saturn", "🌌"], ["neptune", "🌌"], ["honey", "🍯"],
    ["wombat", "🐾"], ["flamingo", "🐦"], ["shark", "🐟"], ["koala", "🐨"], ["butterfl", "🌸"], ["eiffel", "🗼"],
    ["banana", "🍌"], ["whale", "🐳"], ["sloth", "🐒"], ["rottnest", "🌴"], ["quokka", "🌴"], ["kangaroo", "🐾"],
    ["blink", "👀"], ["moon", "🌙"], ["stars", "🌟"], ["penguin", "🐧"], ["cows", "🐄"], ["lightning", "⚡"],
    ["hummingbird", "🐦"], ["polar bear", "🐻"], ["sea star", "⭐"], ["giraffe", "🐾"], ["bones", "👶"],
    ["dolphin", "🐬"], ["crocodile", "🐊"], ["cloud", "☁️"], ["elephant", "🐘"], ["reef", "🐠"],
    ["western australia", "🌏"], ["platypus", "🐾"], ["snail", "🐌"], ["diamond", "💎"], ["bee", "🐝"],
    ["frog", "🐸"], ["fingerprint", "👆"], ["owl", "🐦"], ["sound", "🎵"], ["jellyfish", "🌊"],
    ["gold coin", "💰"], ["swan", "🐦"], ["numbat", "🐜"], ["heart", "💓"], ["sun", "☀️"],
    ["chameleon", "🌈"], ["cat ", "🐱"], ["tittle", "✏️"], ["light from", "💡"], ["seahorse", "🐠"],
    ["goldfish", "🐟"], ["rainbow", "🌈"], ["tree", "🌳"], ["spider", "🐞"]
  ];
  function factIcon(f) {
    var lf = f.toLowerCase();
    for (var i = 0; i < FACT_ICONS.length; i++) if (lf.indexOf(FACT_ICONS[i][0]) >= 0) return FACT_ICONS[i][1];
    return "💡";
  }

  /* ---------------------------------------------------------------- gem picture */
  function gemSVG(g, size) {
    var c = g.c, id = "g" + Math.floor(Math.random() * 1e6), s = "";
    var defs = '<defs><linearGradient id="' + id + 'l" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="' + c[0] + '"/><stop offset=".55" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[2] + '"/></linearGradient>' +
      '<radialGradient id="' + id + 'r" cx=".35" cy=".3" r=".8">' +
      '<stop offset="0" stop-color="' + c[0] + '"/><stop offset=".5" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[2] + '"/></radialGradient></defs>';
    var stroke = ' stroke="' + c[2] + '" stroke-width="1.6" stroke-linejoin="round"';
    var sparkle = '<path d="M34,22 l2,6 6,2 -6,2 -2,6 -2,-6 -6,-2 6,-2z" fill="#fff" opacity=".9"/>';
    if (g.shape === "cut") {
      s = '<polygon points="18,36 34,18 66,18 82,36 50,88" fill="url(#' + id + 'l)"' + stroke + '/>' +
        '<polygon points="34,18 66,18 58,36 42,36" fill="#fff" opacity=".3"/>' +
        '<polygon points="18,36 34,18 42,36" fill="#fff" opacity=".15"/>' +
        '<polygon points="82,36 66,18 58,36" fill="#000" opacity=".12"/>' +
        '<polygon points="18,36 42,36 50,88" fill="#fff" opacity=".1"/>' +
        '<polygon points="42,36 58,36 50,88" fill="#fff" opacity=".22"/>' +
        '<polygon points="58,36 82,36 50,88" fill="#000" opacity=".2"/>' +
        '<polyline points="18,36 82,36" fill="none"' + stroke + '/>' + sparkle;
    } else if (g.shape === "step") {
      s = '<polygon points="30,16 70,16 84,30 84,72 70,86 30,86 16,72 16,30" fill="url(#' + id + 'l)"' + stroke + '/>' +
        '<polygon points="38,28 62,28 72,38 72,64 62,74 38,74 28,64 28,38" fill="#fff" opacity=".18"' + stroke + '/>' +
        '<polygon points="44,38 56,38 62,44 62,58 56,64 44,64 38,58 38,44" fill="#fff" opacity=".2"/>' +
        '<path d="M30,16 L38,28 M70,16 L62,28 M84,30 L72,38 M84,72 L72,64 M70,86 L62,74 M30,86 L38,74 M16,72 L28,64 M16,30 L28,38" fill="none"' + stroke + '/>' + sparkle;
    } else if (g.shape === "crystal") {
      s = '<polygon points="34,90 34,40 50,10 66,40 66,90" fill="url(#' + id + 'l)"' + stroke + '/>' +
        '<polygon points="34,40 50,10 50,90 34,90" fill="#fff" opacity=".22"/>' +
        '<polygon points="50,10 66,40 66,90 50,90" fill="#000" opacity=".12"/>' +
        '<path d="M34,40 L50,48 L66,40 M50,48 L50,90" fill="none"' + stroke + '/>' + sparkle;
    } else if (g.shape === "pearl") {
      s = '<circle cx="50" cy="52" r="34" fill="url(#' + id + 'r)"' + stroke + '/>' +
        '<ellipse cx="38" cy="38" rx="12" ry="8" fill="#fff" opacity=".85"/>' +
        '<circle cx="62" cy="66" r="10" fill="#f6d9e6" opacity=".35"/>';
    } else {
      s = '<ellipse cx="50" cy="54" rx="36" ry="30" fill="url(#' + id + 'r)"' + stroke + '/>';
      var i;
      if (g.shape === "opal") {
        var cols = ["#ff6b9a", "#4fd1ff", "#7dffb0", "#ffe14d", "#b37dff", "#ff9f40"];
        for (i = 0; i < 16; i++) {
          var a = i * 2.39, r = 8 + (i * 7) % 22;
          s += '<circle cx="' + (50 + Math.cos(a) * r).toFixed(1) + '" cy="' + (54 + Math.sin(a) * r * 0.8).toFixed(1) +
            '" r="' + (3 + i % 4) + '" fill="' + cols[i % cols.length] + '" opacity=".55"/>';
        }
      }
      if (g.flecks) {
        for (i = 0; i < 10; i++) {
          var b = i * 2.1, rr = 6 + (i * 11) % 24;
          s += '<circle cx="' + (50 + Math.cos(b) * rr).toFixed(1) + '" cy="' + (54 + Math.sin(b) * rr * 0.75).toFixed(1) + '" r="1.6" fill="' + g.flecks + '"/>';
        }
      }
      if (g.bands) {
        for (i = 0; i < 4; i++) {
          s += '<ellipse cx="50" cy="54" rx="' + (30 - i * 7) + '" ry="' + (24 - i * 6) + '" fill="none" stroke="' + c[i % 2 ? 0 : 2] + '" stroke-width="2.5" opacity=".45"/>';
        }
      }
      s += '<ellipse cx="38" cy="40" rx="13" ry="7" fill="#fff" opacity=".6"/>';
    }
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 100 100">' + defs + s + '</svg>';
  }

  /* ---------------------------------------------------------------- planes radar */
  var PLANE_PATH = "M0,-8 L1.6,-2.5 L8,1.2 L8,3 L1.6,1.2 L1.1,5.5 L3.2,7 L3.2,8.2 L0,7.2 L-3.2,8.2 L-3.2,7 L-1.1,5.5 L-1.6,1.2 L-8,3 L-8,1.2 L-1.6,-2.5Z";
  function statusColour(s) { return s === "overhead" ? "#d6336c" : (s === "coming" ? "#2b8a3e" : "#8a5a3c"); }
  function radarSVG(list, S) {
    var R = S / 2 - 6, maxKm = 28, k = R / maxKm, c = S / 2, s, i;
    function rad(km) { return Math.sqrt(Math.max(0, km) / maxKm) * R; }
    function xy(brg, km) { var a = brg * Math.PI / 180, r = rad(km); return [c + Math.sin(a) * r, c - Math.cos(a) * r]; }
    s = '<svg width="' + S + '" height="' + S + '" viewBox="0 0 ' + S + ' ' + S + '">' +
      '<circle cx="' + c + '" cy="' + c + '" r="' + R + '" fill="#e9f3e3" stroke="#c9b48a" stroke-width="2"/>';
    var rings = [2, 10, 25];
    for (i = 0; i < rings.length; i++) {
      s += '<circle cx="' + c + '" cy="' + c + '" r="' + rad(rings[i]).toFixed(1) + '" fill="none" stroke="#c9b48a" stroke-width="1" stroke-dasharray="3,4"/>' +
        '<text x="' + (c + 3) + '" y="' + (c - rad(rings[i]) + 11).toFixed(1) + '" font-size="9" fill="#a08660">' + rings[i] + ' km</text>';
    }
    s += '<text x="' + c + '" y="14" font-size="12" font-weight="bold" fill="#7a4a2a" text-anchor="middle">N</text>';
    // airport
    var ap = xy(AIRPORT.brg, AIRPORT.km);
    s += '<g transform="translate(' + ap[0].toFixed(1) + ',' + ap[1].toFixed(1) + ') rotate(-30)">' +
      '<rect x="-9" y="-2" width="18" height="4" rx="1" fill="#9a8a78"/><rect x="-2" y="-8" width="4" height="16" rx="1" fill="#9a8a78"/></g>' +
      '<text x="' + ap[0].toFixed(1) + '" y="' + (ap[1] + 18).toFixed(1) + '" font-size="9" fill="#7a6a58" text-anchor="middle">Airport</text>';
    // home
    s += '<g transform="translate(' + c + ',' + c + ')"><polygon points="-8,0 0,-8 8,0" fill="#c0392b"/>' +
      '<rect x="-6" y="0" width="12" height="8" fill="#fff4dc" stroke="#8a5a3c" stroke-width="1"/>' +
      '<rect x="-1.6" y="3" width="3.2" height="5" fill="#8a5a3c"/></g>';
    // planes (draw farthest first so near ones sit on top)
    for (i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      if (p.brg == null) continue;
      var km = Math.min(p.dist_km, maxKm - 1), pt = xy(p.brg, km), col = statusColour(p.status);
      var sc = (S / 170).toFixed(2);
      if (p.heli) {
        s += '<g transform="translate(' + pt[0].toFixed(1) + ',' + pt[1].toFixed(1) + ') scale(' + sc + ')">' +
          '<circle r="4" fill="' + col + '"/><line x1="-8" y1="-8" x2="8" y2="8" stroke="' + col + '" stroke-width="2"/>' +
          '<line x1="-8" y1="8" x2="8" y2="-8" stroke="' + col + '" stroke-width="2"/></g>';
      } else {
        s += '<g transform="translate(' + pt[0].toFixed(1) + ',' + pt[1].toFixed(1) + ') rotate(' + (p.track || 0) + ') scale(' + sc + ')">' +
          '<path d="' + PLANE_PATH + '" fill="' + col + '" stroke="#fff" stroke-width="1"/></g>';
      }
      s += '<circle cx="' + (pt[0] + 11).toFixed(1) + '" cy="' + (pt[1] - 10).toFixed(1) + '" r="7" fill="#fff" stroke="' + col + '" stroke-width="1.5"/>' +
        '<text x="' + (pt[0] + 11).toFixed(1) + '" y="' + (pt[1] - 6.5).toFixed(1) + '" font-size="10" font-weight="bold" fill="' + col + '" text-anchor="middle">' + (i + 1) + '</text>';
    }
    return s + '</svg>';
  }

  /* ---------------------------------------------------------------- build */
  function build() {
    $("dash").innerHTML =
      '<div id="dhead" class="card head">' +
        '<div id="dthumb"></div>' +
        '<div id="dclock"><div id="dtime"></div><div id="ddate"></div><div id="dcount"></div></div>' +
        '<div id="dschool"></div>' +
      '</div>' +
      '<div id="c-now" class="card"></div>' +
      '<div id="c-fc" class="card"></div>' +
      '<div id="c-sky" class="card"></div>' +
      '<div id="c-planes" class="card"></div>' +
      '<div id="c-gem" class="card"></div>' +
      '<div id="c-fact" class="card"></div>';
    built = true;
  }

  /* ---------------------------------------------------------------- renderers */
  function renderClock(now) {
    $("dtime").innerHTML = fmtTime(now);
    $("ddate").innerHTML = DAYS[now.getDay()] + " " + now.getDate() + " " + MONTHS[now.getMonth()];
    $("dcount").innerHTML = countdowns(now);
    var s = schoolStatus(now);
    $("dschool").innerHTML = '<div class="sicon">' + emo(s.icon) + '</div>' +
      '<div class="stext"><div class="sbig">' + s.text + '</div>' +
      (s.sub ? '<div class="ssub">' + esc(s.sub) + '</div>' : '') +
      '<div class="stom">' + tomorrowLine(now) + '</div></div>';
  }

  function renderNow() {
    var h = title("Weather now");
    if (!weather || !weather.current) { $("c-now").innerHTML = h + '<div class="muted">' + emo("⛅") + ' Checking the sky…</div>'; return; }
    var cu = weather.current, dl = weather.daily || {}, w = wmo(cu.weather_code), t = Math.round(cu.temperature_2m);
    var hi = dl.temperature_2m_max ? Math.round(dl.temperature_2m_max[0]) : null;
    var lo = dl.temperature_2m_min ? Math.round(dl.temperature_2m_min[0]) : null;
    var rain = dl.precipitation_probability_max ? (dl.precipitation_probability_max[0] || 0) : 0;
    var uv = dl.uv_index_max && dl.uv_index_max[0] != null ? dl.uv_index_max[0] : null;
    var fs = L ? L.fs : 18;
    h += '<div class="nowtop"><span class="bigemo">' + emo(w[0]) + '</span>' +
      '<span class="bigtemp" style="color:' + tempColour(t) + '">' + t + '°</span>' +
      '<span class="hilo">' + (hi != null ? '<span class="hi">▲ ' + hi + '°</span><br><span class="lo">▼ ' + lo + '°</span>' : '') + '</span></div>' +
      '<div class="nowlabel">' + w[1] + '</div>' +
      '<div class="chips">' +
        '<span class="chip">Feels ' + Math.round(cu.apparent_temperature) + '°</span> ' +
        '<span class="chip">' + emo("💨") + ' ' + arrowSVG(cu.wind_direction_10m, Math.round(fs * 1.1)) + ' ' + Math.round(cu.wind_speed_10m) + ' km/h</span> ' +
        '<span class="chip">' + emo("☔") + ' ' + rain + '%</span>' +
      '</div>';
    if (uv != null) {
      var pos = Math.min(100, Math.round(uv / 12 * 100));
      h += '<div class="uvrow"><span class="uvlab">UV ' + Math.round(uv) + ' ' + uvWord(uv) + '</span>' +
        '<div class="uvbar"><div class="uvmark" style="left:' + pos + '%"></div></div></div>';
    }
    var wear = [];
    if (uv != null && uv >= 3) { wear.push(emo("👒") + ' Hat'); wear.push(emo("😎") + ' Sunnies'); }
    if (hi != null && hi >= 30) wear.push(emo("💧") + ' Water');
    if (rain >= 50) wear.push(emo("🌂") + ' Umbrella');
    if (hi != null && hi <= 17) wear.push(emo("👕") + ' Jumper');
    if (wear.length) h += '<div class="wear">' + wear.slice(0, 3).join(' &nbsp; ') + '</div>';
    $("c-now").innerHTML = h;
  }

  function renderForecast() {
    var h = title("Next few days");
    if (!weather || !weather.daily) { $("c-fc").innerHTML = h + '<div class="muted">' + emo("📅") + ' Loading…</div>'; return; }
    var dl = weather.daily, n = Math.min(5, dl.time.length - 1), i, lo = 99, hi = -99;
    for (i = 1; i <= n; i++) { lo = Math.min(lo, dl.temperature_2m_min[i]); hi = Math.max(hi, dl.temperature_2m_max[i]); }
    var range = Math.max(1, hi - lo);
    h += '<table class="fc"><tr>';
    for (i = 1; i <= n; i++) {
      var d = new Date(dl.time[i] * 1000), w = wmo(dl.weather_code[i]);
      var mx = dl.temperature_2m_max[i], mn = dl.temperature_2m_min[i];
      var top = Math.round((hi - mx) / range * 100), ht = Math.max(8, Math.round((mx - mn) / range * 100));
      var rp = dl.precipitation_probability_max[i] || 0;
      h += '<td><div class="fd">' + (i === 1 ? 'Tmrw' : DAYS[d.getDay()].slice(0, 3)) + '</div>' +
        '<div class="fe">' + emo(w[0]) + '</div>' +
        '<div class="fmax" style="color:' + tempColour(mx) + '">' + Math.round(mx) + '°</div>' +
        '<div class="tb"><div class="tbi" style="top:' + top + '%;height:' + ht + '%"></div></div>' +
        '<div class="fmin">' + Math.round(mn) + '°</div>' +
        '<div class="fr"><span class="drop" style="opacity:' + (0.25 + rp / 133).toFixed(2) + '">' + emo("💧") + '</span>' + rp + '%</div></td>';
    }
    $("c-fc").innerHTML = h + '</tr></table>';
  }

  function renderSky(now) {
    var st = sunTimes(now, HOME.lat, HOME.lon);
    if (weather && weather.daily && weather.daily.sunrise) {
      st = { rise: new Date(weather.daily.sunrise[0] * 1000), set: new Date(weather.daily.sunset[0] * 1000) };
    }
    var len = Math.round((st.set - st.rise) / 60000), m = moonInfo(now);
    var cw = L ? L.cards["c-sky"].w : 340, fs = L ? L.fs : 18;
    var arcW = Math.round(cw - fs * 1.8);
    $("c-sky").innerHTML = title("Sun & Moon") +
      '<div class="arc">' + sunArcSVG(st.rise, st.set, now, arcW, L ? Math.round(L.cards['c-sky'].h * 0.3) : 80) + '</div>' +
      '<div class="arclab"><span class="l">' + emo("🌅") + ' ' + fmtTime(st.rise) + '</span>' +
      '<span class="r">' + fmtTime(st.set) + ' ' + emo("🌇") + '</span></div>' +
      '<div class="daylen">' + Math.floor(len / 60) + ' h ' + (len % 60) + ' min of daylight</div>' +
      '<div class="moonrow"><div class="moonpic">' + moonSVG(m.p, Math.round(fs * 3.2)) + '</div>' +
      '<div class="moontxt"><b>' + m.name + '</b><br>' + m.lit + '% lit · ' +
      (m.name === "Full moon" ? 'full tonight!' : 'full in ' + m.toFull + ' day' + (m.toFull === 1 ? '' : 's')) + '</div></div>';
  }

  function renderPlanes() {
    var h = title("✈️ Planes over Mount Hawthorn"), el = $("c-planes");
    if (!planes) { el.innerHTML = h + '<div class="muted">' + emo("👀") + ' Looking up at the sky…</div>'; return; }
    var list = planes.planes || [], box = L ? L.cards["c-planes"] : { w: 600, h: 240 }, fs = L ? L.fs : 18;
    var S = Math.round(Math.min(box.h - fs * 2.6, box.w * 0.42));
    var rows = Math.max(2, Math.min(list.length, Math.floor((box.h - fs * 3.2) / (fs * 2.55))));
    var shown = list.slice(0, rows), i;
    var lh = '';
    if (!shown.length) lh = '<div class="muted">No planes nearby right now.<br>Keep watching the sky! ' + emo("🌟") + '</div>';
    for (i = 0; i < shown.length; i++) {
      var p = shown[i], col = statusColour(p.status), name, badge = '';
      name = p.airline ? p.airline + (p.callsign ? ' ' + p.callsign.replace(/^[A-Z]{3}/, '') : '') :
             (p.heli ? 'Helicopter' : (p.kind !== 'Plane' ? p.kind : 'Small plane'));
      if (p.status === "overhead") badge = '<span class="badge" style="background:' + col + '">Overhead!</span>';
      else if (p.status === "coming") {
        var age = Math.round((new Date().getTime() / 1000 - planes.fetched) / 60), left = (p.eta_min || 0) - age;
        badge = '<span class="badge" style="background:' + col + '">Coming' + (left > 0 ? ' ~' + left + ' min' : '') + '</span>';
      }
      var bits = [];
      if (p.from && p.to) bits.push(esc(p.from) + ' → ' + esc(p.to));
      bits.push(commas(p.alt_m) + ' m up');
      if (p.landing) bits.push('⬇ landing'); else if (p.climbing) bits.push('⬆ take-off');
      lh += '<div class="pl"><span class="pnum" style="background:' + col + '">' + (i + 1) + '</span>' +
        '<div class="pbody"><div class="pn">' + esc(name) + ' ' + badge + '</div>' +
        '<div class="ps">' + bits.join(' · ') + '</div></div></div>';
    }
    var mins = Math.max(0, Math.round((new Date().getTime() / 1000 - planes.fetched) / 60));
    el.innerHTML = h +
      '<div class="radar" style="width:' + S + 'px">' + radarSVG(shown, S) + '</div>' +
      '<div class="plist">' + lh +
      '<div class="tiny">' + emo("👀") + ' Spotted ' + (mins < 1 ? 'just now' : mins + ' min ago') + ' · ' + (planes.total || 0) + ' aircraft nearby</div></div>';
  }

  function renderFact(now) {
    var f = FUN_FACTS[dayOfYear(now) % FUN_FACTS.length];
    $("c-fact").innerHTML = '<div class="facticon">' + emo(factIcon(f)) + '</div>' +
      '<div class="factbody"><div class="factlab">✦ Fun fact of the day ✦</div><div class="fact">' + esc(f) + '</div></div>';
  }

  function renderGem(now) {
    var g = GEMS[(dayOfYear(now) + now.getFullYear()) % GEMS.length];
    var box = L ? L.cards["c-gem"] : { w: 340, h: 240 }, fs = L ? L.fs : 18;
    var size = Math.round(Math.min(box.h * 0.48, box.w * 0.38));
    $("c-gem").innerHTML = title("💎 Gem of the day") +
      '<div class="gemwrap"><div class="gempic">' + gemSVG(g, size) + '</div>' +
      '<div class="gemtxt"><div class="gemname">' + g.name + '</div>' +
      '<div class="swatch"><span style="background:' + g.c[0] + '"></span><span style="background:' + g.c[1] + '"></span><span style="background:' + g.c[2] + '"></span></div>' +
      (g.month ? '<div class="chip">' + emo("🎂") + ' ' + g.month + ' birthstone</div>' : '') + '</div></div>' +
      '<div class="gemfact">' + esc(g.fact) + '</div>';
  }

  /* ---------------------------------------------------------------- layout */
  function layout() {
    var w = window.innerWidth, h = window.innerHeight, land = w > h;
    var gap = Math.round(Math.min(w, h) * 0.017);
    var fs = Math.max(13, Math.round(Math.min(w, h) / (land ? 46 : 43)));
    $("dash").style.fontSize = fs + "px";
    var headH = Math.round(h * (land ? 0.16 : 0.12));
    var factH = Math.round(fs * (land ? 4.3 : 5.0));
    var cards = {};
    function put(id, x, y, cw, ch) {
      var s = $(id).style; s.left = x + "px"; s.top = y + "px"; s.width = cw + "px"; s.height = ch + "px";
      cards[id] = { w: cw, h: ch };
    }
    put("dhead", gap, gap, w - 2 * gap, headH);
    var top = gap * 2 + headH, bottom = h - gap - factH;
    put("c-fact", gap, bottom, w - 2 * gap, factH);
    var avail = bottom - gap - top;
    if (land) {
      var cw = Math.floor((w - 4 * gap) / 3), rh = Math.floor((avail - gap) / 2);
      put("c-now", gap, top, cw, rh);
      put("c-fc", gap * 2 + cw, top, cw, rh);
      put("c-sky", gap * 3 + cw * 2, top, cw, rh);
      put("c-planes", gap, top + rh + gap, cw * 2 + gap, rh);
      put("c-gem", gap * 3 + cw * 2, top + rh + gap, cw, rh);
    } else {
      var pw = Math.floor((w - 3 * gap) / 2), r = Math.floor((avail - 2 * gap) / 3);
      put("c-now", gap, top, pw, r);
      put("c-fc", gap * 2 + pw, top, pw, r);
      put("c-planes", gap, top + r + gap, w - 2 * gap, r);
      put("c-sky", gap, top + 2 * (r + gap), pw, r);
      put("c-gem", gap * 2 + pw, top + 2 * (r + gap), pw, r);
    }
    var th = Math.round(headH * 0.8), t = $("dthumb");
    t.style.width = th + "px"; t.style.height = th + "px";
    $("dclock").style.left = Math.round(th + fs * 1.5) + "px";
    return { fs: fs, cards: cards, land: land };
  }

  function renderAll() {
    if (!built) build();
    var now = new Date();
    L = layout();
    renderClock(now); renderNow(); renderForecast(); renderPlanes();
    renderSky(now); renderFact(now); renderGem(now);
  }

  function loadWeather() {
    getJSON("weather.json", function (d) { weather = d; if (built) { renderNow(); renderForecast(); renderSky(new Date()); } });
  }
  function loadPlanes() {
    getJSON("planes.json", function (d) { planes = d; if (built) renderPlanes(); });
  }

  var timers = [];
  window.Dash = {
    start: function () {
      renderAll();
      if (timers.length) return;
      loadWeather(); loadPlanes();
      timers.push(setInterval(function () { renderClock(new Date()); }, 15000));
      timers.push(setInterval(loadWeather, 5 * 60000));
      timers.push(setInterval(loadPlanes, 60000));
      timers.push(setInterval(function () { if (built) { renderPlanes(); renderSky(new Date()); } }, 60000));
    },
    stop: function () {
      for (var i = 0; i < timers.length; i++) clearInterval(timers[i]);
      timers = [];
    },
    relayout: function () { if (built) renderAll(); },
    _set: function (w, p) { weather = w; planes = p; },
    _gem: function (g, s) { return gemSVG(g, s); },
    _sun: function (d) { return sunTimes(d, HOME.lat, HOME.lon); }
  };
})();
