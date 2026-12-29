let DADOS_GLOBAIS = [];
let LIMITE_HORAS = 168;
let CHARTS = {};
let BENCHMARK_GLOBAL = null;
let VAR_DUELO = "temp";

function abrirAba(id, btn) {
  document.querySelectorAll(".tab-panel").forEach(el => el.classList.remove("active"));
  document.querySelectorAll(".tab-btn").forEach(el => el.classList.remove("active"));
  document.getElementById("aba-" + id).classList.add("active");
  btn.classList.add("active");
}

function alternarTema() {
  document.body.classList.toggle("light");
  const isLight = document.body.classList.contains("light");
  localStorage.setItem("tema_jf", isLight ? "light" : "dark");
  document.getElementById("btn-tema").textContent = isLight ? "Modo Escuro" : "Modo Claro";
  renderizarGraficos();
  carregarBenchmark();
}

function definirPeriodo(horas, btn) {
  LIMITE_HORAS = horas;
  btn.parentElement.querySelectorAll(".range-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  renderizarGraficos();
}

function mudarVariavelDuelo(variavel, btn) {
  VAR_DUELO = variavel;
  btn.parentElement.querySelectorAll(".range-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  renderizarDuelo();
}

function renderizarDuelo() {
  if (!BENCHMARK_GLOBAL || !DADOS_GLOBAIS.length) return;
  if (CHARTS.duelo) CHARTS.duelo.destroy();

  const isLight = document.body.classList.contains("light");
  const corTexto = isLight ? "#475569" : "#9ca3af";
  const corGrid = isLight ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.06)";

  const config = {
    temp:  { prefixo: "temperature_2m", wn: "temp_c",    titulo: "Duelo de Modelos: Temperatura (°C)", unidade: "°C",    tipo: "line" },
    chuva: { prefixo: "precipitation",  wn: "chuva_mm",  titulo: "Duelo de Modelos: Chuva (mm/h)",     unidade: " mm/h", tipo: "bar"  },
    vento: { prefixo: "wind_speed_10m", wn: "vento_kmh", titulo: "Duelo de Modelos: Vento (km/h)",     unidade: " km/h", tipo: "line" }
  }[VAR_DUELO];

  document.getElementById("titulo-duelo").textContent = config.titulo;

  const bm = BENCHMARK_GLOBAL;
  const modelos = [
    { id: "ecmwf",  col: `${config.prefixo}_ecmwf_ifs025`,         label: "ECMWF IFS",           cor: "#38bdf8", dash: [5, 4] },
    { id: "aifs",   col: `${config.prefixo}_ecmwf_aifs025_single`, label: "ECMWF AIFS (IA)",     cor: "#22d3ee", dash: [2, 2] },
    { id: "gfs",    col: `${config.prefixo}_gfs_seamless`,         label: "GFS (NOAA)",          cor: "#a78bfa", dash: [4, 3] },
    { id: "icon",   col: `${config.prefixo}_icon_seamless`,        label: "ICON (DWD Alemanha)", cor: "#34d399", dash: [] },
    { id: "gem",    col: `${config.prefixo}_gem_seamless`,         label: "GEM (Canadá)",        cor: "#f472b6", dash: [] },
    { id: "arpege", col: `${config.prefixo}_arpege_world`,         label: "ARPEGE (França)",     cor: "#facc15", dash: [6, 3] },
    { id: "jma",    col: `${config.prefixo}_jma_seamless`,         label: "JMA (Japão)",         cor: "#94a3b8", dash: [3, 3] }
  ];

  const mapas = {};
  modelos.forEach(m => { mapas[m.id] = {}; });
  (bm.time || []).forEach((t, i) => {
    const key = t.slice(0, 13);
    modelos.forEach(m => {
      if (bm[m.col]) mapas[m.id][key] = bm[m.col][i];
    });
  });

  const rec = DADOS_GLOBAIS.slice(0, 72);
  const labels = rec.map(d => formatarHoraBRT(d.forecast_time));
  const datasets = [
    {
      label: "WeatherNext 3 (Google IA)",
      data: rec.map(d => d[config.wn] ?? null),
      borderColor: "#fb923c",
      backgroundColor: "rgba(251,146,60,0.7)",
      borderWidth: 3,
      pointRadius: 0,
      tension: 0.35
    },
    ...modelos.map(m => ({
      label: m.label,
      data: rec.map(d => mapas[m.id][d.forecast_time.slice(0, 13)] ?? null),
      borderColor: m.cor,
      backgroundColor: m.cor,
      borderWidth: 1.8,
      borderDash: config.tipo === "line" ? m.dash : [],
      pointRadius: 0,
      tension: 0.35
    }))
  ];

  CHARTS.duelo = new Chart(document.getElementById("graficoDuelo"), {
    type: config.tipo,
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { color: corTexto, boxWidth: 12 } } },
      scales: {
        x: { ticks: { color: corTexto, maxTicksLimit: 8 }, grid: { color: corGrid } },
        y: {
          beginAtZero: VAR_DUELO !== "temp",
          ticks: { color: corTexto, callback: v => v + config.unidade },
          grid: { color: corGrid }
        }
      }
    }
  });
}

function parseDataSegura(str) {
  if (!str) return null;
  let s = String(str).trim().replace(" ", "T");
  if (/[+-]\d{2}$/.test(s)) s += ":00";
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function formatarHoraBRT(str) {
  const d = parseDataSegura(str);
  if (!d) return str;
  return d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"
  });
}

function apenasHoraBRT(str) {
  const d = parseDataSegura(str);
  if (!d) return "--:--";
  return d.toLocaleTimeString("pt-BR", {
    timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit"
  });
}

function horaIntBRT(str) {
  const d = parseDataSegura(str);
  if (!d) return 12;
  return Number(d.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false
  }));
}

function chaveDiaBRT(str) {
  const d = parseDataSegura(str);
  if (!d) return "Dia";
  return d.toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo", weekday: "short", day: "2-digit", month: "2-digit"
  });
}

function tituloDiaLongoBRT(str) {
  const d = parseDataSegura(str);
  if (!d) return "Dia";
  return d.toLocaleDateString("pt-BR", {
    timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "long"
  });
}

function iconeClima(chuvaMm, horaBRT) {
  const noite = horaBRT < 6 || horaBRT >= 18;
  if ((chuvaMm ?? 0) >= 8) return "⛈️";
  if ((chuvaMm ?? 0) >= 1.5) return "🌧️";
  if ((chuvaMm ?? 0) >= 0.2) return "🌦️";
  return noite ? "🌙" : "☀️";
}

function calcularUmidade(tempC, orvalhoC) {
  if (tempC == null || orvalhoC == null) return null;
  const a = 17.625, b = 243.04;
  const num = Math.exp((a * orvalhoC) / (b + orvalhoC));
  const den = Math.exp((a * tempC) / (b + tempC));
  return Math.min(100, Math.max(0, Math.round((num / den) * 100)));
}

function calcularSensacao(tempC, umid, ventoKmh) {
  if (tempC == null || umid == null) return tempC;
  const e = (umid / 100) * 6.105 * Math.exp((17.27 * tempC) / (237.7 + tempC));
  const ws = (ventoKmh ?? 0) / 3.6;
  return (tempC + 0.33 * e - 0.70 * ws - 4.00).toFixed(1);
}

function calcularSolJF(data = new Date()) {
  const lat = -21.76, lon = -43.35, tz = -3;
  const start = new Date(data.getFullYear(), 0, 0);
  const diaAno = Math.floor((data - start) / 86400000);
  const gamma = (2 * Math.PI / 365) * (diaAno - 1);
  const eqtime = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma) - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
  const decl = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma) - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma) - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  const latRad = lat * Math.PI / 180;
  const ha = Math.acos(Math.cos(90.833 * Math.PI / 180) / (Math.cos(latRad) * Math.cos(decl)) - Math.tan(latRad) * Math.tan(decl)) * 180 / Math.PI;
  const nascerMin = 720 - 4 * (lon + ha) - eqtime + tz * 60;
  const porMin = 720 - 4 * (lon - ha) - eqtime + tz * 60;
  const fmt = m => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(Math.round(m % 60)).padStart(2, "0")}`;
  return { nascer: fmt(nascerMin), por: fmt(porMin) };
}

function seloMomento(temp, umid, chuva, hora) {
  if ((chuva ?? 0) >= 2) return "Risco de chuva agora";
  if ((chuva ?? 0) >= 0.2) return "Chance de garoa";
  if (temp >= 30 && umid >= 55) return "Tempo abafado";
  if (temp >= 31) return "Calor intenso";
  if (umid != null && umid < 35) return "Ar seco";
  if (temp <= 16) return hora < 6 || hora >= 18 ? "Noite fria" : "Manhã fresca";
  if (hora >= 18 || hora < 6) return "Noite agradável";
  return "Tempo agradável";
}

function exportarCSV() {
  if (!DADOS_GLOBAIS.length) return;
  const cab = ["data_hora_brt", "temp_c", "temp_p10_c", "temp_p90_c", "chuva_mm", "chuva_p90_mm", "umidade_pct", "orvalho_c", "vento_kmh", "vento_p90_kmh"];
  const linhas = DADOS_GLOBAIS.map(d => {
    const u = calcularUmidade(d.temp_c, d.orvalho_c) ?? "";
    return [formatarHoraBRT(d.forecast_time), d.temp_c, d.temp_p10_c, d.temp_p90_c, d.chuva_mm ?? "", d.chuva_p90_mm ?? "", u, d.orvalho_c, d.vento_kmh ?? "", d.vento_p90_kmh ?? ""].join(";");
  });
  const blob = new Blob([[cab.join(";"), ...linhas].join("\n")], { type: "text/csv;charset=utf-8;" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "previsao_juiz_de_fora.csv";
  a.click();
}

function compartilhar() {
  const url = window.location.href;
  if (navigator.share) {
    navigator.share({ title: "Previsão do Tempo — Juiz de Fora", text: "Confira a previsão atualizada pelo Google WeatherNext 3:", url });
  } else {
    navigator.clipboard.writeText(url);
    alert("Link copiado para a área de transferência!");
  }
}

function gerarTextoDia(lista) {
  const minObj = lista.reduce((a, b) => (b.temp_c < a.temp_c ? b : a));
  const maxObj = lista.reduce((a, b) => (b.temp_c > a.temp_c ? b : a));
  const chuvaTotal = lista.reduce((s, x) => s + (x.chuva_mm ?? 0), 0);
  const chuvaP90Total = lista.reduce((s, x) => s + (x.chuva_p90_mm ?? 0), 0);
  const picoChuva = lista.reduce((a, b) => ((b.chuva_mm ?? 0) > (a.chuva_mm ?? 0) ? b : a));
  const umids = lista.map(x => calcularUmidade(x.temp_c, x.orvalho_c)).filter(v => v != null);
  const umidMed = umids.length ? Math.round(umids.reduce((a, b) => a + b, 0) / umids.length) : null;
  const ventoMed = (lista.reduce((s, x) => s + (x.vento_kmh ?? 0), 0) / lista.length).toFixed(1);
  const rajadaMax = Math.max(...lista.map(x => x.vento_p90_kmh ?? x.vento_kmh ?? 0)).toFixed(1);

  let fraseChuva = "Não há previsão de chuva significativa.";
  if (chuvaTotal >= 20) fraseChuva = `Atenção para chuva forte: acumulado estimado em ${chuvaTotal.toFixed(1)} mm (até ${chuvaP90Total.toFixed(1)} mm no cenário mais chuvoso), com pico perto de ${apenasHoraBRT(picoChuva.forecast_time)}.`;
  else if (chuvaTotal >= 5) fraseChuva = `Chuva moderada prevista (~${chuvaTotal.toFixed(1)} mm; máx. provável ${chuvaP90Total.toFixed(1)} mm), mais intensa perto de ${apenasHoraBRT(picoChuva.forecast_time)}.`;
  else if (chuvaTotal >= 0.2) fraseChuva = `Chuva fraca prevista (~${chuvaTotal.toFixed(1)} mm; máx. provável ${chuvaP90Total.toFixed(1)} mm), especialmente perto de ${apenasHoraBRT(picoChuva.forecast_time)}.`;
  else if (chuvaP90Total >= 1) fraseChuva = `Tempo seco na maioria dos cenários, com possibilidade isolada de até ${chuvaP90Total.toFixed(1)} mm.`;

  return {
    texto: `A temperatura varia entre ${minObj.temp_c.toFixed(1)} °C (${apenasHoraBRT(minObj.forecast_time)}) e ${maxObj.temp_c.toFixed(1)} °C (${apenasHoraBRT(maxObj.forecast_time)}). ${fraseChuva} Ventos médios de ${ventoMed} km/h com rajadas prováveis de até ${rajadaMax} km/h.${umidMed != null ? ` Umidade média em torno de ${umidMed}%.` : ""}`,
    minT: minObj.temp_c.toFixed(1),
    maxT: maxObj.temp_c.toFixed(1),
    chuvaTotal: chuvaTotal.toFixed(1),
    ventoMed,
    icone: iconeClima(Math.max(...lista.map(x => x.chuva_mm ?? 0)), 12)
  };
}

function renderizarGraficos() {
  if (!DADOS_GLOBAIS.length) return;
  const dados = DADOS_GLOBAIS.slice(0, LIMITE_HORAS);
  const labels = dados.map(d => formatarHoraBRT(d.forecast_time));
  const isLight = document.body.classList.contains("light");
  const corTexto = isLight ? "#475569" : "#9ca3af";
  const corGrid = isLight ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.06)";

  ["temp", "chuva", "umid", "vento"].forEach(k => { if (CHARTS[k]) CHARTS[k].destroy(); });

  CHARTS.temp = new Chart(document.getElementById("graficoTemp"), {
    type: "line",
    data: {
      labels,
      datasets: [
        { label: "Máx. provável (°C)", data: dados.map(d => d.temp_p90_c), borderColor: "rgba(251,146,60,0.4)", borderWidth: 1, borderDash: [4, 4], pointRadius: 0, tension: 0.35 },
        { label: "Temperatura média (°C)", data: dados.map(d => d.temp_c), borderColor: "#fb923c", backgroundColor: "rgba(251,146,60,0.14)", borderWidth: 2.5, pointRadius: 0, fill: "-1", tension: 0.35 },
        { label: "Mín. provável (°C)", data: dados.map(d => d.temp_p10_c), borderColor: "rgba(56,189,248,0.45)", borderWidth: 1, borderDash: [4, 4], pointRadius: 0, fill: "-1", backgroundColor: "rgba(56,189,248,0.08)", tension: 0.35 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { color: corTexto } } },
      scales: { x: { ticks: { color: corTexto, maxTicksLimit: 8 }, grid: { color: corGrid } }, y: { ticks: { color: corTexto, callback: v => v + "°C" }, grid: { color: corGrid } } }
    }
  });

  CHARTS.chuva = new Chart(document.getElementById("graficoChuva"), {
    type: "bar",
    data: {
      labels,
      datasets: [
        { label: "Chuva média (mm/h)", data: dados.map(d => d.chuva_mm ?? 0), backgroundColor: "rgba(59,130,246,0.85)", borderRadius: 4 },
        { label: "Chuva máx. provável (mm/h)", data: dados.map(d => d.chuva_p90_mm ?? 0), backgroundColor: "rgba(129,140,248,0.35)", borderRadius: 4 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { color: corTexto } } },
      scales: { x: { ticks: { color: corTexto, maxTicksLimit: 8 }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: corTexto, callback: v => v + " mm" }, grid: { color: corGrid } } }
    }
  });

  CHARTS.umid = new Chart(document.getElementById("graficoUmidade"), {
    type: "line",
    data: {
      labels,
      datasets: [{ label: "Umidade (%)", data: dados.map(d => calcularUmidade(d.temp_c, d.orvalho_c)), borderColor: "#10b981", backgroundColor: "rgba(16,185,129,0.14)", borderWidth: 2, pointRadius: 0, fill: true, tension: 0.35 }]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      plugins: { legend: { display: false } },
      scales: { x: { ticks: { color: corTexto, maxTicksLimit: 6 }, grid: { display: false } }, y: { min: 0, max: 100, ticks: { color: corTexto, callback: v => v + "%" }, grid: { color: corGrid } } }
    }
  });

  CHARTS.vento = new Chart(document.getElementById("graficoVento"), {
    type: "line",
    data: {
      labels,
      datasets: [
        { label: "Vento médio (km/h)", data: dados.map(d => d.vento_kmh ?? null), borderColor: "#0ea5e9", backgroundColor: "rgba(14,165,233,0.15)", borderWidth: 2, pointRadius: 0, fill: true, tension: 0.35 },
        { label: "Rajada provável (km/h)", data: dados.map(d => d.vento_p90_kmh ?? null), borderColor: "rgba(236,72,153,0.7)", borderWidth: 1.5, borderDash: [4, 4], pointRadius: 0, tension: 0.35 }
      ]
    },
    options: {
      responsive: true, maintainAspectRatio: false,
      interaction: { mode: "index", intersect: false },
      plugins: { legend: { labels: { color: corTexto } } },
      scales: { x: { ticks: { color: corTexto, maxTicksLimit: 6 }, grid: { display: false } }, y: { beginAtZero: true, ticks: { color: corTexto, callback: v => v + " km/h" }, grid: { color: corGrid } } }
    }
  });
}

async function carregarBenchmark() {
  const isLight = document.body.classList.contains("light");
  const corTexto = isLight ? "#475569" : "#9ca3af";
  const corGrid = isLight ? "rgba(15,23,42,0.08)" : "rgba(255,255,255,0.06)";

  ["degradacao", "flipflop"].forEach(k => { if (CHARTS[k]) CHARTS[k].destroy(); });

  // 1. Métricas de Verificação
  try {
    const vRes = await fetch("verificacao.json?v=" + Date.now());
    if (vRes.ok) {
      const v = await vRes.json();
      document.getElementById("ver-mae").textContent = v.mae_temp != null ? `${v.mae_temp} °C` : "--";
      document.getElementById("ver-amostras").textContent = v.amostras ? `${v.amostras} horas comparadas` : "Acúmulo iniciado (aguarde 24h)";
      document.getElementById("ver-bias").textContent = v.bias_temp != null ? `${v.bias_temp > 0 ? "+" : ""}${v.bias_temp} °C` : "--";
      document.getElementById("ver-calib").textContent = v.calibracao_p10_p90_pct != null ? `${v.calibracao_p10_p90_pct}%` : "--";
      if (v.chuva) {
        document.getElementById("ver-chuva-hits").textContent = `${v.chuva.hits} / ${v.chuva.false_alarms} / ${v.chuva.misses}`;
      }
      if (v.degradacao_mae) {
        CHARTS.degradacao = new Chart(document.getElementById("graficoDegradacao"), {
          type: "bar",
          data: {
            labels: ["Até 24h", "24h – 48h", "72h+"],
            datasets: [{ label: "Erro Médio (°C)", data: [v.degradacao_mae["24h"] ?? 0, v.degradacao_mae["48h"] ?? 0, v.degradacao_mae["72h+"] ?? 0], backgroundColor: ["#34d399", "#fbbf24", "#f87171"], borderRadius: 6 }]
          },
          options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { x: { ticks: { color: corTexto } }, y: { beginAtZero: true, ticks: { color: corTexto, callback: x => x + "°C" }, grid: { color: corGrid } } } }
        });
      }
    }
  } catch (_) {}

  // 2. Duelo de Modelos (Temperatura, Chuva e Vento)
  try {
    const bRes = await fetch("benchmark.json?v=" + Date.now());
    if (bRes.ok && DADOS_GLOBAIS.length) {
      BENCHMARK_GLOBAL = await bRes.json();
      renderizarDuelo();
    }
  } catch (_) {}

  // 3. Flip-Flop
  try {
    const hRes = await fetch("historico.json?v=" + Date.now());
    if (hRes.ok) {
      const hist = await hRes.json();
      const rev = [...hist].reverse();
      CHARTS.flipflop = new Chart(document.getElementById("graficoFlipFlop"), {
        type: "line",
        data: {
          labels: rev.map(h => formatarHoraBRT(h.init_time)),
          datasets: [
            { label: "Máx 24h (°C)", data: rev.map(h => h.max_24h), borderColor: "#fb923c", tension: 0.3 },
            { label: "Chuva 24h (mm)", data: rev.map(h => h.chuva_24h), borderColor: "#60a5fa", tension: 0.3 }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { color: corTexto } } }, scales: { x: { ticks: { color: corTexto, maxTicksLimit: 6 } }, y: { ticks: { color: corTexto }, grid: { color: corGrid } } } }
      });
    }
  } catch (_) {}

  // 4. Tabela de Extremos
  if (DADOS_GLOBAIS.length) {
    const grupos = {};
    DADOS_GLOBAIS.forEach(d => {
      const k = chaveDiaBRT(d.forecast_time);
      if (!grupos[k]) grupos[k] = [];
      grupos[k].push(d);
    });
    const extremos = [];
    Object.entries(grupos).forEach(([dia, lista]) => {
      const ch = lista.reduce((s, x) => s + (x.chuva_mm ?? 0), 0);
      const maxT = Math.max(...lista.map(x => x.temp_c));
      const minT = Math.min(...lista.map(x => x.temp_c));
      const raj = Math.max(...lista.map(x => x.vento_p90_kmh ?? x.vento_kmh ?? 0));
      if (ch >= 15) extremos.push([dia, "Chuva forte acumulada", `${ch.toFixed(1)} mm`, ch >= 35 ? "Alto" : "Moderado"]);
      if (maxT >= 32) extremos.push([dia, "Calor acentuado", `${maxT.toFixed(1)} °C`, maxT >= 35 ? "Alto" : "Moderado"]);
      if (minT <= 12) extremos.push([dia, "Frio acentuado", `${minT.toFixed(1)} °C`, minT <= 8 ? "Alto" : "Moderado"]);
      if (raj >= 35) extremos.push([dia, "Rajadas fortes", `${raj.toFixed(1)} km/h`, raj >= 50 ? "Alto" : "Moderado"]);
    });
    document.getElementById("tabela-extremos").innerHTML = extremos.length
      ? extremos.map(e => `<tr><td>${e[0]}</td><td>${e[1]}</td><td><strong>${e[2]}</strong></td><td class="rain-pill">${e[3]}</td></tr>`).join("")
      : `<tr><td colspan="4" class="muted-cell">Nenhum evento extremo previsto para os próximos dias.</td></tr>`;
  }
}

async function carregarDados() {
  if (localStorage.getItem("tema_jf") === "light") {
    document.body.classList.add("light");
    document.getElementById("btn-tema").textContent = "Modo Escuro";
  }

  try {
    const res = await fetch("previsao_jf.json?v=" + Date.now());
    const dados = await res.json();
    if (!dados.length) throw new Error("Arquivo vazio");
    DADOS_GLOBAIS = dados;

    const initDate = parseDataSegura(dados[0].init_time);
    const horasAtras = initDate ? Math.round((Date.now() - initDate.getTime()) / 3600000) : 0;
    document.getElementById("subtitulo").textContent = `Rodada do modelo: ${formatarHoraBRT(dados[0].init_time)} (BRT)`;
    document.getElementById("badge-rodada").textContent = `${dados.length} horas previstas`;

    // Alertas automáticos
    const alertas = [];
    if (horasAtras >= 6) alertas.push({ msg: `Aviso: a última atualização do modelo tem ${horasAtras} horas.`, danger: false });
    const prox24 = dados.slice(0, 24);
    const chuvaMaxH = Math.max(...prox24.map(d => d.chuva_mm ?? 0));
    const rajadaMax24 = Math.max(...prox24.map(d => d.vento_p90_kmh ?? d.vento_kmh ?? 0));
    const tempMax24 = Math.max(...prox24.map(d => d.temp_c));
    const umidMin24 = Math.min(...prox24.map(d => calcularUmidade(d.temp_c, d.orvalho_c) ?? 100));

    if (chuvaMaxH >= 10) alertas.push({ msg: `Alerta de chuva forte nas próximas 24h (pico estimado de ${chuvaMaxH.toFixed(1)} mm/h).`, danger: true });
    if (rajadaMax24 >= 40) alertas.push({ msg: `Alerta de rajadas fortes: vento pode atingir até ${rajadaMax24.toFixed(1)} km/h nas próximas 24h.`, danger: true });
    if (tempMax24 >= 34) alertas.push({ msg: `Calor extremo previsto: máxima de ${tempMax24.toFixed(1)} °C nas próximas 24h.`, danger: false });
    if (umidMin24 < 30) alertas.push({ msg: `Umidade baixa prevista: mínima de ${umidMin24}% nas próximas 24h.`, danger: false });

    document.getElementById("alertas-container").innerHTML = alertas
      .map(a => `<div class="alert-banner ${a.danger ? "danger" : ""}">${a.msg}</div>`).join("");

    // Cards principais
    const p = dados[0];
    const temps24 = prox24.map(d => d.temp_c);
    const chuva24 = prox24.reduce((s, d) => s + (d.chuva_mm ?? 0), 0);
    const chuva24P90 = prox24.reduce((s, d) => s + (d.chuva_p90_mm ?? 0), 0);
    const umidAtual = calcularUmidade(p.temp_c, p.orvalho_c);
    const sensacao = calcularSensacao(p.temp_c, umidAtual, p.vento_kmh);
    const sol = calcularSolJF();

    document.getElementById("pill-momento").textContent = `${iconeClima(p.chuva_mm, horaIntBRT(p.forecast_time))} ${seloMomento(p.temp_c, umidAtual, p.chuva_mm, horaIntBRT(p.forecast_time))}`;
    document.getElementById("pill-sol").textContent = `🌅 Nascer ${sol.nascer} • 🌇 Pôr ${sol.por}`;

    document.getElementById("card-temp").textContent = `${p.temp_c} °C`;
    document.getElementById("card-temp-faixa").textContent = `Provável: ${p.temp_p10_c}° a ${p.temp_p90_c}°`;
    document.getElementById("card-max-min").textContent = `${Math.max(...temps24).toFixed(1)}° / ${Math.min(...temps24).toFixed(1)}°`;
    document.getElementById("card-sensacao").textContent = `Sensação aprox.: ${sensacao} °C`;
    document.getElementById("card-chuva").textContent = p.chuva_mm != null ? `${chuva24.toFixed(1)} mm` : "--";
    document.getElementById("card-chuva-p90").textContent = p.chuva_p90_mm != null ? `Máx. provável: ${chuva24P90.toFixed(1)} mm` : "--";
    document.getElementById("card-umidade").textContent = umidAtual !== null ? `${umidAtual}%` : "--";
    document.getElementById("card-orvalho").textContent = `Orvalho: ${p.orvalho_c} °C`;
    document.getElementById("card-vento").textContent = p.vento_kmh != null ? `${p.vento_kmh} km/h` : "--";
    document.getElementById("card-vento-p90").textContent = p.vento_p90_kmh != null ? `Rajada provável: ${p.vento_p90_kmh} km/h` : "--";

    // Agrupa por dia
    const grupos = {};
    dados.forEach(d => {
      const k = chaveDiaBRT(d.forecast_time);
      if (!grupos[k]) grupos[k] = [];
      grupos[k].push(d);
    });
    const listasDias = Object.values(grupos);
    if (listasDias.length >= 2) {
      const maxHoje = Math.max(...listasDias[0].map(x => x.temp_c));
      const maxAman = Math.max(...listasDias[1].map(x => x.temp_c));
      const diff = (maxAman - maxHoje).toFixed(1);
      const comp = Number(diff) > 0 ? `${diff} °C mais quente` : Number(diff) < 0 ? `${Math.abs(diff)} °C mais fresco` : "com temperatura semelhante";
      document.getElementById("pill-comparativo").textContent = `📊 Amanhã tende a ser ${comp} que hoje`;
    }

    // Cards diários
    document.getElementById("resumo-dias").innerHTML = Object.entries(grupos).map(([dia, lista]) => {
      const ts = lista.map(x => x.temp_c);
      const ch = lista.reduce((s, x) => s + (x.chuva_mm ?? 0), 0).toFixed(1);
      const picoCh = Math.max(...lista.map(x => x.chuva_mm ?? 0));
      const vMed = (lista.reduce((s, x) => s + (x.vento_kmh ?? 0), 0) / lista.length).toFixed(1);
      return `<div class="day-card"><div class="day-icon">${iconeClima(picoCh, 12)}</div><div class="day-name">${dia}</div><div class="day-temp"><span class="min">${Math.min(...ts).toFixed(1)}°</span> / <span class="max">${Math.max(...ts).toFixed(1)}°</span></div><div class="day-rain">Chuva: ${ch} mm</div><div class="day-wind">Vento: ${vMed} km/h</div></div>`;
    }).join("");

    // Aba de texto
    document.getElementById("resumo-texto-lista").innerHTML = listasDias.map(lista => {
      const info = gerarTextoDia(lista);
      return `<article class="text-day-card"><div class="text-day-header"><div class="text-day-title">${info.icone} ${tituloDiaLongoBRT(lista[0].forecast_time)}</div><div class="text-day-badges"><span class="pill">${info.minT}°C a ${info.maxT}°C</span><span class="pill rain">Chuva: ${info.chuvaTotal} mm</span><span class="pill">Vento: ${info.ventoMed} km/h</span></div></div><p class="text-day-body">${info.texto}</p></article>`;
    }).join("");

    // Tabela
    document.getElementById("tabela-corpo").innerHTML = dados.map(d => {
      const u = calcularUmidade(d.temp_c, d.orvalho_c);
      const ico = iconeClima(d.chuva_mm, horaIntBRT(d.forecast_time));
      return `<tr><td>${ico} ${formatarHoraBRT(d.forecast_time)}</td><td><strong>${d.temp_c} °C</strong></td><td class="muted-cell">${d.temp_p10_c}° a ${d.temp_p90_c}°</td><td class="rain-pill">${d.chuva_mm != null ? d.chuva_mm + " mm/h" : "--"}</td><td class="muted-cell">${d.chuva_p90_mm != null ? d.chuva_p90_mm + " mm/h" : "--"}</td><td>${u !== null ? u + "%" : "--"}</td><td>${d.orvalho_c} °C</td><td>${d.vento_kmh != null ? d.vento_kmh + " km/h" : "--"}</td><td class="muted-cell">${d.vento_p90_kmh != null ? d.vento_p90_kmh + " km/h" : "--"}</td></tr>`;
    }).join("");

    renderizarGraficos();

    // Histórico
    try {
      const hRes = await fetch("historico.json?v=" + Date.now());
      if (hRes.ok) {
        const hist = await hRes.json();
        document.getElementById("tabela-historico").innerHTML = hist.map(h =>
          `<tr><td>${formatarHoraBRT(h.init_time)}</td><td>${h.min_24h ?? "--"} °C</td><td>${h.max_24h ?? "--"} °C</td><td class="rain-pill">${h.chuva_24h ?? "--"} mm</td></tr>`
        ).join("");
      }
    } catch (_) {}

    carregarBenchmark();
  } catch (err) {
    document.getElementById("subtitulo").textContent = "Erro ao carregar previsao_jf.json.";
    console.error(err);
  }
}

carregarDados();
