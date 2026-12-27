// 모든 데이터 요청을 처리하는 서버 함수 (파일 1개)
// /api/data?kind=fred&series=UNRATE | kind=market&symbol=%5EKS11 | kind=fg | kind=news

const FRED_OK = new Set([
  "CPIAUCSL", "CPILFESL", "CUSR0000SAH1", "CPIENGSL", "CPIUFDSL",
  "UNRATE", "CES0500000003", "VIXCLS",
  "GACDFSA066MSFRBPHI", "GACDISA066MSFRBNY",
  "WALCL", "RRPONTSYD", "WTREGEN", "WRESBAL", "BAMLH0A0HYM2", "BAMLC0A0CM"
]);
const MKT_OK = new Set(["^GSPC", "^IXIC", "^KS11", "^KQ11", "KRW=X", "JPY=X", "DX-Y.NYB"]);

async function fred(q) {
  const { series, units = "lin" } = q;
  if (!FRED_OK.has(series)) return [400, { error: "허용되지 않은 시리즈" }];
  if (!["lin", "pc1"].includes(units)) return [400, { error: "units 오류" }];
  if (!process.env.FRED_API_KEY) return [500, { error: "FRED_API_KEY 미설정" }];
  const d = new Date();
  d.setFullYear(d.getFullYear() - 20);
  const url = "https://api.stlouisfed.org/fred/series/observations" +
    `?series_id=${series}&api_key=${process.env.FRED_API_KEY}&file_type=json` +
    `&observation_start=${d.toISOString().slice(0, 10)}&units=${units}`;
  const r = await fetch(url);
  if (!r.ok) return [502, { error: "FRED 응답 오류 " + r.status }];
  const j = await r.json();
  const data = (j.observations || [])
    .filter(o => o.value !== ".")
    .map(o => ({ x: Date.parse(o.date), y: parseFloat(o.value) }));
  return [200, { series, data }, series === "VIXCLS" ? 3600 : 21600];
}

async function market(q) {
  const symbol = q.symbol;
  if (!MKT_OK.has(symbol)) return [400, { error: "허용되지 않은 심볼" }];
  const now = Math.floor(Date.now() / 1000);
  const url = "https://query1.finance.yahoo.com/v8/finance/chart/" + encodeURIComponent(symbol) +
    "?period1=" + (now - 20 * 366 * 86400) + "&period2=" + now + "&interval=1d";
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json" } });
  if (!r.ok) return [502, { error: "Yahoo 응답 오류 " + r.status }];
  const j = await r.json();
  const c = j.chart && j.chart.result && j.chart.result[0];
  if (!c) return [502, { error: "데이터 형식 오류" }];
  const ts = c.timestamp || [], cl = (c.indicators.quote[0] || {}).close || [];
  const data = [];
  for (let i = 0; i < ts.length; i++) {
    if (cl[i] != null) data.push({ x: ts[i] * 1000, y: Math.round(cl[i] * 100) / 100 });
  }
  return [200, { symbol, data }, 900];
}

async function fg() {
  const url = "https://production.dataviz.cnn.io/index/fearandgreed/graphdata/2020-07-15";
  const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json" } });
  if (!r.ok) return [502, { error: "CNN 응답 오류 " + r.status }];
  const j = await r.json();
  const rows = (j.fear_and_greed_historical && j.fear_and_greed_historical.data) || [];
  return [200, { data: rows.map(o => ({ x: o.x, y: Math.round(o.y * 10) / 10 })) }, 3600];
}

async function news() {
  if (!process.env.FINNHUB_API_KEY) return [500, { error: "FINNHUB_API_KEY 미설정" }];
  const r = await fetch("https://finnhub.io/api/v1/news?category=general&token=" + process.env.FINNHUB_API_KEY);
  if (!r.ok) return [502, { error: "Finnhub 응답 오류 " + r.status }];
  const j = await r.json();
  const items = j.slice(0, 60).map(n => ({
    title: n.headline, source: n.source, time: n.datetime * 1000, url: n.url, summary: n.summary
  }));
  return [200, { items }, 300];
}

module.exports = async (req, res) => {
  try {
    const k = req.query.kind;
    const fn = { fred, market, fg, news }[k];
    if (!fn) return res.status(400).json({ error: "kind 오류" });
    const out = await fn(req.query);
    if (out[2]) res.setHeader("Cache-Control", `s-maxage=${out[2]}, stale-while-revalidate=86400`);
    res.status(out[0]).json(out[1]);
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
};
