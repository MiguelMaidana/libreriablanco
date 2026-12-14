export type Identidad = {
  business_name: string;
  tax_id: string;
  address: string;
  area: string;
  fiscal_url: string | null;
};
export type EmisorFiscal = EmisorComercial & { issuerCuit: string; issuerCondition: string };
export type EmisorComercial = {
  business_name: string;
  commercial_address: string;
  gross_income_registration: string;
  activity_start: string | null;
};
export type Dia = { day: string; reason: string; source: string };
export type Calendario = {
  version: number;
  days: Dia[];
  reviews: Record<string, { source: string; at: string }>;
};
export type Recibo = {
  id: string;
  state: "pending" | "sending" | "uncertain" | "failed" | "accepted";
  attempt: number;
  updated_at: string;
};
export type Queja = {
  id: string;
  full_name: string;
  email: string;
  document: string;
  phone: string;
  message: string;
  created_at: string;
  replied_at: string | null;
  deadline: string | null;
  deadline_provisional: boolean;
  version: number;
  legal_receipts: Recibo | null;
};
