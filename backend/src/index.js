import holdings from "./holdings.json";

const YAHOO = "https://query1.finance.yahoo.com/v7/finance/quote";

async function fetchQuotes(symbols) {
  const url = `${YAHOO}?symbols=${encodeURIComponent(symbols.join(","))}`;
  const r = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 BioETF159502 personal research app" }
  });
  if (!r.ok) throw new Error(`Yahoo quote HTTP ${r.status}`);
  const j = await r.json();
  return j?.quoteResponse?.result || [];
}

function nowIso() { return new Date().toISOString(); }

async function calculate(env) {
  if (!Array.isArray(holdings) || holdings.length !== 151) {
    return {
      status: "holdings_not_verified",
      returnPct: null,
      coveragePct: 0,
      updatedAt: nowIso(),
      provider: "Yahoo Finance unofficial quote endpoint",
      message: `当前持仓表为${Array.isArray(holdings) ? holdings.length : 0}只；必须先导入并核验完整151只及权重，禁止输出伪造涨幅。`,
      stocks: []
    };
  }

  const symbols = holdings.map(x => x.symbol);
  const quotes = await fetchQuotes([...symbols, "USDCNY=X"]);
  const map = new Map(quotes.map(q => [q.symbol, q]));
  const fxq = map.get("USDCNY=X");
  const fx = Number(fxq?.regularMarketPrice);
  const fxPrev = Number(fxq?.regularMarketPreviousClose);
  const validFx = fx > 0 && fxPrev > 0;
  let coveredWeight = 0;
  let weightedUsd = 0;
  const stocks = [];

  for (const h of holdings) {
    const q = map.get(h.symbol);
    const price = Number(q?.regularMarketPrice);
    const prev = Number(q?.regularMarketPreviousClose);
    const weight = Number(h.weight);
    const valid = price > 0 && prev > 0 && weight > 0 && q?.currency === "USD";
    if (!valid) continue;
    const change = price / prev - 1;
    coveredWeight += weight;
    weightedUsd += weight * change;
    stocks.push({
      symbol: h.symbol,
      name: h.name || h.symbol,
      weightPct: weight * 100,
      changePct: change * 100,
      contributionPct: weight * change * 100,
      price,
      quoteTime: q.regularMarketTime ? new Date(q.regularMarketTime * 1000).toISOString() : null
    });
  }

  const coveragePct = coveredWeight * 100;
  const enough = validFx && coveredWeight >= 0.99;
  const stockReturn = coveredWeight > 0 ? weightedUsd / coveredWeight : null;
  const fxReturn = validFx ? fx / fxPrev - 1 : null;
  const totalReturn = enough ? ((1 + stockReturn) * (1 + fxReturn) - 1) * 100 : null;
  stocks.sort((a, b) => Math.abs(b.contributionPct) - Math.abs(a.contributionPct));

  return {
    status: enough ? "ok" : "incomplete_quotes",
    returnPct: totalReturn,
    stockReturnPct: stockReturn == null ? null : stockReturn * 100,
    fxReturnPct: fxReturn == null ? null : fxReturn * 100,
    fx,
    coveragePct,
    updatedAt: nowIso(),
    provider: "Yahoo Finance unofficial quote endpoint",
    dataIsRealtime: false,
    message: enough
      ? "个人研究用途；行情可能延迟，非基金官方实时净值。"
      : "有效报价覆盖不足99%或汇率缺失；不输出完整组合涨幅。",
    stocks
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET,OPTIONS",
      "cache-control": "no-store"
    };
    if (request.method === "OPTIONS") return new Response(null, { headers });
    if (url.pathname === "/api/health") {
      return Response.json({ ok: true, holdingsCount: holdings.length, expected: 151 }, { headers });
    }
    if (url.pathname === "/api/latest") {
      const saved = await env.SNAPSHOTS.get("latest");
      return new Response(saved || JSON.stringify({
        status: "waiting_for_first_refresh", returnPct: null, coveragePct: 0,
        message: "等待后台首次计算。"
      }), { headers });
    }
    return new Response(JSON.stringify({ error: "not_found" }), { status: 404, headers });
  },

  async scheduled(controller, env, ctx) {
    try {
      const result = await calculate(env);
      await env.SNAPSHOTS.put("latest", JSON.stringify(result), { expirationTtl: 86400 });
    } catch (e) {
      const previous = await env.SNAPSHOTS.get("latest");
      const fallback = previous ? JSON.parse(previous) : {};
      fallback.status = "refresh_error";
      fallback.returnPct = null;
      fallback.updatedAt = nowIso();
      fallback.message = `本轮刷新失败：${String(e)}；旧数据不作为新行情。`;
      await env.SNAPSHOTS.put("latest", JSON.stringify(fallback), { expirationTtl: 86400 });
    }
  }
};
