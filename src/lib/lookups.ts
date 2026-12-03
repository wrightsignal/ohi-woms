import "server-only";
import { formatAddress } from "@/lib/format";
import { POSITION_LABEL } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";

export type CustomerOption = {
  id: string;
  name: string;
  sites: { id: string; label: string; address: string }[];
};

export type PersonOption = { id: string; name: string; detail: string; field: boolean };

/** Customers with their sites, for pickers. */
export async function getCustomerOptions(): Promise<CustomerOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("customers")
    .select("id, name, sites(id, name, address_line1, address_line2, city, state, zip)")
    .order("name");
  if (error) throw new Error("Couldn't load customers.");

  return data.map((c) => ({
    id: c.id,
    name: c.name,
    sites: c.sites.map((s) => ({
      id: s.id,
      label: s.name?.trim() || s.address_line1,
      address: formatAddress(s),
    })),
  }));
}

/** Active people, techs and foremen first: for dispatch and @mentions. */
export async function getPeopleOptions(): Promise<PersonOption[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("profiles")
    .select("id, full_name, position, role")
    .eq("active", true)
    .order("full_name");
  if (error) throw new Error("Couldn't load people.");

  return data
    .map((p) => ({
      id: p.id,
      name: p.full_name,
      detail: POSITION_LABEL[p.position],
      field: p.role === "field",
    }))
    .sort((a, b) => Number(b.field) - Number(a.field) || a.name.localeCompare(b.name));
}
