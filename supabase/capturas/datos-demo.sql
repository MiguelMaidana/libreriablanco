-- DATOS DE DEMOSTRACIÓN PARA CAPTURAS Y VIDEO. SOLO BASE LOCAL, DESPUÉS DE `supabase db reset` (con seed).
-- Todos los datos son ficticios. Nunca ejecutar en staging ni producción.
begin;

-- Nombres de catálogo realistas (ficticios) sobre los productos de ejemplo.
update public.products p set name = v.nombre, brand = v.marca
from (values
 ('producto-de-ejemplo-01','Cuaderno espiral A4 rayado 84 hojas','Rivadavia'),
 ('producto-de-ejemplo-02','Resaltadores pastel x6','Stabilo'),
 ('producto-de-ejemplo-03','Cartuchera de lona doble cierre','Mooving'),
 ('producto-de-ejemplo-04','Lápices de colores x24','Faber-Castell'),
 ('producto-de-ejemplo-05','Agenda 2027 semana a la vista','Monoblock'),
 ('producto-de-ejemplo-06','Carpeta N°3 con anillos','Éxito'),
 ('producto-de-ejemplo-07','Repuesto hojas N°3 rayadas x96','Rivadavia'),
 ('producto-de-ejemplo-08','Mochila escolar 16 pulgadas','Footy'),
 ('producto-de-ejemplo-09','Set de témperas x12','Alba'),
 ('producto-de-ejemplo-10','Block de dibujo N°5 blanco','El Nene'),
 ('producto-de-ejemplo-11','Bolígrafos azules x10','Bic')
) as v(slug,nombre,marca) where p.slug = v.slug;

-- Identificación legal y datos del emisor de ejemplo (la factura los copia al reservar el número).
update public.legal_settings set business_name='Titular de Librería Blanco (ejemplo)', tax_id='20123456786',
 address='Av. Murguiondo 1234, CABA (ejemplo)', area='Atención al cliente (ejemplo)',
 commercial_address='Av. Murguiondo 1234, CABA (ejemplo)', gross_income_registration='20123456786',
 activity_start='2017-04-04' where id=1;

-- Actor del equipo (sin contraseña: solo firma las operaciones de demostración).
insert into auth.users(id,aud,role,email) values
 ('dd000000-0000-4000-8000-000000000001','authenticated','authenticated','equipo-demo@libreriablanco.example');
insert into public.admin_profiles(id,email,full_name,role_id)
 select 'dd000000-0000-4000-8000-000000000001','equipo-demo@libreriablanco.example','Equipo de la librería',id
 from public.roles where code='SUPER_ADMIN';

insert into public.customers(id,first_name,last_name,email,phone) values
 ('dd000000-0000-4000-8000-000000000101','Ana','Gómez','ana.gomez@cliente.example','11 5555-1001'),
 ('dd000000-0000-4000-8000-000000000102','Martín','Pérez','martin.perez@cliente.example','11 5555-1002'),
 ('dd000000-0000-4000-8000-000000000103','Laura','Fernández','compras@papelerasur.example','11 5555-1003'),
 ('dd000000-0000-4000-8000-000000000104','Sofía','Romero','sofia.romero@cliente.example','11 5555-1004'),
 ('dd000000-0000-4000-8000-000000000105','Diego','Castro','diego.castro@cliente.example','11 5555-1005'),
 ('dd000000-0000-4000-8000-000000000106','Carla','Méndez','carla.mendez@cliente.example','11 5555-1006');

create temp table demo(n text, cliente text, estado text, medio text, pagado timestamptz, creado timestamptz,
 doc_tipo text, doc text, cond text, razon text, items text[], cancel text) on commit drop;
insert into demo values
 ('LB-2001','101','NEW','BANK_TRANSFER',null, now()-interval '2 hours',null,null,null,null,array['producto-de-ejemplo-01:2','producto-de-ejemplo-02:1'],null),
 ('LB-2002','102','CONFIRMED','BANK_TRANSFER',now()-interval '1 day',now()-interval '1 day 2 hours',null,null,null,null,array['producto-de-ejemplo-04:1','producto-de-ejemplo-10:2'],null),
 ('LB-2003','103','CONFIRMED','MERCADO_PAGO',now()-interval '1 day',now()-interval '1 day',
   'CUIT','30712345678','RESPONSABLE_INSCRIPTO','Papelera Sur S.A. (ejemplo)',array['producto-de-ejemplo-11:5','producto-de-ejemplo-07:3'],null),
 ('LB-2004','104','COMPLETED','BANK_TRANSFER',now()-interval '3 days',now()-interval '3 days 3 hours',null,null,null,null,array['producto-de-ejemplo-08:1'],null),
 ('LB-2005','105','CANCELLED','BANK_TRANSFER',now()-interval '2 days',now()-interval '2 days 1 hour',null,null,null,null,array['producto-de-ejemplo-05:1'],'El cliente pidió cancelar: compró en el local'),
 ('LB-2006','106','CONFIRMED','BANK_TRANSFER',now()-interval '5 hours',now()-interval '6 hours',null,null,null,null,array['producto-de-ejemplo-03:1','producto-de-ejemplo-09:1'],null),
 ('LB-2007','101','CANCELLED','MERCADO_PAGO',now()-interval '6 days',now()-interval '6 days',null,null,null,null,array['producto-de-ejemplo-06:2'],'Sin stock del color elegido');

insert into public.orders(id,client_request_id,customer_id,order_number,status,subtotal,total,payment_method,payment_confirmed_at,
 contact_first_name,contact_last_name,contact_email,contact_phone,billing_document_type,billing_document_number,
 billing_tax_condition,billing_business_name,created_at,completed_at,cancellation_reason)
select ('dd000000-0000-4000-8000-0000000002'||right(d.n,2))::uuid, gen_random_uuid(),
 ('dd000000-0000-4000-8000-000000000'||d.cliente)::uuid, d.n, d.estado, t.total, t.total, d.medio, d.pagado,
 c.first_name, c.last_name, c.email, c.phone, d.doc_tipo, d.doc, d.cond, d.razon, d.creado,
 case when d.estado='COMPLETED' then now()-interval '2 days' end, d.cancel
from demo d join public.customers c on c.id=('dd000000-0000-4000-8000-000000000'||d.cliente)::uuid
cross join lateral (select sum(p.price*split_part(i,':',2)::int) total from unnest(d.items) i
 join public.products p on p.slug=split_part(i,':',1)) t;

insert into public.order_items(order_id,product_id,product_name_snapshot,sku_snapshot,unit_price,quantity,subtotal,vat_rate_snapshot)
select ('dd000000-0000-4000-8000-0000000002'||right(d.n,2))::uuid, p.id, p.name, p.sku, p.price,
 split_part(i,':',2)::int, p.price*split_part(i,':',2)::int, p.vat_rate
from demo d cross join unnest(d.items) i join public.products p on p.slug=split_part(i,':',1);

-- Facturas autorizadas (homologación simulada): B para LB-2002 y A para LB-2003.
create function pg_temp.facturar(p_order uuid, p_tipo smallint, p_letra text, p_cae text) returns void language plpgsql as $$
declare r jsonb; o public.orders;
begin
 select * into o from public.orders where id=p_order;
 r := public.arca_reservar_factura('dd000000-0000-4000-8000-000000000001',p_order,'20123456786',1,p_tipo,0,
  jsonb_build_object('date',to_char(o.payment_confirmed_at,'YYYYMMDD'),'issuerCuit','20123456786',
   'issuerCondition','RESPONSABLE_INSCRIPTO','voucherType',p_letra,'pointOfSale',1,'voucherNumber',1,
   'documentType',case when o.billing_document_type='CUIT' then 80 else 99 end,
   'documentNumber',coalesce(o.billing_document_number,'0'),'businessName',o.billing_business_name,
   'condition',coalesce(o.billing_tax_condition,'CONSUMIDOR_FINAL'),'total',o.total,
   'items',(select jsonb_agg(jsonb_build_object('order_item_id',i.id,'description',i.product_name_snapshot,
     'quantity',i.quantity,'original_vat_rate',21,'applied_vat_rate',21,'subtotal',i.subtotal,
     'taxable_base',round(i.subtotal/1.21,2),'vat_amount',i.subtotal-round(i.subtotal/1.21,2),'exempt_amount',0))
     from public.order_items i where i.order_id=p_order)),false);
 perform public.arca_actualizar_intento('dd000000-0000-4000-8000-000000000001',(r->>'attempt_id')::uuid,'authorized',
  jsonb_build_object('cae',p_cae,'cae_expires_on',to_char(now()+interval '10 days','YYYY-MM-DD')));
end $$;
set local role service_role;
select pg_temp.facturar('dd000000-0000-4000-8000-000000000202',6::smallint,'B','76501234567890');
select pg_temp.facturar('dd000000-0000-4000-8000-000000000203',1::smallint,'A','76509876543210');
reset role;

-- LB-2004: facturado en caja con número de ticket.
insert into public.order_fiscal_events(order_id,actor_id,previous_state,next_state,receipt_number,created_at)
 values ('dd000000-0000-4000-8000-000000000204','dd000000-0000-4000-8000-000000000001',
 'pending','counter','B 0003-00039501',now()-interval '2 days');

-- Devoluciones: LB-2005 pendiente (transferencia) y LB-2007 hecha.
insert into public.order_refunds(order_id,amount,payment_method,status,created_by,created_at)
 select id,total,'BANK_TRANSFER','PENDING','dd000000-0000-4000-8000-000000000001',now()-interval '1 day'
 from public.orders where order_number='LB-2005';

-- Arrepentimiento pendiente y queja pendiente.
insert into public.withdrawal_requests(confirmation_code,order_number_entered,email,reason,created_at,order_id)
 select 'ARR-K7M4Q2XZ','LB-2004','sofia.romero@cliente.example','La mochila no tiene el tamaño que necesitaba.',
 now()-interval '20 hours',id from public.orders where order_number='LB-2004';
insert into public.complaints(submission_id,full_name,document,phone,email,message,created_at)
 values (gen_random_uuid(),'Diego Castro','28456789','11 5555-1005','diego.castro@cliente.example',
 'Fui a retirar mi pedido el sábado a las 12 y el local estaba cerrado, aunque la web decía que abría hasta las 13.',
 now()-interval '1 day');

-- Segunda sucursal (informativa) para las capturas de /contacto, pie y Configuración.
update public.settings set chilavert_branch_name='Sucursal Chilavert',
 chilavert_address='Av. Chilavert 6000, Villa Lugano, CABA (ejemplo)', chilavert_phone='+54 11 5555-0200 (ejemplo)',
 chilavert_opening_hours='Lunes a sábados de 9 a 13 (ejemplo)', chilavert_whatsapp_number='541155550200';

commit;
