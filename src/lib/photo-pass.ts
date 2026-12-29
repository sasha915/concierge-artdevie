import { supabase } from "@/integrations/supabase/client";
import { getPhotoPass } from "./photo.functions";

/** Laissez-passer photo du compte connecté, gardé trois heures en mémoire (il en vaut six) ; null hors connexion. */
let kept: { userId: string; pass: string; until: number } | null = null;

export async function photoPass(): Promise<string | null> {
  const { data } = await supabase.auth.getSession();
  const userId = data.session?.user.id;
  if (!userId) return null;
  if (kept && kept.userId === userId && kept.until > Date.now()) return kept.pass;
  try {
    const { pass } = await getPhotoPass();
    kept = { userId, pass, until: Date.now() + 3 * 60 * 60 * 1000 };
    return pass;
  } catch {
    return null;
  }
}
