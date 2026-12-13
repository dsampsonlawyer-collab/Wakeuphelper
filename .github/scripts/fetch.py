#!/usr/bin/env python3
"""Fetch weather (Open-Meteo) and nearby aircraft (adsb.lol / adsb.fi) for Mount Hawthorn.

Writes weather.json and planes.json into the output folder given as argv[1].
Runs inside GitHub Actions; uses only the Python standard library.
"""
import json, math, sys, time, urllib.request

OUT = sys.argv[1] if len(sys.argv) > 1 else "."
HOME_LAT, HOME_LON = -31.920, 115.835   # Mount Hawthorn, Perth
RADIUS_NM = 15
UA = {"User-Agent": "WakeUpHelper/1.0 (family wake clock; github.com/dsampsonlawyer-collab/Wakeuphelper)"}


def get_json(url, data=None, timeout=20):
    headers = dict(UA)
    body = None
    if data is not None:
        body = json.dumps(data).encode()
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=body, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode())


def save(name, obj):
    with open(f"{OUT}/{name}", "w") as f:
        json.dump(obj, f, separators=(",", ":"))


# ---------------------------------------------------------------- weather
def fetch_weather():
    url = ("https://api.open-meteo.com/v1/forecast"
           f"?latitude={HOME_LAT}&longitude={HOME_LON}"
           "&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m,"
           "wind_direction_10m,relative_humidity_2m,is_day,precipitation"
           "&daily=weather_code,temperature_2m_max,temperature_2m_min,"
           "precipitation_probability_max,uv_index_max,sunrise,sunset"
           "&timezone=Australia%2FPerth&forecast_days=6&timeformat=unixtime")
    w = get_json(url)
    w["fetched"] = int(time.time())
    save("weather.json", w)


# ---------------------------------------------------------------- planes
AIRLINES = {
    "QFA": "Qantas", "QLK": "QantasLink", "NWK": "QantasLink", "JST": "Jetstar",
    "VOZ": "Virgin Australia", "OZW": "Virgin Australia", "UTY": "Alliance Airlines",
    "RXA": "Rex", "ANO": "Airnorth", "SIA": "Singapore Airlines", "TGW": "Scoot",
    "UAE": "Emirates", "QTR": "Qatar Airways", "ETD": "Etihad", "MAS": "Malaysia Airlines",
    "AXM": "AirAsia", "XAX": "AirAsia X", "AWQ": "Indonesia AirAsia", "CPA": "Cathay Pacific",
    "ANZ": "Air New Zealand", "AIC": "Air India", "GIA": "Garuda Indonesia", "BTK": "Batik Air",
    "THA": "Thai Airways", "CES": "China Eastern", "CSN": "China Southern", "SAA": "South African Airways",
    "MAU": "Air Mauritius", "BAW": "British Airways", "AFR": "Air France", "KLM": "KLM",
    "JAL": "Japan Airlines", "ANA": "ANA", "VJC": "VietJet", "HVN": "Vietnam Airlines",
    "PAL": "Philippine Airlines", "CAL": "China Airlines", "EVA": "EVA Air", "KAL": "Korean Air",
    "LNI": "Lion Air", "SJX": "Starlux", "FDX": "FedEx", "UPS": "UPS", "TFX": "Toll Aviation",
    "RFD": "Royal Flying Doctor", "ASY": "Royal Australian Air Force",
}
TYPES = {
    "B738": "Boeing 737", "B737": "Boeing 737", "B38M": "Boeing 737 MAX", "B39M": "Boeing 737 MAX",
    "B712": "Boeing 717", "B744": "Boeing 747 jumbo jet", "B748": "Boeing 747 jumbo jet",
    "B772": "Boeing 777", "B773": "Boeing 777", "B77W": "Boeing 777", "B77L": "Boeing 777",
    "B788": "Boeing 787 Dreamliner", "B789": "Boeing 787 Dreamliner", "B78X": "Boeing 787 Dreamliner",
    "A319": "Airbus A319", "A320": "Airbus A320", "A20N": "Airbus A320", "A321": "Airbus A321",
    "A21N": "Airbus A321", "A332": "Airbus A330", "A333": "Airbus A330", "A339": "Airbus A330",
    "A359": "Airbus A350", "A35K": "Airbus A350", "A388": "Airbus A380 double-decker",
    "BCS3": "Airbus A220", "F100": "Fokker 100", "F70": "Fokker 70", "DH8D": "Dash 8 propeller plane",
    "DH8C": "Dash 8 propeller plane", "DH8B": "Dash 8 propeller plane", "E190": "Embraer jet",
    "E195": "Embraer jet", "E290": "Embraer jet", "E295": "Embraer jet", "AT72": "ATR 72 propeller plane",
    "AT76": "ATR 72 propeller plane", "SF34": "Saab 340 propeller plane", "B190": "Beechcraft 1900",
    "B350": "King Air", "BE20": "King Air", "C208": "Cessna Caravan", "C172": "Cessna 172",
    "C182": "Cessna 182", "PA28": "Piper light plane", "PC12": "Pilatus PC-12", "PC24": "Pilatus PC-24 jet",
    "C130": "Hercules military plane", "C30J": "Hercules military plane", "P8": "P-8 Poseidon",
    "C17": "C-17 Globemaster", "A124": "Antonov giant cargo plane",
}
HELIS = {"R44", "R22", "R66", "EC35", "EC30", "EC45", "EC55", "AS50", "AS55", "AS65", "B06", "B407",
         "B412", "B429", "A139", "A169", "AW39", "S76", "S92", "H160", "BK17"}
CITIES = {
    "PER": "Perth", "SYD": "Sydney", "MEL": "Melbourne", "BNE": "Brisbane", "ADL": "Adelaide",
    "DRW": "Darwin", "CBR": "Canberra", "HBA": "Hobart", "OOL": "Gold Coast", "CNS": "Cairns",
    "ASP": "Alice Springs", "KTA": "Karratha", "PHE": "Port Hedland", "BME": "Broome", "KGI": "Kalgoorlie",
    "ALH": "Albany", "GET": "Geraldton", "EPR": "Esperance", "LEA": "Exmouth", "ZNE": "Newman",
    "KNX": "Kununurra", "PBO": "Paraburdoo", "CVQ": "Carnarvon", "MKR": "Meekatharra", "LVO": "Laverton",
    "SIN": "Singapore", "DXB": "Dubai", "DOH": "Doha", "AUH": "Abu Dhabi", "KUL": "Kuala Lumpur",
    "DPS": "Bali", "CGK": "Jakarta", "AKL": "Auckland", "LHR": "London", "HKG": "Hong Kong",
    "NRT": "Tokyo", "HND": "Tokyo", "JNB": "Johannesburg", "BKK": "Bangkok", "DEL": "Delhi",
    "MRU": "Mauritius", "CDG": "Paris", "ROM": "Rome", "FCO": "Rome", "SGN": "Ho Chi Minh City",
    "MNL": "Manila", "TPE": "Taipei", "ICN": "Seoul", "PVG": "Shanghai", "CAN": "Guangzhou",
    "PEK": "Beijing", "CHC": "Christchurch", "NAN": "Fiji", "BOM": "Mumbai", "MAA": "Chennai",
}
COMPASS = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"]


def compass(deg):
    return COMPASS[int(((deg % 360) + 22.5) // 45) % 8]


def haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def bearing(lat1, lon1, lat2, lon2):
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    y = math.sin(dl) * math.cos(p2)
    x = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(y, x)) + 360) % 360


def fetch_aircraft():
    sources = [
        ("adsb.lol", f"https://api.adsb.lol/v2/point/{HOME_LAT}/{HOME_LON}/{RADIUS_NM}"),
        ("adsb.fi", f"https://opendata.adsb.fi/api/v3/lat/{HOME_LAT}/lon/{HOME_LON}/dist/{RADIUS_NM}"),
        ("adsb.fi", f"https://opendata.adsb.fi/api/v2/lat/{HOME_LAT}/lon/{HOME_LON}/dist/{RADIUS_NM}"),
    ]
    last = None
    for name, url in sources:
        try:
            d = get_json(url)
            ac = d.get("ac") if isinstance(d, dict) else None
            if ac is None and isinstance(d, dict):
                ac = d.get("aircraft")
            if ac is not None:
                return name, ac
        except Exception as e:  # try the next source
            last = e
    raise RuntimeError(f"no aircraft source answered: {last}")


def lookup_routes(planes):
    """Best-effort origin/destination lookup from adsb.lol's route database."""
    ask = [{"callsign": p["callsign"], "lat": p["lat"], "lng": p["lon"]}
           for p in planes if p.get("callsign") and p.get("airline")]
    if not ask:
        return
    try:
        res = get_json("https://api.adsb.lol/api/0/routeset", {"planes": ask})
    except Exception:
        return
    by_cs = {}
    for r in res or []:
        if isinstance(r, dict) and r.get("callsign"):
            by_cs[r["callsign"].strip()] = r
    for p in planes:
        r = by_cs.get(p.get("callsign"))
        if not r:
            continue
        codes = (r.get("_airport_codes_iata") or "").split("-")
        if len(codes) >= 2 and codes[0] and codes[-1] and codes[0] != "unknown":
            names = []
            airports = r.get("_airports") or []
            for i, c in enumerate([codes[0], codes[-1]]):
                city = CITIES.get(c)
                if not city:
                    idx = 0 if i == 0 else len(airports) - 1
                    if airports and isinstance(airports[idx], dict):
                        city = airports[idx].get("location") or airports[idx].get("name")
                names.append(city or c)
            p["from"], p["to"] = names[0], names[1]


def fetch_planes():
    source, ac = fetch_aircraft()
    planes = []
    for a in ac:
        lat, lon = a.get("lat"), a.get("lon")
        alt = a.get("alt_baro", a.get("alt_geom"))
        if lat is None or lon is None or alt in (None, "ground"):
            continue
        try:
            alt = int(alt)
        except (TypeError, ValueError):
            continue
        cs = (a.get("flight") or "").strip()
        typ = (a.get("t") or "").strip().upper()
        reg = (a.get("r") or "").strip()
        dist = haversine_km(HOME_LAT, HOME_LON, lat, lon)
        brg_from_home = bearing(HOME_LAT, HOME_LON, lat, lon)
        track = a.get("track")
        gs = a.get("gs")  # knots
        airline = AIRLINES.get(cs[:3]) if len(cs) > 3 and cs[:3].isalpha() and cs[3:4].isdigit() else None
        heli = typ in HELIS
        if heli:
            kind = "Helicopter"
        elif typ in TYPES:
            kind = TYPES[typ]
        else:
            kind = "Plane"
        status, eta = "nearby", None
        if dist < 2.5:
            status = "overhead"
        elif track is not None and gs:
            to_home = bearing(lat, lon, HOME_LAT, HOME_LON)
            diff = abs(((track - to_home) + 180) % 360 - 180)
            if diff < 90:
                cross = dist * math.sin(math.radians(diff))
                along = dist * math.cos(math.radians(diff))
                if cross < 3.0:
                    status = "coming"
                    eta = max(1, round(along / (gs * 1.852) * 60))
        rate = a.get("baro_rate") or a.get("geom_rate") or 0
        planes.append({
            "callsign": cs, "airline": airline, "reg": reg, "type": typ, "kind": kind, "heli": heli,
            "alt_ft": alt, "alt_m": int(round(alt * 0.3048 / 10.0) * 10),
            "speed_kmh": int(round((gs or 0) * 1.852)), "dist_km": round(dist, 1),
            "dir": compass(brg_from_home), "brg": int(round(brg_from_home)),
            "track": int(round(track)) if track is not None else None,
            "status": status, "eta_min": eta,
            "landing": bool(alt < 6000 and rate < -300), "climbing": bool(alt < 10000 and rate > 300),
            "lat": lat, "lon": lon,
        })
    order = {"overhead": 0, "coming": 1, "nearby": 2}
    planes.sort(key=lambda p: (order[p["status"]], p["eta_min"] or 0, p["dist_km"]))
    total = len(planes)
    planes = planes[:8]
    lookup_routes(planes)
    for p in planes:
        p.pop("lat", None); p.pop("lon", None)
    save("planes.json", {"fetched": int(time.time()), "source": source, "radius_nm": RADIUS_NM,
                         "total": total, "planes": planes})


if __name__ == "__main__":
    run = int(sys.argv[2]) if len(sys.argv) > 2 else 1
    ok = True
    if run == 1:
        try:
            fetch_weather()
        except Exception as e:
            print("weather failed:", e); ok = False
    try:
        fetch_planes()
    except Exception as e:
        print("planes failed:", e); ok = False
    sys.exit(0 if ok else 1)
