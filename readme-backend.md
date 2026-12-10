# PetLove — backend na Vercel + Supabase

O backend é executado em funções serverless da Vercel e usa o Supabase (PostgreSQL + Storage) como persistência. Nenhuma chave privada deve ser colocada no JavaScript do navegador.

## Rotas implementadas

- `GET /api/health`: diagnóstico básico.
- `GET /api/products`: catálogo ativo.
- `POST /api/coupons/validate`: valida PETLOVE10, BEMVINDO e FRETEZERO.
- `POST /api/shipping/quote`: opções estimadas de frete; não é cotação ao vivo de transportadora.
- `POST /api/orders`: valida cliente/endereço/carrinho, consulta os preços atuais no Supabase, recalcula descontos/frete/total, cria preferência no Mercado Pago e registra pedido + evento.
- `GET /api/orders/:code/tracking`: consulta pedido, histórico e última posição GPS recente.
- `/api/driver/*`: login separado, lista de pedidos pagos em preparação/rota e envio/encerramento de posição GPS.
- `POST /api/webhooks/mercadopago`: valida assinatura, consulta o pagamento diretamente no Mercado Pago e atualiza o pedido.
- `POST /api/contact`, `POST /api/newsletter`, `POST /api/bookings`, `POST /api/bot`.
- Rotas autenticadas `/api/admin/*`: painel, produtos, imagens, pedidos, arquivamento, agendamentos e mensagens.

## Variáveis da Vercel

Configure em **Project → Settings → Environment Variables** para Production (e Preview se necessário):

- `SUPABASE_URL`: URL do projeto Supabase.
- `SUPABASE_SECRET_KEY`: chave secreta `sb_secret_...`; alternativamente `SUPABASE_SERVICE_ROLE_KEY` legado. Nunca use a chave pública aqui.
- `PUBLIC_URL`: endereço HTTPS público da loja, sem barra final.
- `MERCADOPAGO_ACCESS_TOKEN`: access token da aplicação Mercado Pago (comece com credenciais de teste).
- `MP_WEBHOOK_SECRET`: segredo de assinatura configurado no painel Mercado Pago.
- `MP_WEBHOOK_URL`: `https://SEU-DOMINIO/api/webhooks/mercadopago`.
- `ADMIN_EMAIL` e `ADMIN_PASSWORD`: credenciais fortes para o primeiro acesso administrativo.
- `ADMIN_COOKIE_NAME`: opcional; padrão `petlove_admin`.
- `PETLOVE_GEMINI_API_KEY` e `GEMINI_MODEL`: opcionais para o PetBot.
- `SHIPPING_STANDARD_PRICE` e `SHIPPING_EXPRESS_PRICE`: opcionais; padrões 19.90 e 34.90.
- `PAYMENT_SUCCESS_URL`, `PAYMENT_FAILURE_URL`, `PAYMENT_PENDING_URL`: opcionais; URLs HTTPS de retorno.

Depois de salvar, faça **Redeploy** para aplicar as variáveis.

## Supabase

Execute uma única vez o SQL de `supabase/migrations/202611210001_initial_schema.sql` no SQL Editor do projeto correto. Ele cria as tabelas e o bucket `petlove-products`. O backend usa a chave secreta no servidor para acessar as tabelas protegidas por RLS.

Confirme que o catálogo possui produtos ativos e preços corretos antes de testar o checkout. O servidor nunca confia no preço enviado pelo navegador.

## Mercado Pago e webhook

1. Configure `MERCADOPAGO_ACCESS_TOKEN`, `MP_WEBHOOK_SECRET`, `PUBLIC_URL` e `MP_WEBHOOK_URL` na Vercel.
2. No painel do Mercado Pago, configure notificações de pagamento para a URL `MP_WEBHOOK_URL` e use o mesmo segredo em `MP_WEBHOOK_SECRET`.
3. Teste primeiro com credenciais e usuários de teste do Mercado Pago.
4. Confira no painel do provedor se PIX, cartão e boleto estão habilitados para a conta.
5. Só depois de validar o fluxo, troque para credenciais de produção.

O checkout é hospedado pelo Mercado Pago; a PetLove não recebe nem armazena número de cartão ou CVV. O pedido permanece pendente até o webhook autenticado confirmar o pagamento. Não simule confirmação manualmente.

## Limites operacionais importantes

- O cálculo de frete é uma estimativa fixa por modalidade e CEP válido; não consulta transportadora, não gera etiqueta e não garante prazo.
- Os cupons documentados são PETLOVE10 (10%), BEMVINDO (R$ 20) e FRETEZERO. O desconto PIX de 5% é aplicado quando não há cupom de desconto; os descontos não são acumulados.
- Antes de vender em produção, valide estoque, logística, política de troca, LGPD, backups, e-mail transacional, antifraude e regras fiscais.
- A assinatura do webhook é obrigatória. Se o segredo não estiver configurado, o checkout não cria cobranças.


## Rastreamento GPS do entregador

1. Execute `supabase/migrations/202612100001_delivery_tracking.sql` no SQL Editor do projeto Supabase depois da migração inicial.
2. Configure `DRIVER_EMAIL` e `DRIVER_PASSWORD` na Vercel com credenciais exclusivas do entregador (senha longa). Configure também `DRIVER_COOKIE_NAME` se desejar. Faça Redeploy.
3. O entregador acessa `https://SEU-DOMINIO/entregador.html` pelo celular, entra, seleciona um pedido pago em separação/rota e toca em **Iniciar compartilhamento GPS**. O navegador precisa permitir localização e o site precisa estar em HTTPS.
4. O cliente informa o código em `rastreio.html`. O mapa atualiza a cada 10 segundos, com camadas de ruas, satélite e híbrido. A rota é estimada pelo serviço público OSRM; não é uma navegação turn-by-turn nem possui SLA de produção.

O mapa usa Leaflet, OpenStreetMap e imagens/etiquetas Esri. O compartilhamento encerra quando o entregador toca em Encerrar; posições deixam de ser exibidas após 10 minutos sem atualização. O painel não transmite GPS em segundo plano se o navegador fechar ou suspender a página. Para operação em escala, configure provedor de mapas/rotas com SLA e revise termos, limites, privacidade e LGPD.
