import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import type { Address, Experience } from "@/data/art-de-vie";

// Contract of migration 0040, not evidence that it has been deployed.
// Keep the generated live-schema types untouched while deployment is pending.
type AddressRow = Omit<Address, "photo_url"> & {
  clickup_task_id: string;
  photo_path: string | null;
  photo_source: string | null;
  synced_at: string;
  created_at: string;
};
// Contract of migration 0044 (expériences), same caveat.
type ExperienceRow = Omit<Experience, "photo_url"> & {
  clickup_task_id: string;
  photo_path: string | null;
  photo_source: string | null;
  synced_at: string;
  created_at: string;
};
type RunRow = {
  id: number;
  started_at: string;
  finished_at: string | null;
  kept: number | null;
  removed: number | null;
  error: string | null;
  experiences?: number | null;
};
type ContractTable<Row> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};
type Requests = Database["public"]["Tables"]["requests"];
type Offers = Database["public"]["Tables"]["offers"];
type OfferLinks = { address_id: string | null; experience_id: string | null; ends_on: string | null; clickup_task_id: string | null; photo_source: string | null };
type CarnetDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Tables"> & {
    Tables: Omit<Database["public"]["Tables"], "requests" | "offers"> & {
      addresses: ContractTable<AddressRow>;
      experiences: ContractTable<ExperienceRow>;
      offers: Omit<Offers, "Row" | "Insert" | "Update"> & {
        Row: Offers["Row"] & OfferLinks;
        Insert: Offers["Insert"] & Partial<OfferLinks>;
        Update: Offers["Update"] & Partial<OfferLinks>;
      };
      carnet_sync_runs: ContractTable<RunRow>;
      requests: Omit<Requests, "Row" | "Insert" | "Update"> & {
        Row: Requests["Row"] & { address_id: string | null };
        Insert: Requests["Insert"] & { address_id?: string | null };
        Update: Requests["Update"] & { address_id?: string | null };
      };
    };
  };
};

/** Reuse the existing client/session; runtime errors remain visible if 0040 is absent. */
export function carnetClient(client: SupabaseClient<Database>): SupabaseClient<CarnetDatabase> {
  return client as unknown as SupabaseClient<CarnetDatabase>;
}