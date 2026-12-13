/* Daytime dashboard (8:00am - 6:30pm). Plain ES5, XMLHttpRequest, no flexbox, so it runs on older iPads. */
(function () {
  var HOME = { lat: -31.920, lon: 115.835 };
  var DATA_BASE = "https://raw.githubusercontent.com/dsampsonlawyer-collab/Wakeuphelper/data/";
  var DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August",
                "September", "October", "November", "December"];

  var weather = null, planes = null, built = false;

  function $(id) { return document.getElementById(id); }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function ymd(d) { return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()); }
  function addDays(d, n) { var x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12); return x; }
  function fmtTime(d) {
    var h = d.getHours(), m = d.getMinutes(), ap = h >= 12 ? "pm" : "am";
    h = h % 12; if (h === 0) h = 12;
    return h + ":" + pad2(m) + " " + ap;
  }
  function dayOfYear(d) {
    var start = new Date(d.getFullYear(), 0, 1);
    return Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - start) / 86400000);
  }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }
  function getJSON(url, ok, fail) {
    try {
      var x = new XMLHttpRequest();
      x.open("GET", url + "?t=" + new Date().getTime(), true);
      x.onreadystatechange = function () {
        if (x.readyState !== 4) return;
        if (x.status === 200) { try { ok(JSON.parse(x.responseText)); } catch (e) { fail(); } }
        else fail();
      };
      x.send();
    } catch (e) { fail(); }
  }

  /* ---------------------------------------------------------------- school status */
  function parseYmd(s) { var p = s.split("-"); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function schoolStatus(d) {
    var key = ymd(d), dow = d.getDay();
    if (PUBLIC_HOLIDAYS[key]) return { icon: "🎉", text: "Public holiday", sub: PUBLIC_HOLIDAYS[key], kind: "holiday" };
    if (dow === 0 || dow === 6) return { icon: "🎈", text: "Weekend", sub: "No school today!", kind: "weekend" };
    for (var i = 0; i < SCHOOL_TERMS.length; i++) {
      var t = SCHOOL_TERMS[i];
      if (key >= t[0] && key <= t[1]) {
        var start = parseYmd(t[0]);
        var monday = addDays(start, -((start.getDay() + 6) % 7));
        var week = Math.floor((addDays(d, 0) - monday) / (7 * 86400000)) + 1;
        return { icon: "🏫", text: "School day", sub: "Term " + t[2] + ", Week " + week, kind: "school" };
      }
    }
    var first = SCHOOL_TERMS[0][0], last = SCHOOL_TERMS[SCHOOL_TERMS.length - 1][1];
    if (key >= first && key <= last) return { icon: "☀️", text: "School holidays", sub: "No school today!", kind: "hols" };
    return { icon: "📅", text: DAYS[dow], sub: "", kind: "unknown" };
  }
  function tomorrowLine(d) {
    var t = addDays(d, 1), s = schoolStatus(t);
    var label = "Tomorrow (" + DAYS[t.getDay()] + "): ";
    if (s.kind === "school") return label + "school day";
    if (s.kind === "holiday") return label + s.sub;
    if (s.kind === "weekend") return label + "weekend";
    if (s.kind === "hols") return label + "school holidays";
    return "";
  }

  /* ---------------------------------------------------------------- sun & moon (calculated locally) */
  function sunTimes(date, lat, lng) {
    var rad = Math.PI / 180, dayMs = 86400000, J1970 = 2440588, J2000 = 2451545;
    var noon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12);
    var lw = rad * -lng, phi = rad * lat;
    var d = noon.valueOf() / dayMs - 0.5 + J1970 - J2000;
    var n = Math.round(d - 0.0009 - lw / (2 * Math.PI));
    var ds = 0.0009 + lw / (2 * Math.PI) + n;
    var M = rad * (357.5291 + 0.98560028 * ds);
    var C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
    var L = M + C + rad * 102.9372 + Math.PI;
    var dec = Math.asin(Math.sin(rad * 23.4397) * Math.sin(L));
    var Jnoon = J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
    var w = Math.acos((Math.sin(rad * -0.833) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec)));
    var a = 0.0009 + (w + lw) / (2 * Math.PI) + n;
    var Jset = J2000 + a + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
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
    var lit = Math.round((1 - Math.cos(2 * Math.PI * p)) / 2 * 100);
    var toFull = p < 0.5 ? (0.5 - p) * syn : (1.5 - p) * syn;
    var toNew = (1 - p) * syn;
    return { p: p, name: name, lit: lit, toFull: Math.round(toFull), toNew: Math.round(toNew) };
  }
  function moonSVG(p, size) {
    // Drawn as seen from the Southern Hemisphere (waxing moon is lit on the left).
    var R = 40, waning = p > 0.5, q = waning ? 1 - p : p;
    var c = Math.cos(2 * Math.PI * q), rx = Math.abs(c) * R, sweep = c > 0 ? 0 : 1;
    var path = "M0," + (-R) + " A" + R + "," + R + " 0 0,1 0," + R + " A" + rx.toFixed(2) + "," + R + " 0 0," + sweep + " 0," + (-R) + " Z";
    var flip = !waning; // southern hemisphere: waxing lit on the left
    return '<svg width="' + size + '" height="' + size + '" viewBox="-50 -50 100 100">' +
      '<circle r="44" fill="#fff4c2" opacity=".25"/>' +
      '<circle r="' + R + '" fill="#4a3f5c"/>' +
      '<path d="' + path + '" fill="#fff1b8"' + (flip ? ' transform="scale(-1,1)"' : '') + '/>' +
      '<circle r="' + R + '" fill="none" stroke="#e8d9a8" stroke-width="1.5"/></svg>';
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
    if (code >= 95) return ["⚡", "Thunderstorms"];
    return ["⛅", ""];
  }
  var DIRS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
  function dirWord(deg) { return DIRS[Math.floor(((deg % 360) + 22.5) / 45) % 8]; }
  function uvWord(uv) {
    if (uv >= 11) return "extreme – stay in the shade";
    if (uv >= 8) return "very high – hat & sunscreen!";
    if (uv >= 6) return "high – hat & sunscreen";
    if (uv >= 3) return "moderate – slip slop slap";
    return "low";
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
      if (g.shape === "opal") {
        var cols = ["#ff6b9a", "#4fd1ff", "#7dffb0", "#ffe14d", "#b37dff", "#ff9f40"];
        for (var i = 0; i < 16; i++) {
          var a = i * 2.39, r = 8 + (i * 7) % 22;
          s += '<circle cx="' + (50 + Math.cos(a) * r).toFixed(1) + '" cy="' + (54 + Math.sin(a) * r * 0.8).toFixed(1) +
            '" r="' + (3 + i % 4) + '" fill="' + cols[i % cols.length] + '" opacity=".55"/>';
        }
      }
      if (g.flecks) {
        for (var j = 0; j < 10; j++) {
          var b = j * 2.1, rr = 6 + (j * 11) % 24;
          s += '<circle cx="' + (50 + Math.cos(b) * rr).toFixed(1) + '" cy="' + (54 + Math.sin(b) * rr * 0.75).toFixed(1) + '" r="1.6" fill="' + g.flecks + '"/>';
        }
      }
      if (g.bands) {
        for (var k = 0; k < 4; k++) {
          s += '<ellipse cx="50" cy="54" rx="' + (30 - k * 7) + '" ry="' + (24 - k * 6) + '" fill="none" stroke="' + c[k % 2 ? 0 : 2] + '" stroke-width="2.5" opacity=".45"/>';
        }
      }
      s += '<ellipse cx="38" cy="40" rx="13" ry="7" fill="#fff" opacity=".6"/>';
    }
    return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 100 100">' + defs + s + '</svg>';
  }

  /* ---------------------------------------------------------------- build & render */
  function build() {
    var el = $("dash");
    el.innerHTML =
      '<div id="dhead" class="card head">' +
        '<div id="dthumb"></div>' +
        '<div id="dclock"><div id="dtime"></div><div id="ddate"></div></div>' +
        '<div id="dschool"></div>' +
      '</div>' +
      '<div id="c-now" class="card"></div>' +
      '<div id="c-fc" class="card"></div>' +
      '<div id="c-planes" class="card"></div>' +
      '<div id="c-sky" class="card"></div>' +
      '<div id="c-fact" class="card"></div>' +
      '<div id="c-gem" class="card"></div>';
    built = true;
  }

  function commas(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function shortDir(w) {
    var m = { "north": "N", "north-east": "NE", "east": "E", "south-east": "SE", "south": "S", "south-west": "SW", "west": "W", "north-west": "NW" };
    return m[w] || w;
  }
  function title(t) { return '<div class="ct">✦ ' + t + ' ✦</div>'; }

  function renderClock(now) {
    $("dtime").innerHTML = fmtTime(now);
    $("ddate").innerHTML = DAYS[now.getDay()] + " " + now.getDate() + " " + MONTHS[now.getMonth()];
    var s = schoolStatus(now);
    $("dschool").innerHTML = '<div class="sbig"><span class="emo">' + s.icon + '</span> ' + s.text + '</div>' +
      (s.sub ? '<div class="ssub">' + esc(s.sub) + '</div>' : '') +
      '<div class="stom">' + esc(tomorrowLine(now)) + '</div>';
  }

  function renderNow() {
    var h = title("Weather now");
    if (!weather || !weather.current) {
      $("c-now").innerHTML = h + '<div class="muted">Checking the sky…</div>';
      return;
    }
    var cu = weather.current, dl = weather.daily, w = wmo(cu.weather_code);
    h += '<div class="nowrow"><span class="bigemo">' + w[0] + '</span><span class="bigtemp">' + Math.round(cu.temperature_2m) + '°</span></div>' +
      '<div class="nowlabel">' + w[1] + '</div>' +
      '<div class="line">Feels like ' + Math.round(cu.apparent_temperature) + '° · 💨 ' +
      Math.round(cu.wind_speed_10m) + ' km/h from the ' + dirWord(cu.wind_direction_10m) + '</div>';
    if (dl && dl.temperature_2m_max) {
      h += '<div class="line">Today: top ' + Math.round(dl.temperature_2m_max[0]) + '°, low ' + Math.round(dl.temperature_2m_min[0]) +
        '° · ☔ ' + (dl.precipitation_probability_max[0] || 0) + '% chance</div>';
      if (dl.uv_index_max && dl.uv_index_max[0] != null) {
        h += '<div class="line">UV ' + Math.round(dl.uv_index_max[0]) + ': ' + uvWord(dl.uv_index_max[0]) + '</div>';
      }
    }
    $("c-now").innerHTML = h;
  }

  function renderForecast() {
    var h = title("Next few days");
    if (!weather || !weather.daily) { $("c-fc").innerHTML = h + '<div class="muted">Loading the forecast…</div>'; return; }
    var dl = weather.daily, n = Math.min(5, dl.time.length - 1);
    h += '<table class="fc"><tr>';
    for (var i = 1; i <= n; i++) {
      var d = new Date(dl.time[i] * 1000), w = wmo(dl.weather_code[i]);
      h += '<td><div class="fd">' + DAYS[d.getDay()].slice(0, 3) + '</div><div class="fe">' + w[0] + '</div>' +
        '<div class="fmax">' + Math.round(dl.temperature_2m_max[i]) + '°</div>' +
        '<div class="fmin">' + Math.round(dl.temperature_2m_min[i]) + '°</div>' +
        '<div class="fr">' + (dl.precipitation_probability_max[i] || 0) + '%</div></td>';
    }
    h += '</tr></table><div class="tiny">top · low · chance of rain</div>';
    $("c-fc").innerHTML = h;
  }

  function renderPlanes(maxRows) {
    var h = title("✈️ Planes nearby");
    if (!planes) { $("c-planes").innerHTML = h + '<div class="muted">Looking up at the sky…</div>'; return; }
    var list = planes.planes || [];
    if (!list.length) {
      h += '<div class="muted">No planes nearby right now. Keep watching the sky!</div>';
    } else {
      for (var i = 0; i < Math.min(maxRows, list.length); i++) {
        var p = list[i], name, badge, where;
        name = p.airline ? p.airline + (p.callsign ? ' ' + p.callsign.replace(/^[A-Z]{3}/, '') : '') :
               (p.heli ? 'Helicopter' : (p.kind !== 'Plane' ? p.kind : 'Small plane')) + (p.callsign ? ' ' + p.callsign : '');
        if (p.status === "overhead") badge = '<span class="badge b1">Overhead now!</span>';
        else if (p.status === "coming") {
          var age = Math.round((new Date().getTime() / 1000 - planes.fetched) / 60), left = (p.eta_min || 0) - age;
          badge = '<span class="badge b2">Coming this way' + (left > 0 ? ' ~' + left + ' min' : '') + '</span>';
        }
        else badge = '';
        var sub = [];
        if (p.from && p.to) sub.push(esc(p.from) + ' → ' + esc(p.to));
        sub.push(p.dist_km + ' km ' + shortDir(p.dir));
        sub.push(commas(p.alt_m) + ' m up');
        if (p.landing) sub.push('landing');
        else if (p.climbing) sub.push('taking off');
        h += '<div class="pl"><div class="pn">' + (p.heli ? '🚁 ' : '✈️ ') + esc(name) + ' ' + badge + '</div>' +
          '<div class="ps">' + sub.join(' · ') + '</div>' +
          (p.airline && p.kind && p.kind !== 'Plane' ? '<div class="pk">' + esc(p.kind) + '</div>' : '') + '</div>';
      }
    }
    var mins = Math.max(0, Math.round((new Date().getTime() / 1000 - planes.fetched) / 60));
    h += '<div class="tiny">Spotted ' + (mins < 1 ? 'just now' : mins + ' min ago') + ' · ' + (planes.total || 0) + ' within ' + Math.round((planes.radius_nm || 15) * 1.852) + ' km</div>';
    $("c-planes").innerHTML = h;
  }

  function renderSky(now) {
    var st = sunTimes(now, HOME.lat, HOME.lon);
    if (weather && weather.daily && weather.daily.sunrise) {
      st = { rise: new Date(weather.daily.sunrise[0] * 1000), set: new Date(weather.daily.sunset[0] * 1000) };
    }
    var len = Math.round((st.set - st.rise) / 60000), m = moonInfo(now);
    var moonSize = Math.round(parseFloat(document.body.style.fontSize || "18") * 3.6);
    $("c-sky").innerHTML = title("Sun & Moon") +
      '<div class="line big">🌅 Sunrise ' + fmtTime(st.rise) + '</div>' +
      '<div class="line big">🌇 Sunset ' + fmtTime(st.set) + '</div>' +
      '<div class="line">' + Math.floor(len / 60) + ' hours ' + (len % 60) + ' minutes of daylight</div>' +
      '<div class="moonrow"><div class="moonpic">' + moonSVG(m.p, moonSize) + '</div>' +
      '<div class="moontxt"><b>' + m.name + '</b><br>' + m.lit + '% lit up<br>' +
      (m.name === "Full moon" ? 'Full moon tonight!' : 'Full moon in ' + m.toFull + ' day' + (m.toFull === 1 ? '' : 's')) + '</div></div>';
  }

  function renderFact(now) {
    var f = FUN_FACTS[dayOfYear(now) % FUN_FACTS.length];
    $("c-fact").innerHTML = title("Fun fact of the day") + '<div class="fact">' + esc(f) + '</div>';
  }

  function renderGem(now) {
    var g = GEMS[(dayOfYear(now) + now.getFullYear()) % GEMS.length];
    var size = Math.round(parseFloat(document.body.style.fontSize || "18") * 5.2);
    $("c-gem").innerHTML = title("Gem of the day") +
      '<div class="gemwrap"><div class="gempic">' + gemSVG(g, size) + '</div>' +
      '<div class="gemtxt"><div class="gemname">' + g.name + '</div>' +
      (g.month ? '<div class="gemmonth">Birthstone for ' + g.month + '</div>' : '') + '</div></div>' +
      '<div class="gemfact">' + esc(g.fact) + '</div>';
  }

  /* ---------------------------------------------------------------- layout */
  var lastLayoutKey = "";
  function layout() {
    var w = window.innerWidth, h = window.innerHeight, land = w > h;
    var gap = Math.round(Math.min(w, h) * 0.018);
    var fs = Math.max(13, Math.round(Math.min(w, h) / (land ? 44 : 42)));
    document.getElementById("dash").style.fontSize = fs + "px";
    document.body.style.fontSize = fs + "px";
    var headH = Math.round(h * (land ? 0.17 : 0.13));
    place("dhead", gap, gap, w - 2 * gap, headH);
    var cols = land ? 3 : 2, rows = land ? 2 : 3;
    var top = gap * 2 + headH;
    var cw = Math.floor((w - gap * (cols + 1)) / cols);
    var ch = Math.floor((h - top - gap * rows) / rows);
    var order = ["c-now", "c-fc", "c-planes", "c-sky", "c-fact", "c-gem"];
    if (!land) order = ["c-now", "c-fc", "c-planes", "c-sky", "c-gem", "c-fact"];
    for (var i = 0; i < order.length; i++) {
      var col = i % cols, row = Math.floor(i / cols);
      place(order[i], gap + col * (cw + gap), top + row * (ch + gap), cw, ch);
    }
    var th = Math.round(headH * 0.78);
    var t = $("dthumb"); t.style.width = th + "px"; t.style.height = th + "px";
    $("dclock").style.left = Math.round(th + fs * 1.6) + "px";
    return { rows: Math.max(2, Math.floor((ch - fs * 3.4) / (fs * 3.25))) };
  }
  function place(id, x, y, w, h) {
    var s = $(id).style;
    s.left = x + "px"; s.top = y + "px"; s.width = w + "px"; s.height = h + "px";
  }

  var planeRows = 3;
  function renderAll() {
    if (!built) build();
    var now = new Date();
    var info = layout();
    planeRows = info.rows;
    renderClock(now); renderNow(); renderForecast(); renderPlanes(planeRows);
    renderSky(now); renderFact(now); renderGem(now);
  }

  function loadWeather() {
    getJSON(DATA_BASE + "weather.json", function (d) { weather = d; if (built) { renderNow(); renderForecast(); renderSky(new Date()); } }, function () {});
  }
  function loadPlanes() {
    getJSON(DATA_BASE + "planes.json", function (d) { planes = d; if (built) renderPlanes(planeRows); }, function () {});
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
      timers.push(setInterval(function () { if (built) renderPlanes(planeRows); }, 30000));
    },
    stop: function () {
      for (var i = 0; i < timers.length; i++) clearInterval(timers[i]);
      timers = [];
    },
    relayout: function () { if (built) renderAll(); },
    // for previews/testing
    _set: function (w, p) { weather = w; planes = p; },
    _gem: function (g, s) { return gemSVG(g, s); },
    _sun: function (d) { return sunTimes(d, HOME.lat, HOME.lon); }
  };
})();
