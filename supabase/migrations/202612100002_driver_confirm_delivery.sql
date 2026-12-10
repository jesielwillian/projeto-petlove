-- Permite ao entregador finalizar somente pedidos pagos que ainda estejam em andamento.
-- A atualização do pedido, o evento de auditoria e o encerramento do GPS ocorrem
-- na mesma transação do PostgreSQL.
alter table public.orders
  add column if not exists delivered_at timestamptz,
  add column if not exists delivered_by text;

create or replace function public.finalize_delivery(
  p_order_code text,
  p_driver_email text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order public.orders%rowtype;
  v_now timestamptz := clock_timestamp();
begin
  if coalesce(trim(p_order_code), '') = '' or coalesce(trim(p_driver_email), '') = '' then
    return jsonb_build_object('ok', false, 'error', 'Pedido ou entregador inválido.');
  end if;

  select * into v_order
    from public.orders
   where code = upper(trim(p_order_code))
   for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Pedido não encontrado.');
  end if;

  if v_order.fulfillment_status = 'delivered' then
    return jsonb_build_object(
      'ok', true,
      'alreadyDelivered', true,
      'deliveredAt', v_order.delivered_at
    );
  end if;

  if v_order.payment_status <> 'paid'
     or v_order.fulfillment_status not in ('processing', 'shipped') then
    return jsonb_build_object(
      'ok', false,
      'error', 'Este pedido não está pago ou não pode mais ser finalizado pelo entregador.'
    );
  end if;

  update public.orders
     set fulfillment_status = 'delivered',
         delivered_at = v_now,
         delivered_by = lower(trim(p_driver_email))
   where id = v_order.id;

  insert into public.order_events (order_id, status, description, created_at)
  values (
    v_order.id,
    'delivered',
    'Entrega confirmada pelo entregador ' || lower(trim(p_driver_email)) || '.',
    v_now
  );

  update public.delivery_locations
     set active = false,
         updated_at = v_now
   where order_id = v_order.id;

  return jsonb_build_object('ok', true, 'alreadyDelivered', false, 'deliveredAt', v_now);
end;
$$;

revoke all on function public.finalize_delivery(text, text) from public;
revoke all on function public.finalize_delivery(text, text) from anon;
revoke all on function public.finalize_delivery(text, text) from authenticated;
grant execute on function public.finalize_delivery(text, text) to service_role;
