# Ativar o mapa e o GPS de entregas da PetLove

O código foi preparado para funcionar com Supabase + Vercel. Para ativar em produção, conclua os passos abaixo.

## 1. Atualizar o banco Supabase

1. Entre no projeto Supabase usado pela PetLove.
2. Abra **SQL Editor** e crie uma nova consulta.
3. Copie todo o conteúdo de `supabase/migrations/202612100001_delivery_tracking.sql` e execute.
4. Confirme que as tabelas `driver_sessions` e `delivery_locations` foram criadas.

Não execute novamente a migração inicial. Esta é uma migração adicional e não apaga pedidos existentes.

## 2. Criar as credenciais do entregador na Vercel

Em **Project → Settings → Environment Variables**, adicione:

- `DRIVER_EMAIL`: e-mail exclusivo do entregador.
- `DRIVER_PASSWORD`: senha forte, longa e exclusiva.
- `DRIVER_COOKIE_NAME`: `petlove_driver` (opcional; este é o padrão).

Não coloque essas credenciais em arquivos JavaScript ou no repositório. Salve e faça um novo **Redeploy**.

## 3. Publicar os arquivos

Envie os arquivos deste pacote para o mesmo projeto Vercel que já hospeda a PetLove. Preserve as variáveis de ambiente já existentes. Não substitua seu `.env` local por `.env.example`.

## 4. Preparar uma entrega

1. No painel administrativo, atualize o pedido para **Em separação** ou **Enviado/Em rota**.
2. Confirme que o pagamento está marcado como **Pago**. Só pedidos pagos e em um desses estados aparecem no painel do entregador.
3. No celular do entregador, abra `https://SEU-DOMINIO/entregador.html`.
4. Entre com as credenciais criadas na Vercel, selecione o pedido e toque em **Iniciar compartilhamento GPS**.
5. Permita o acesso à localização e mantenha a página aberta durante a entrega.

## 5. Acompanhar como cliente

Abra `https://SEU-DOMINIO/rastreio.html`, informe o código do pedido e aguarde a primeira posição. O mapa oferece camadas de ruas, satélite e híbrido e consulta a posição a cada 10 segundos.

## Limites importantes

- GPS no navegador exige HTTPS, permissão de localização e que a página do entregador permaneça ativa. Se o celular suspender/fechar a página, a transmissão pode parar.
- A posição é considerada desatualizada depois de 10 minutos sem atualização.
- O mapa usa Leaflet, OpenStreetMap e imagens/etiquetas Esri. A rota é uma estimativa do serviço público OSRM; não é navegação turn-by-turn e não tem garantia de disponibilidade. Para alto volume/uso comercial crítico, contrate serviços de mapas e rotas com SLA e revise os termos de uso.
- O endereço de entrega é enviado ao serviço de geocodificação para posicionar o destino. Considere isso na política de privacidade/LGPD e substitua por um geocodificador contratado se necessário.
- Ao concluir a entrega, o entregador deve tocar em **Encerrar compartilhamento GPS**. A localização deixa de aparecer ao cliente.
