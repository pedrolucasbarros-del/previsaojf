import json
import os
import urllib.request
from datetime import datetime, timezone
from google.cloud import bigquery

client = bigquery.Client.from_service_account_json("chave_conta_servico.json")

TABELA_WEATHERNEXT = "previsao-jf.weathernext_3.weathernext_3_0_0_0p1deg"
LAT, LON = -21.76, -43.35

# 1. Consulta WeatherNext 3 (BigQuery Sandbox)
QUERY = f"""
WITH ultima_rodada AS (
  SELECT MAX(init_time) AS max_init
  FROM `{TABELA_WEATHERNEXT}`
  WHERE init_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 12 HOUR)
)
SELECT
  FORMAT_TIMESTAMP('%Y-%m-%dT%H:%M:%SZ', t.init_time) AS init_time,
  FORMAT_TIMESTAMP('%Y-%m-%dT%H:%M:%SZ', f.time) AS forecast_time,
  f.hours AS lead_hours,
  ROUND(AVG(f.temperature_2m_mean) - 273.15, 1) AS temp_c,
  ROUND(AVG(f.temperature_2m_p10) - 273.15, 1) AS temp_p10_c,
  ROUND(AVG(f.temperature_2m_p50) - 273.15, 1) AS temp_p50_c,
  ROUND(AVG(f.temperature_2m_p90) - 273.15, 1) AS temp_p90_c,
  ROUND(AVG(f.dewpoint_temperature_2m_mean) - 273.15, 1) AS orvalho_c,
  ROUND(AVG(f.wind_speed_10m_mean) * 3.6, 1) AS vento_kmh,
  ROUND(AVG(f.wind_speed_10m_p90) * 3.6, 1) AS vento_p90_kmh,
  ROUND(AVG(f.total_precipitation_1hr_mean) * 1000, 2) AS chuva_mm,
  ROUND(AVG(f.total_precipitation_1hr_p90) * 1000, 2) AS chuva_p90_mm
FROM
  `{TABELA_WEATHERNEXT}` AS t,
  t.forecast AS f,
  ultima_rodada AS u
WHERE
  t.init_time = u.max_init
  AND t.init_time >= TIMESTAMP_SUB(CURRENT_TIMESTAMP(), INTERVAL 12 HOUR)
  AND ST_DISTANCE(t.geography, ST_GEOGPOINT({LON}, {LAT})) < 15000
  AND f.hours <= 168
GROUP BY t.init_time, f.time, f.hours
ORDER BY f.time ASC
"""

query_job = client.query(QUERY)
resultados = [dict(row) for row in query_job]

with open("previsao_jf.json", "w", encoding="utf-8") as f:
    json.dump(resultados, f, ensure_ascii=False, indent=2)

# 2. Puxa Benchmark (7 modelos globais) + Observação Real via Open-Meteo (100% grátis, sem chave)
def fetch_json(url):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "PrevisaoJF/1.0"})
        with urllib.request.urlopen(req, timeout=25) as resp:
            return json.loads(resp.read().decode("utf-8"))
    except Exception as e:
        print(f"Aviso: falha ao consultar Open-Meteo: {e}")
        return None

benchmark = {}
om_url = (
    f"https://api.open-meteo.com/v1/forecast?latitude={LAT}&longitude={LON}"
    "&hourly=temperature_2m,precipitation,wind_speed_10m"
    "&models=ecmwf_ifs025,ecmwf_aifs025_single,gfs_seamless,icon_seamless,gem_seamless,arpege_world,jma_seamless"
    "&past_days=3&forecast_days=7&timezone=UTC"
)
om_data = fetch_json(om_url)
if om_data and "hourly" in om_data:
    benchmark = om_data["hourly"]
    with open("benchmark.json", "w", encoding="utf-8") as f:
        json.dump(benchmark, f, ensure_ascii=False)

# 3. Atualiza histórico resumido (últimas 30 rodadas)
if resultados:
    init_time = resultados[0]["init_time"]
    prox24 = resultados[:24]
    temps24 = [r["temp_c"] for r in prox24 if r["temp_c"] is not None]
    chuva24 = round(sum((r["chuva_mm"] or 0) for r in prox24), 1)
    entrada_hist = {
        "init_time": init_time,
        "salvo_em": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "min_24h": min(temps24) if temps24 else None,
        "max_24h": max(temps24) if temps24 else None,
        "chuva_24h": chuva24,
    }
    historico = []
    if os.path.exists("historico.json"):
        try:
            with open("historico.json", "r", encoding="utf-8") as f:
                historico = json.load(f)
        except Exception:
            historico = []
    if not historico or historico[0].get("init_time") != init_time:
        historico.insert(0, entrada_hist)
        historico = historico[:30]
        with open("historico.json", "w", encoding="utf-8") as f:
            json.dump(historico, f, ensure_ascii=False, indent=2)

# 4. Salva snapshot por hora (para estabilidade e verificação científica)
hist_rodadas = []
if os.path.exists("historico_rodadas.json"):
    try:
        with open("historico_rodadas.json", "r", encoding="utf-8") as f:
            hist_rodadas = json.load(f)
    except Exception:
        hist_rodadas = []

if resultados:
    init_time = resultados[0]["init_time"]
    if not hist_rodadas or hist_rodadas[0].get("init_time") != init_time:
        snapshot = {
            "init_time": init_time,
            "pontos": [
                {
                    "t": r["forecast_time"],
                    "h": r["lead_hours"],
                    "temp": r["temp_c"],
                    "p10": r["temp_p10_c"],
                    "p90": r["temp_p90_c"],
                    "chuva": r["chuva_mm"],
                    "vento": r["vento_kmh"],
                }
                for r in resultados
            ],
        }
        hist_rodadas.insert(0, snapshot)
        hist_rodadas = hist_rodadas[:20]
        with open("historico_rodadas.json", "w", encoding="utf-8") as f:
            json.dump(hist_rodadas, f, ensure_ascii=False)

# 5. Calcula Verificação (MAE, Viés, Calibração p10-p90, Chuva e Degradação)
obs_map = {}
if benchmark and "time" in benchmark:
    times = benchmark["time"]
    t_key = "temperature_2m_ecmwf_ifs025" if "temperature_2m_ecmwf_ifs025" in benchmark else "temperature_2m"
    p_key = "precipitation_ecmwf_ifs025" if "precipitation_ecmwf_ifs025" in benchmark else "precipitation"
    now_iso = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:00")
    for i, ts in enumerate(times):
        if ts <= now_iso:
            obs_map[ts + ":00Z"] = {
                "temp": benchmark.get(t_key, [None])[i],
                "chuva": benchmark.get(p_key, [None])[i],
            }

erros_temp = []
vies_temp = []
dentro_p10_p90 = 0
total_calibracao = 0
hits = misses = false_alarms = correct_neg = 0
degradacao = {"24h": [], "48h": [], "72h+": []}

for rod in hist_rodadas:
    for pt in rod.get("pontos", []):
        obs = obs_map.get(pt["t"])
        if not obs or obs["temp"] is None or pt["temp"] is None:
            continue
        diff = pt["temp"] - obs["temp"]
        erros_temp.append(abs(diff))
        vies_temp.append(diff)
        if pt["p10"] is not None and pt["p90"] is not None:
            total_calibracao += 1
            if pt["p10"] <= obs["temp"] <= pt["p90"]:
                dentro_p10_p90 += 1
        if pt["h"] <= 24:
            degradacao["24h"].append(abs(diff))
        elif pt["h"] <= 48:
            degradacao["48h"].append(abs(diff))
        else:
            degradacao["72h+"].append(abs(diff))
        if obs["chuva"] is not None and pt["chuva"] is not None:
            prev_ch = pt["chuva"] >= 0.2
            real_ch = obs["chuva"] >= 0.2
            if prev_ch and real_ch: hits += 1
            elif prev_ch and not real_ch: false_alarms += 1
            elif not prev_ch and real_ch: misses += 1
            else: correct_neg += 1

def media(lst):
    return round(sum(lst) / len(lst), 2) if lst else None

verificacao = {
    "amostras": len(erros_temp),
    "mae_temp": media(erros_temp),
    "bias_temp": media(vies_temp),
    "calibracao_p10_p90_pct": round((dentro_p10_p90 / total_calibracao) * 100, 1) if total_calibracao else None,
    "chuva": {"hits": hits, "false_alarms": false_alarms, "misses": misses, "correct_neg": correct_neg},
    "degradacao_mae": {k: media(v) for k, v in degradacao.items()},
}

with open("verificacao.json", "w", encoding="utf-8") as f:
    json.dump(verificacao, f, ensure_ascii=False, indent=2)

print(f"Concluído: {len(resultados)} registros, {len(erros_temp)} pares verificados.")
