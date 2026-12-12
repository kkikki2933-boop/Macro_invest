// Finnhub 시장 뉴스 프록시: /api/news
module.exports = async (req, res) => {
  if (!process.env.FINNHUB_API_KEY) return res.status(500).json({ error: "FINNHUB_API_KEY 미설정" });
  const url = "https://finnhub.io/api/v1/news?category=general&token=" + process.env.FINNHUB_API_KEY;
  try {
    const r = await fetch(url);
    if (!r.ok) return res.status(502).json({ error: "Finnhub 응답 오류 " + r.status });
    const j = await r.json();
    const items = j.slice(0, 60).map(n => ({
      title: n.headline, source: n.source, time: n.datetime * 1000,
      url: n.url, summary: n.summary
    }));
    res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate=600");
    res.status(200).json({ items });
  } catch (e) {
    res.status(500).json({ error: String(e) });
  }
};
