// Endpoint explícito: GET /api/orders/tracking?code=CODIGO
// Encaminha para o handler central com uma URL canônica e preserva o código.
import handler from "../[...path].js";

export default async function trackingByQueryHandler(req, res) {
  const requestUrl = new URL(req.url || "/", "https://vercel.invalid");
  const rawCode = req.query?.code ?? requestUrl.searchParams.get("code");
  const code = Array.isArray(rawCode) ? rawCode[0] : rawCode;

  if (!code || typeof code !== "string" || !code.trim()) {
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ error: "Código do pedido não informado." }));
  }

  req.url = `/api/orders/tracking?code=${encodeURIComponent(code.trim())}`;
  req.query = { ...(req.query || {}), code: code.trim() };
  return handler(req, res);
}
