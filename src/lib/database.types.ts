// App-facing database types. The raw schema types are generated into
// database.generated.ts (`npm run db:types`); add friendly aliases here.
import type { Database } from "./database.generated";

export type { Database, Json } from "./database.generated";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type UserPosition = Database["public"]["Enums"]["user_position"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
