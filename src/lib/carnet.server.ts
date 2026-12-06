/**
 * Carnet d'adresses (5 décembre) : copie ClickUp → application, en sens unique.
 * ClickUp reste la référence ; l'application ne garde que les adresses publiables (carnet-rules.ts)
 * et leurs photos, copiées dans l'espace privé « address-photos ».
 */
import { CARNET, EXPERIENCES, PRESTATAIRES, addressValues, experienceValues, field, photoAttachment, prestataireValues, type CuField, type CuTask, type TeamPrestataire } from "./carnet-rules";

const API = "https://api.clickup.com/api/v2";
const BUCKET = "address-photos";
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;

function token(): string | null {
  return process.env["CLICKUP_API_TOKEN"] || null;
}

async function cu<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    method: init.method ?? "GET",
    headers: { Authorization: token() ?? "", "content-type": "application/json" },
    ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`ClickUp ${res.status} ${text.slice(0, 160)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

/** Toutes les tâches d'une liste du carnet (pages de 100). */
async function carnetTasks(listId: string = CARNET.listId): Promise<CuTask[]> {
  const all: CuTask[] = [];
  for (let page = 0; page < 30; page++) {
    const data = await cu<{ tasks: CuTask[]; last_page?: boolean }>(`/list/${listId}/task?include_closed=true&archived=false&subtasks=true&page=${page}`);
    all.push(...data.tasks);
    if (data.last_page !== false || data.tasks.length < 100) break;
  }
  return all;
}

/** Reconnaît une image à ses premiers octets (ClickUp ne renvoie pas toujours le bon type). */
export function sniffImageType(bytes: Uint8Array): string | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  const riff = String.fromCharCode(...bytes.slice(0, 4));
  const webp = String.fromCharCode(...bytes.slice(8, 12));
  return riff === "RIFF" && webp === "WEBP" ? "image/webp" : null;
}

async function downloadPhoto(url: string): Promise<{ bytes: Uint8Array; type: string } | { reason: string }> {
  // Les pièces jointes ClickUp sont protégées : sans jeton, elles renvoient vers une page de connexion.
  // On essaie donc d'abord avec le jeton, et on n'accepte que de vraies images.
  const t = token() ?? "";
  const reasons: string[] = [];
  for (const [label, headers] of [["jeton", { Authorization: t }], ["bearer", { Authorization: `Bearer ${t}` }], ["sans", {}]] as const) {
    try {
      const res = await fetch(url, { headers, redirect: label === "sans" ? "manual" : "follow" });
      if (!res.ok) { reasons.push(`${label} ${res.status}${res.headers.get("x-redirect-reason") ? ` ${res.headers.get("x-redirect-reason")}` : ""}`); continue; }
      const bytes = new Uint8Array(await res.arrayBuffer());
      if (bytes.byteLength === 0 || bytes.byteLength > MAX_PHOTO_BYTES) { reasons.push(`${label} taille ${bytes.byteLength}`); continue; }
      const type = sniffImageType(bytes);
      if (type) return { bytes, type };
      reasons.push(`${label} pas une image (${res.headers.get("content-type") ?? "?"})`);
    } catch (err) {
      reasons.push(`${label} ${String(err instanceof Error ? err.message : err).slice(0, 40)}`);
    }
  }
  return { reason: reasons.join(", ") };
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

type Existing = { id: string; clickup_task_id: string; photo_path: string | null; photo_source: string | null };

/** Copie le carnet dans l'application. Ne supprime rien si ClickUp n'a rien renvoyé. */
export async function syncCarnet(admin: any): Promise<{ skipped?: string; kept: number; removed: number; photoErrors?: string[]; experiences?: number | null; experienceError?: string | null }> {
  if (!token()) return { skipped: "missing_CLICKUP_API_TOKEN", kept: 0, removed: 0 };
  const { data: run } = await admin.from("carnet_sync_runs").insert({}).select("id").single();
  try {
    const tasks = await carnetTasks();
    if (!tasks.length) throw new Error("carnet_vide");
    const { data: rows } = await admin.from("addresses").select("id, clickup_task_id, photo_path, photo_source");
    const existing = new Map<string, Existing>(((rows ?? []) as Existing[]).map((r) => [r.clickup_task_id, r]));
    const kept = new Set<string>();
    const photoErrors: string[] = [];
    let hasInstagramColumn = true;

    for (const task of tasks) {
      const values = addressValues(task);
      if (!values) continue;
      kept.add(task.id);
      const before = existing.get(task.id);
      const attachment = photoAttachment(field(task, CARNET.fields.photo));
      let photo: { photo_path: string | null; photo_source: string | null } = {
        photo_path: before?.photo_path ?? null,
        photo_source: before?.photo_source ?? null,
      };
      if (!attachment) {
        photo = { photo_path: null, photo_source: null };
      } else if (attachment.id !== before?.photo_source) {
        const url = attachment.url_w_host || attachment.url;
        const file = url ? await downloadPhoto(url) : { reason: "pas d'adresse de fichier" };
        if ("reason" in file) photoErrors.push(`${values.name} (${file.reason})`);
        else {
          const path = `${task.id}/${attachment.id}.${EXT[file.type]}`;
          const { error } = await admin.storage.from(BUCKET).upload(path, file.bytes, { contentType: file.type, upsert: true });
          if (!error) photo = { photo_path: path, photo_source: attachment.id };
          else photoErrors.push(`${values.name} (stockage : ${error.message})`);
        }
      }
      const row: Record<string, unknown> = { ...values, ...photo, synced_at: new Date().toISOString() };
      if (!hasInstagramColumn) delete row["instagram"];
      let { error } = await admin.from("addresses").upsert(row, { onConflict: "clickup_task_id" });
      // Migration 0043 pas encore passée : on copie sans le lien Instagram plutôt que d'échouer.
      if (error && /instagram/i.test(error.message)) {
        hasInstagramColumn = false;
        delete row["instagram"];
        ({ error } = await admin.from("addresses").upsert(row, { onConflict: "clickup_task_id" }));
      }
      if (error) throw new Error(`addresses: ${error.message}`);
      if (before?.photo_path && before.photo_path !== photo.photo_path) await admin.storage.from(BUCKET).remove([before.photo_path]);
    }

    // Adresses retirées du carnet, repassées « à qualifier » ou décochées : elles quittent l'application.
    const gone = [...existing.values()].filter((r) => !kept.has(r.clickup_task_id));
    if (gone.length) {
      await admin.from("addresses").delete().in("id", gone.map((r) => r.id));
      const paths = gone.map((r) => r.photo_path).filter((p): p is string => !!p);
      if (paths.length) await admin.storage.from(BUCKET).remove(paths);
    }
    // Expériences (6 décembre) : copiées à part ; un échec ici n'empêche pas la copie des adresses.
    let experiences: number | null = null;
    let experienceError: string | null = null;
    try {
      experiences = await syncExperiences(admin, photoErrors);
    } catch (err) {
      experienceError = `expériences : ${String(err instanceof Error ? err.message : err)}`.slice(0, 200);
    }
    const notes = [experienceError, photoErrors.length ? `photos non copiées : ${photoErrors.join(" ; ")}` : null].filter(Boolean).join(" — ");
    const photoNote = notes ? notes.slice(0, 300) : null;
    if (run) {
      const done = { finished_at: new Date().toISOString(), kept: kept.size, removed: gone.length, error: photoNote };
      const { error } = await admin.from("carnet_sync_runs").update({ ...done, experiences }).eq("id", run.id);
      // Colonne « experiences » posée par la migration 0044 : sans elle, on enregistre le reste.
      if (error) await admin.from("carnet_sync_runs").update(done).eq("id", run.id);
    }
    return { kept: kept.size, removed: gone.length, photoErrors, experiences, experienceError };
  } catch (err) {
    const message = String(err instanceof Error ? err.message : err).slice(0, 300);
    if (run) await admin.from("carnet_sync_runs").update({ finished_at: new Date().toISOString(), error: message }).eq("id", run.id);
    throw err;
  }
}

/** Photo d'une fiche : copiée seulement si elle a changé ; null si la fiche n'en a plus. */
async function copyPhoto(
  admin: any,
  prefix: string,
  task: CuTask,
  photoField: string,
  before: { photo_path: string | null; photo_source: string | null } | undefined,
  label: string,
  photoErrors: string[],
): Promise<{ photo_path: string | null; photo_source: string | null }> {
  const attachment = photoAttachment(field(task, photoField));
  if (!attachment) return { photo_path: null, photo_source: null };
  if (attachment.id === before?.photo_source) return { photo_path: before.photo_path, photo_source: before.photo_source };
  const url = attachment.url_w_host || attachment.url;
  const file = url ? await downloadPhoto(url) : { reason: "pas d'adresse de fichier" };
  if ("reason" in file) {
    photoErrors.push(`${label} (${file.reason})`);
    return { photo_path: before?.photo_path ?? null, photo_source: before?.photo_source ?? null };
  }
  const path = `${prefix}${task.id}/${attachment.id}.${EXT[file.type]}`;
  const { error } = await admin.storage.from(BUCKET).upload(path, file.bytes, { contentType: file.type, upsert: true });
  if (error) {
    photoErrors.push(`${label} (stockage : ${error.message})`);
    return { photo_path: before?.photo_path ?? null, photo_source: before?.photo_source ?? null };
  }
  return { photo_path: path, photo_source: attachment.id };
}

/**
 * Expériences (6 décembre) : liste Carnet › Expériences → public.experiences, même règle de sens unique que les adresses.
 * Rien n'est supprimé si ClickUp ne renvoie aucune tâche. Renvoie le nombre d'expériences visibles des membres.
 */
async function syncExperiences(admin: any, photoErrors: string[]): Promise<number> {
  const tasks = await carnetTasks(EXPERIENCES.listId);
  if (!tasks.length) throw new Error("liste_vide");
  const { data: rows, error: readError } = await admin.from("experiences").select("id, clickup_task_id, photo_path, photo_source");
  if (readError) throw new Error(readError.message);
  const existing = new Map<string, Existing>(((rows ?? []) as Existing[]).map((r) => [r.clickup_task_id, r]));
  const kept = new Set<string>();
  for (const task of tasks) {
    const values = experienceValues(task);
    if (!values) continue;
    kept.add(task.id);
    const before = existing.get(task.id);
    const photo = await copyPhoto(admin, "experiences/", task, EXPERIENCES.fields.photo, before, values.name, photoErrors);
    const { error } = await admin.from("experiences").upsert({ ...values, ...photo, synced_at: new Date().toISOString() }, { onConflict: "clickup_task_id" });
    if (error) throw new Error(error.message);
    if (before?.photo_path && before.photo_path !== photo.photo_path) await admin.storage.from(BUCKET).remove([before.photo_path]);
  }
  const gone = [...existing.values()].filter((r) => !kept.has(r.clickup_task_id));
  if (gone.length) {
    await admin.from("experiences").delete().in("id", gone.map((r) => r.id));
    const paths = gone.map((r) => r.photo_path).filter((p): p is string => !!p);
    if (paths.length) await admin.storage.from(BUCKET).remove(paths);
  }
  return kept.size;
}

let demandesLieesField: string | null | undefined;

/** Identifiant du champ « Demandes liées » du carnet (lu une fois par exécution). */
async function demandesLieesFieldId(): Promise<string | null> {
  if (demandesLieesField !== undefined) return demandesLieesField;
  const data = await cu<{ fields: CuField[] }>(`/list/${CARNET.listId}/field`);
  const wanted = CARNET.fields.demandesLiees.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  demandesLieesField = data.fields.find((f) => f.name.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase() === wanted)?.id ?? null;
  return demandesLieesField;
}

/** Relie (ou délie) une tâche « Demandes Clients » à l'adresse du carnet dont elle vient. */
export async function linkDemandeToAddress(demandeTaskId: string, addressTaskId: string | null, previousAddressTaskId: string | null): Promise<void> {
  if (!addressTaskId && !previousAddressTaskId) return;
  const fieldId = await demandesLieesFieldId();
  if (!fieldId) return;
  if (previousAddressTaskId && previousAddressTaskId !== addressTaskId) {
    await cu(`/task/${previousAddressTaskId}/field/${fieldId}`, { method: "POST", body: { value: { add: [], rem: [demandeTaskId] } } });
  }
  if (addressTaskId) {
    await cu(`/task/${addressTaskId}/field/${fieldId}`, { method: "POST", body: { value: { add: [demandeTaskId], rem: [] } } });
  }
}

/** Prestataires (6 décembre) : lus en direct dans ClickUp pour l'équipe, jamais enregistrés dans l'application. */
export async function listPrestataires(): Promise<TeamPrestataire[] | null> {
  if (!token()) return null;
  const tasks = await carnetTasks(PRESTATAIRES.listId);
  return tasks.map(prestataireValues).sort((a, b) => a.name.localeCompare(b.name, "fr"));
}
