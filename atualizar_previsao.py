import json
import os
from datetime import datetime, timezone
from google.cloud import bigquery

client = bigquery.Client.from_service_account_json("chave_conta_servico.json")

TABELA_WEATHERNEXT = "previsao-jf.weathernext_3.weathernext_3_0_0_0p1deg"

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
  AND ST_DISTANCE(
    t.geography,
    ST_GEOGPOINT(-43.35, -21.76)
  ) < 15000
  AND f.hours <= 168
GROUP BY
  t.init_time,
  f.time,
  f.hours
ORDER BY
  f.time ASC
"""

query_job = client.query(QUERY)
resultados = [dict(row) for row in query_job]

with open("previsao_jf.json", "w", encoding="utf-8") as f:
    json.dump(resultados, f, ensure_ascii=False, indent=2)

# Atualiza histórico resumido de rodadas (mantém as últimas 30 rodadas)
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

print(f"Arquivo previsao_jf.json gerado com {len(resultados)} registros.")
