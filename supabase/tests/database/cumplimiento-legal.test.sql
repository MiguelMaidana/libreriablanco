begin;
select no_plan();

select is((select count(*) from pg_class where relnamespace='public'::regnamespace and relname in
 ('legal_receipts','legal_settings','non_working_days','complaints') and relrowsecurity),4::bigint,'RLS en las cuatro tablas');
select ok(not exists(
 select from (values ('anon'),('authenticated')) r(role_name)
 cross join (values ('legal_receipts'),('legal_settings'),('non_working_days'),('complaints')) t(tbl)
 where has_table_privilege(r.role_name,'public.'||t.tbl,'SELECT, INSERT, UPDATE, DELETE')
),'sin permisos directos');
select ok(not has_function_privilege('authenticated','public.legal_claim(uuid,uuid,integer,boolean)','EXECUTE'),'sin ejecución desde navegador');
select is((select count(*) from public.role_permissions rp join public.permissions p on p.id=rp.permission_id
 join public.roles r on r.id=rp.role_id where p.module='COMPLAINTS' and r.code='SUPER_ADMIN'),2::bigint,'superadmin puede ver y editar');
select ok(exists(select from pg_trigger where tgname='role_permissions_proteger_sistema' and tgenabled='O'),'protección restaurada');
select ok((select count(distinct year)=2 from public.non_working_days where year in(2026,2027)),'precarga de ambos años');
insert into public.categories(name,slug) values ('Prueba Legal','prueba-legal-pgtap');
insert into public.products(category_id,name,slug,price,promo_price,vat_rate,is_published)
 select id,x.slug,x.slug,x.price,x.promo,x.rate,true from public.categories cross join
 (values ('legal-uno',121,null::numeric,21),('legal-dos',130,110.50,10.5),('legal-tres',100,null,0),('legal-cuatro',10,null,21))
 as x(slug,price,promo,rate) where categories.slug='prueba-legal-pgtap';
select is((select array_agg(national_net_price order by price) from public.catalog_products where category_slug='prueba-legal-pgtap'),
 array[8.26,100,100,100]::numeric[],'netos con redondeo, oferta y exento');

insert into public.complaints(submission_id,full_name,document,phone,email,message)
values('aaba0000-0000-4000-8000-000000000001','Prueba Legal','00000000','1100000000','libro@pgtap.example','Prueba');
create temp table caso as select c.id,r.id recibo from public.complaints c join public.legal_receipts r on r.complaint_id=c.id
where submission_id='aaba0000-0000-4000-8000-000000000001';
select is((select count(*) from caso),1::bigint,'alta con una constancia');
select is(public.legal_claim((select recibo from caso),null,0,false),1,'primer intento');
select is(public.legal_claim((select recibo from caso),null,0,false),null::integer,'segundo reclamo del mismo intento rechazado');
select throws_ok($$select public.legal_update(gen_random_uuid(),1,'{}')$$,'P0001','admin_sin_permiso','actor inválido');
insert into auth.users(id,aud,role,email) values('aaba0000-0000-4000-8000-000000000002','authenticated','authenticated','legal@pgtap.example');
insert into public.admin_profiles(id,email,full_name,role_id,must_change_password)
select 'aaba0000-0000-4000-8000-000000000002','legal@pgtap.example','Admin Prueba',id,false from public.roles where code='SUPER_ADMIN';
select public.legal_update('aaba0000-0000-4000-8000-000000000002',(select version from public.legal_settings),
 '{"op":"save","day":"2028-02-29","reason":"Prueba","source":"local"}');
select ok(exists(select from public.non_working_days where day='2028-02-29'),'alta de inhábil');
select throws_ok($$select public.legal_update('aaba0000-0000-4000-8000-000000000002',-1,'{}')$$,'P0001','conflicto','versión obsoleta');
select public.legal_reply('aaba0000-0000-4000-8000-000000000002',(select id from caso),1,now(),current_date+21,(select version from public.legal_settings),true);
select is((select status from public.complaints where id=(select id from caso)),'answered','cierre');
select throws_ok($$select public.legal_reply('aaba0000-0000-4000-8000-000000000002',(select id from caso),1,now(),current_date+21,(select version from public.legal_settings),true)$$,'P0001','conflicto','sin doble cierre');
select ok((select deadline_provisional from public.complaints where id=(select id from caso)),'conserva carácter provisional al cerrar');
select public.legal_update('aaba0000-0000-4000-8000-000000000002',(select version from public.legal_settings),
 '{"op":"remove","day":"2028-02-29"}');
select is((select deadline from public.complaints where id=(select id from caso)),current_date+21,'editar calendario no mueve cierres');
update public.legal_receipts set state='uncertain' where id=(select recibo from caso);
select is(public.legal_claim((select recibo from caso),'aaba0000-0000-4000-8000-000000000002',1,false),null::integer,'incierto requiere verificación');
select is(public.legal_claim((select recibo from caso),'aaba0000-0000-4000-8000-000000000002',1,true),2,'reenvío manual verificado');
insert into public.roles (name,is_system) values ('QA Legal Sin edición',false);
insert into auth.users(id,aud,role,email) values('aaba0000-0000-4000-8000-000000000003','authenticated','authenticated','sinpermiso@pgtap.example');
insert into public.admin_profiles(id,email,full_name,role_id,must_change_password)
select 'aaba0000-0000-4000-8000-000000000003','sinpermiso@pgtap.example','Operador Prueba',id,false from public.roles where name='QA Legal Sin edición';
insert into public.role_permissions(role_id,permission_id) select r.id,p.id from public.roles r cross join public.permissions p
where r.name='QA Legal Sin edición' and p.module='COMPLAINTS';
delete from public.role_permissions where role_id=(select id from public.roles where name='QA Legal Sin edición')
and permission_id=(select id from public.permissions where module='COMPLAINTS' and action='EDIT');
select throws_ok($$select public.legal_claim((select recibo from caso),'aaba0000-0000-4000-8000-000000000003',2,true)$$,'P0001','admin_sin_permiso','se controla el permiso nuevamente');
select * from finish();
rollback;
