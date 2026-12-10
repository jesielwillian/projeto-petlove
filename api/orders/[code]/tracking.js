import handler from "../../[...path].js";

// Endpoint explícito para GET /api/orders/:code/tracking.
// A Vercel entrega o parâmetro dinâmico em req.query.code; normalizamos
// req.url antes de chamar o handler central para evitar diferenças de roteamento.
export default async function trackingHandler(req, res) {
  const rawCode = req.query?.code;
  const code = Array.isArray(rawCode) ? rawCode[0] : rawCode;

  if (!code || typeof code !== "string") {
    res.statusCode = 400;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({ error: "Código do pedido não informado." }));
  }

  req.url = `/api/orders/${encodeURIComponent(code)}/tracking`;
  return handler(req, res);
}
