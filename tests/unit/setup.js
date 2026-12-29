/* Los módulos crean el cliente de Supabase al cargarse; aquí basta con uno inerte. */
globalThis.window = { supabase: { createClient: () => ({}) } };
