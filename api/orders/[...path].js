// Rota explícita para endpoints aninhados de pedidos (ex.: /api/orders/:code/tracking).
// Reutiliza o handler central para manter autenticação e regras em um único lugar.
export { default } from "../[...path].js";
