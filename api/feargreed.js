// CNN Fear & Greed (비공식 엔드포인트라 형식이 바뀌거나 막힐 수 있음)
module.exports = async (req, res) => {
  const start = "2020-07-15"; // 이 엔드포인트가 안정적으로 주는 과거 범위
  const url = "https://production.dataviz.cnn.io/index/fearandgreed/graphdata/" + start;
  try {
    const r = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0", "Accept": "application/json" }
    });
    if (!r.ok) return res.status(502).json({ error: "CNN 응답 오류 " + r.status });
    const j = await r.json();
    const rows = (j.fear_and_greed_historical && j.fear_and_greed_historical.data) || [];
    const data = rows.map(o => ({ x: o.x, y: Math.round(o.y * 10) / 10 }));
    res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
    res.status(200).json({ series: "FG", data });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
};
