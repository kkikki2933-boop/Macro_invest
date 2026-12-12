// FRED 지표 데이터 프록시: /api/fred?series=CPIAUCSL&units=pc1
const ALLOWED = new Set([
  "CPIAUCSL", "CPILFESL", "CUSR0000SAH1", "CPIENGSL", "CPIUFDSL",
  "UNRATE", "CES0500000003", "VIXCLS",
  "GACDFSA066MSFRBPHI", "GACDISA066MSFRBNY"
]);

module.exports = async (req, res) => {
  const { series, units = "lin" } = req.query;
  if (!ALLOWED.has(series)) return res.status(400).json({ error: "허용되지 않은 시리즈" });
  if (!["lin", "pc1"].includes(units)) return res.status(400).json({ error: "units 오류" });
  if (!process.env.FRED_API_KEY) return res.status(500).json({ error: "FRED_API_KEY 미설정" });

  const d = new Date();
  d.setFullYear(d.getFullYear() - 20);
  const start = d.toISOString().slice(0, 10);

  const url = "https://api.stlouisfed.org/fred/series/observations" +
    `?series_id=${series}&api_key=${process.env.FRED_API_KEY}&file_type=json` +
    `&observation_start=${start}&units=${units}`;

  try {
    const r = await fetch(url);
    if (!r.ok) return res.status(502).json({ error: "FRED 응답 오류 " + r.status });
    const j = await r.json();
    const data = (j.observations || [])
      .filter(o => o.value !== ".")
      .map(o => ({ x: Date.parse(o.date), y: parseFloat(o.value) }));
    // 일별(VIX)은 1시간, 월별은 6시간 캐시
    const ttl = series === "VIXCLS" ? 3600 : 21600;
    res.setHeader("Cache-Control", `s-maxage=${ttl}, stale-while-revalidate=86400`);
    res.status(200).json({ series, units, data });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
};
