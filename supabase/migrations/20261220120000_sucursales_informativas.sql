-- Sucursales informativas: datos públicos de Chilavert y enlaces manuales de Google Maps en la fila única `settings`.
-- Migración aditiva: columnas nullable, sin datos reales y sin tocar pedidos. Murguiondo sigue en las columnas existentes
-- (`branch_name`, `address`, `phone`, `opening_hours`, `whatsapp_number`). Las columnas nuevas heredan la RLS de lectura
-- pública de `settings`; no se agrega ningún permiso de escritura a `anon` ni a `authenticated`.
-- Aplicar en cada ambiente ANTES de desplegar el código que selecciona estas columnas (ver /build).

-- ---------------------------------------------------------------------------
-- Validador de enlaces manuales de Maps. Misma lista cerrada y mismo aceptar/rechazar que `utils/maps.ts`
-- (`esUrlMapsValida`): solo HTTPS, sin credenciales ni puerto, hosts de Google Maps listados y `maps.app.goo.gl`
-- con código. Estricto con la entrada recibida: no normaliza (la normalización vive en el formulario/acción).
-- ---------------------------------------------------------------------------
create function public.is_valid_maps_url(p_url text)
returns boolean language sql immutable parallel safe set search_path = '' as $$
  select p_url is not null
    and char_length(p_url) <= 500
    and p_url !~ '[[:cntrl:][:space:]]'
    -- Segmentos de punto (`..`, `.` o `%2e`): la URL se interpretaría con otra ruta que la validada.
    and p_url !~ '/(\.|%2[eE]){1,2}([/?#]|$)'
    and (
      p_url ~ '^https://(google\.com|www\.google\.com|maps\.google\.com|google\.com\.ar|www\.google\.com\.ar)/maps/'
      or p_url ~ '^https://maps\.app\.goo\.gl/[A-Za-z0-9_-]+/?([?#].*)?$'
    );
$$;

comment on function public.is_valid_maps_url(text) is 'Valida un enlace manual de Google Maps (HTTPS, hosts listados, sin credenciales ni puerto). Debe coincidir con utils/maps.ts.';

revoke all on function public.is_valid_maps_url(text) from public, anon, authenticated;
grant execute on function public.is_valid_maps_url(text) to service_role;

-- ---------------------------------------------------------------------------
-- Columnas nuevas (nullable) y restricciones.
-- ---------------------------------------------------------------------------
alter table public.settings
  add column chilavert_branch_name text,
  add column chilavert_address text,
  add column chilavert_phone text,
  add column chilavert_opening_hours text,
  add column chilavert_whatsapp_number text,
  add column murguiondo_maps_url text,
  add column chilavert_maps_url text;

alter table public.settings
  add constraint settings_chilavert_nombre_largo check (char_length(chilavert_branch_name) <= 180),
  add constraint settings_chilavert_direccion_larga check (char_length(chilavert_address) <= 500),
  add constraint settings_chilavert_telefono_largo check (char_length(chilavert_phone) <= 180),
  add constraint settings_chilavert_horarios_largos check (char_length(chilavert_opening_hours) <= 500),
  add constraint settings_chilavert_whatsapp_formato check (chilavert_whatsapp_number ~ '^[0-9]{8,15}$'),
  add constraint settings_murguiondo_maps_url_valida check (murguiondo_maps_url is null or public.is_valid_maps_url(murguiondo_maps_url)),
  add constraint settings_chilavert_maps_url_valida check (chilavert_maps_url is null or public.is_valid_maps_url(chilavert_maps_url));

comment on column public.settings.chilavert_branch_name is 'Nombre público de la sucursal Chilavert (solo informativa; los pedidos no tienen sucursal).';
comment on column public.settings.murguiondo_maps_url is 'Enlace manual de Google Maps para «Cómo llegar» de Murguiondo (lista cerrada de hosts).';
comment on column public.settings.chilavert_maps_url is 'Enlace manual de Google Maps para «Cómo llegar» de Chilavert (lista cerrada de hosts).';

-- ---------------------------------------------------------------------------
-- RPC: misma firma, autorización, bloqueo de fila, versión y auditoría que en 20261211120000_admin_pedidos.sql.
-- Solo cambia la sección `contacto`: dirección de Murguiondo obligatoria, enlaces de Maps validados y los campos de
-- Chilavert. Las claves nuevas solo se escriben si llegan en `p_data` (un formulario anterior no las envía y no
-- debe borrar los datos ya cargados); un `null` explícito borra ese dato opcional.
-- ---------------------------------------------------------------------------
create or replace function public.admin_settings_update(p_actor uuid,p_version integer,p_section text,p_data jsonb)
returns integer language plpgsql security invoker set search_path = '' as $$
declare v_settings public.settings; v_keys text[];
begin
  perform public.admin_require_actor(p_actor,'SETTINGS','EDIT');
  select * into v_settings from public.settings where id=1 for update;
  if not found then raise exception 'admin_no_encontrado'; end if;
  if v_settings.version<>p_version then raise exception 'admin_conflicto'; end if;
  if jsonb_typeof(p_data)<>'object' then raise exception 'admin_datos_invalidos'; end if;
  case p_section
    when 'contacto' then
      v_keys:=array['storeName','branchName','address','phone','email','openingHours','facebookUrl','instagramUrl','whatsappNumber',
        'chilavertBranchName','chilavertAddress','chilavertPhone','chilavertOpeningHours','chilavertWhatsappNumber','murguiondoMapsUrl','chilavertMapsUrl'];
      -- La dirección de Murguiondo es la base de retiros y mapa: no admite null, vacío ni solo espacios.
      if nullif(btrim(p_data->>'address'),'') is null then raise exception 'admin_datos_invalidos'; end if;
      if p_data->>'murguiondoMapsUrl' is not null and not public.is_valid_maps_url(p_data->>'murguiondoMapsUrl') then raise exception 'admin_datos_invalidos'; end if;
      if p_data->>'chilavertMapsUrl' is not null and not public.is_valid_maps_url(p_data->>'chilavertMapsUrl') then raise exception 'admin_datos_invalidos'; end if;
      update public.settings set store_name=coalesce(p_data->>'storeName',store_name),branch_name=coalesce(p_data->>'branchName',branch_name),
        address=p_data->>'address',phone=p_data->>'phone',email=p_data->>'email',opening_hours=p_data->>'openingHours',
        facebook_url=p_data->>'facebookUrl',instagram_url=p_data->>'instagramUrl',whatsapp_number=p_data->>'whatsappNumber',
        chilavert_branch_name=case when p_data ? 'chilavertBranchName' then p_data->>'chilavertBranchName' else chilavert_branch_name end,
        chilavert_address=case when p_data ? 'chilavertAddress' then p_data->>'chilavertAddress' else chilavert_address end,
        chilavert_phone=case when p_data ? 'chilavertPhone' then p_data->>'chilavertPhone' else chilavert_phone end,
        chilavert_opening_hours=case when p_data ? 'chilavertOpeningHours' then p_data->>'chilavertOpeningHours' else chilavert_opening_hours end,
        chilavert_whatsapp_number=case when p_data ? 'chilavertWhatsappNumber' then p_data->>'chilavertWhatsappNumber' else chilavert_whatsapp_number end,
        murguiondo_maps_url=case when p_data ? 'murguiondoMapsUrl' then p_data->>'murguiondoMapsUrl' else murguiondo_maps_url end,
        chilavert_maps_url=case when p_data ? 'chilavertMapsUrl' then p_data->>'chilavertMapsUrl' else chilavert_maps_url end
        where id=1;
    when 'mensajes' then
      v_keys:=array['whatsappGeneralTemplate','pickupText','whatsappProofTemplate','whatsappShippingTemplate'];
      update public.settings set whatsapp_general_template=p_data->>'whatsappGeneralTemplate',pickup_text=p_data->>'pickupText',
        whatsapp_proof_template=p_data->>'whatsappProofTemplate',whatsapp_shipping_template=p_data->>'whatsappShippingTemplate' where id=1;
    when 'transferencia' then
      v_keys:=array['transferAlias','transferCbu','transferHolder','transferBank','transferInstructions'];
      update public.settings set transfer_alias=p_data->>'transferAlias',transfer_cbu=p_data->>'transferCbu',transfer_holder=p_data->>'transferHolder',
        transfer_bank=p_data->>'transferBank',transfer_instructions=p_data->>'transferInstructions' where id=1;
    when 'portada' then
      v_keys:=array['heroTitle','heroSubtitle','heroButtonText','heroButtonHref'];
      update public.settings set hero_title=coalesce(p_data->>'heroTitle',hero_title),hero_subtitle=coalesce(p_data->>'heroSubtitle',hero_subtitle),
        hero_button_text=coalesce(p_data->>'heroButtonText',hero_button_text),hero_button_href=coalesce(p_data->>'heroButtonHref',hero_button_href) where id=1;
    when 'compra' then
      v_keys:=array['purchaseEnabled'];
      if jsonb_typeof(p_data->'purchaseEnabled')<>'boolean' then raise exception 'admin_datos_invalidos'; end if;
      update public.settings set purchase_enabled=(p_data->>'purchaseEnabled')::boolean where id=1;
    else raise exception 'admin_datos_invalidos';
  end case;
  update public.settings set version=version+1,updated_at=now() where id=1;
  perform public.admin_write_audit(p_actor,'SETTINGS_UPDATE','SETTINGS',null,
    jsonb_build_object('section',p_section,'fields',to_jsonb(v_keys)),jsonb_build_object('section',p_section,'fields',to_jsonb(v_keys)));
  return p_version+1;
end; $$;

-- Privilegios idénticos a los vigentes: solo service_role ejecuta la RPC.
revoke all on function public.admin_settings_update(uuid,integer,text,jsonb) from public,anon,authenticated;
grant execute on function public.admin_settings_update(uuid,integer,text,jsonb) to service_role;
