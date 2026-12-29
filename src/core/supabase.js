import { SB_KEY, SB_URL } from "./config.js";
import { LS } from "./storage.js";

const SB = window.supabase.createClient(SB_URL, SB_KEY, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    storage: LS,
    storageKey: "csf-grupo-auth",
  },
});

export { SB };
