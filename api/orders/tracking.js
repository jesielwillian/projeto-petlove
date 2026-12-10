// Endpoint estático: GET /api/orders/tracking?code=CODIGO
// Evita depender da captura de segmentos dinâmicos da Vercel.
export { default } from "../../[...path].js";
