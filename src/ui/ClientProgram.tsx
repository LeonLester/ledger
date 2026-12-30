import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Layers, Link2, Plus, Trash2, Unlink2 } from "lucide-react";
import { api } from "../api";
import { useStore } from "../store";
import { joinPrev, linkPrev, prefix, relabel, runs } from "../lib/groups";
import { mesoLabel } from "../lib/selectors";
import type { Meso, PlanItem, PlanSession, PlanWeek } from "../types";
import type { ClientView } from "../lib/view";
import { Combo, IntBox, Seg } from "./common";
import { KindSwitch, MobilityFields, PlanTimer } from "./ExTimer";
import { cleanUrl } from "../lib/links";

type Scope = "this" | "onward" | "all";
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

/** Applies what changed in one week's session to the other weeks in scope, matching exercises by their name before the edit. */
function applyEdit(weeks: PlanWeek[], week: number, scope: Scope, name: string, before: PlanItem[], after: (PlanItem & { was?: string })[]): PlanWeek[] {
  const inScope = (w: number) => (scope === "all" ? true : scope === "this" ? w === week : w >= week);
  return weeks.map((pw) => {
    if (!inScope(pw.week)) return pw;
    return { ...pw, sessions: pw.sessions.map((s): PlanSession => {
      if (s.name !== name) return s;
      const keptNames = new Set(after.filter((a) => a.was).map((a) => a.was));
      let items = s.items.filter((it) => !before.some((b) => b.exercise === it.exercise) || keptNames.has(it.exercise));
      items = items.map((it) => {
        const a = after.find((x) => x.was === it.exercise);
        if (!a) return it;
        const b = before.find((x) => x.exercise === a.was)!;
        const changed = <K extends keyof PlanItem>(k: K) => a[k] !== b[k];
        const next: PlanItem = { ...it, exercise: a.exercise };
        if (changed("sets")) { next.sets = a.sets; delete next.setsEnd; }
        if (changed("repLo")) next.repLo = a.repLo;
        if (changed("repHi")) next.repHi = a.repHi;
        if (changed("rir")) next.rir = a.rir;
        if (changed("pause")) { if (a.pause) next.pause = a.pause; else delete next.pause; }
        if (changed("link")) { if (a.link) next.link = a.link; else delete next.link; }
        if (changed("kind")) { if (a.kind) next.kind = a.kind; else delete next.kind; }
        if (changed("mob")) { if (a.mob) next.mob = a.mob; else delete next.mob; }
        if (changed("hold")) { if (a.hold) next.hold = a.hold; else delete next.hold; }
        if (changed("filler")) { if (a.filler) next.filler = true; else delete next.filler; }
        if (changed("uni")) { if (a.uni) next.uni = true; else delete next.uni; }
        if (JSON.stringify(a.timer ?? null) !== JSON.stringify(b.timer ?? null)) { if (a.timer) next.timer = a.timer; else delete next.timer; }
        return next;
      });
      for (const a of after.filter((x) => !x.was)) { const { was: _w, ...rest } = a; void _w; items.push({ ...rest, letter: "" }); }
      // a changed order or changed lettering (superset, same set) follows the draft
      const mine = after.filter((a) => a.exercise.trim());
      const rank = (n: string) => { const k = mine.findIndex((x) => x.exercise === n); return k < 0 ? 1e6 : k; };
      const keep = before.map((b) => b.exercise).filter((n) => mine.some((a) => a.was === n));
      const sameOrder = [...keep, ...mine.filter((a) => !a.was).map((a) => `+${a.exercise}`)].join("\n") === mine.map((a) => a.was ?? `+${a.exercise}`).join("\n");
      const lettersChanged = after.some((a) => a.was && a.letter !== before.find((b) => b.exercise === a.was)?.letter);
      if (!sameOrder || lettersChanged) {
        items = items.map((it, k) => ({ it, k })).sort((x, y) => rank(x.it.exercise) - rank(y.it.exercise) || x.k - y.k).map(({ it }) => it);
        items = items.map((it) => { const a = mine.find((x) => x.exercise === it.exercise); return a?.was ? { ...it, letter: a.letter } : it; });
      }
      return { ...s, items: relabel(items) };
    }) };
  });
}

/** Sets or clears the follow-along video of the sessions called `name` in the weeks in scope. */
function applyVideo(weeks: PlanWeek[], week: number, scope: Scope, name: string, video: string): PlanWeek[] {
  const inScope = (w: number) => (scope === "all" ? true : scope === "this" ? w === week : w >= week);
  return weeks.map((pw) => (!inScope(pw.week) ? pw : { ...pw, sessions: pw.sessions.map((s): PlanSession => {
    if (s.name !== name) return s;
    const { video: _old, ...rest } = s;
    return video ? { ...rest, video } : rest;
  }) }));
}

/** Edit the plan of a client's block. Changes land in the client's app at once and a note is left in their messages. */
export function ClientProgram({ client, reload }: { client: ClientView; reload: () => Promise<void> }) {
  const say = useStore((s) => s.say);
  const mesos = ((client.data.mesos ?? []) as (Meso & { __id: string })[]);
  const active = (client.data.settings?.[0] as { activeMeso?: string } | undefined)?.activeMeso;
  const [mesoId, setMesoId] = useState(active && mesos.some((m) => m.id === active) ? active : mesos[0]?.id ?? "");
  const meso = mesos.find((m) => m.id === mesoId);
  const [week, setWeek] = useState(1);
  const [sess, setSess] = useState("");
  const [scope, setScope] = useState<Scope>("onward");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<Record<string, (PlanItem & { was?: string })[]>>({});
  /** follow-along video address typed per session, waiting to be saved */
  const [vid, setVid] = useState<Record<string, string>>({});
  const [linkOpen, setLinkOpen] = useState<number | null>(null);
  const library = useMemo(() => Object.keys(((client.data.kv ?? []).find((r) => r.__id === "library")?.value ?? {}) as object).sort(), [client]);
  if (!meso) return <p className="dim">This client has no program yet. Assign one first.</p>;
  const w = meso.weeks.find((x) => x.week === week) ?? meso.weeks[0];
  const cur = w.sessions.find((s) => s.name === sess) ?? w.sessions[0];
  if (!cur) return <p className="dim">This week has no sessions.</p>;
  const key = `${meso.id}|${w.week}|${cur.name}`;
  const rows = draft[key] ?? cur.items.map((i) => ({ ...i, was: i.exercise }));
  const dirty = Object.keys(draft).length > 0 || Object.keys(vid).length > 0;
  const put = (next: typeof rows) => setDraft({ ...draft, [key]: next });
  const lay = runs(rows);
  const move = (i: number, d: number) => { const t = i + d; if (t < 0 || t >= rows.length) return; const a = [...rows]; [a[i], a[t]] = [a[t], a[i]]; put(relabel(a)); };
  const upd = (i: number, p: Partial<PlanItem>) => put(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));

  const save = async () => {
    setBusy(true);
    try {
      let weeks = clone(meso.weeks);
      const bad = (v: string) => v.trim() !== "" && !cleanUrl(v);
      if (Object.values(vid).some(bad) || Object.values(draft).some((rs) => rs.some((r) => bad(r.link ?? "")))) { say("A link is not a web address. Paste the full address, for example https://youtu.be/..."); setBusy(false); return; }
      for (const [k, after] of Object.entries(draft)) {
        const [, wk, name] = k.split("|");
        const src = meso.weeks.find((x) => x.week === Number(wk))!.sessions.find((s) => s.name === name)!;
        weeks = applyEdit(weeks, Number(wk), scope, name, src.items, after.filter((r) => r.exercise.trim()).map((r) => ({ ...r, exercise: r.exercise.trim(), link: cleanUrl(r.link ?? "") ?? undefined })));
      }
      for (const [k, v] of Object.entries(vid)) {
        const [, wk, name] = k.split("|");
        weeks = applyVideo(weeks, Number(wk), scope, name, cleanUrl(v) ?? "");
      }
      await api(`/api/coach/clients/${client.id}/program`, { mesoId: meso.id, weeks, note });
      setDraft({}); setVid({}); setNote(""); say(`Program updated for ${client.name}`); await reload();
    } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };

  const removeBlock = async () => {
    if (!confirm(`Remove ${meso.name} from ${client.name}? It disappears from their app, even if they have started it. Their logged sessions stay.`)) return;
    setBusy(true);
    try {
      await api(`/api/coach/clients/${client.id}/programs/${encodeURIComponent(meso.id)}`, undefined, "DELETE");
      setDraft({}); setVid({}); setMesoId(""); setWeek(1); setSess(""); say(`${meso.name} removed`); await reload();
    } catch (e) { say((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="stack-lg">
      <section className="panel stack" style={{ padding: 10 }}>
        <div><h3>Edit {client.name}'s program</h3><p className="dim small">Change exercises, sets, reps and effort. Their app updates as soon as you save, and they get a note in their messages. Their logged sessions are not touched.</p></div>
        {mesos.length > 1 && <Seg value={meso.id} onChange={(v) => { setMesoId(v); setWeek(1); setSess(""); setDraft({}); setVid({}); }} options={mesos.map((m) => ({ v: m.id, label: mesoLabel(m.name) }))} label="Block" />}
        <div className="item"><span className="dim small">{meso.name}</span><button className="btn sm ghost act-remove-all" disabled={busy} onClick={() => void removeBlock()}><Trash2 size={16} /> Remove program</button></div>
        <div className="row wrap">
          <Seg value={w.week} onChange={(v) => { setWeek(v); setSess(""); }} options={meso.weeks.map((x) => ({ v: x.week, label: `W${x.week}` }))} label="Week" />
          <Seg value={cur.name} onChange={setSess} options={w.sessions.map((s) => ({ v: s.name, label: s.name }))} label="Session" />
        </div>
      </section>

      <section className="panel stack" style={{ padding: 10 }}>
        <div className="row between"><h3>{cur.name}, week {w.week}</h3><span className="pill">{rows.reduce((a, r) => a + r.sets, 0)} sets</span></div>
        <label className="field"><span>Follow-along video for this session (optional)</span>
          <input className="input" inputMode="url" autoCapitalize="none" autoCorrect="off" maxLength={300} placeholder="https://youtube.com/watch?v=..." value={vid[key] ?? cur.video ?? ""} onChange={(e) => setVid({ ...vid, [key]: e.target.value })} /></label>
        <div className="stack" style={{ gap: 8 }}>
          <div className="pe-row pe-head xs faint"><span>Exercise</span><span>Sets</span><span>Reps</span><span>RIR</span><span /></div>
          {rows.map((r, i) => (
            <div key={i} className="pe-row">
              <Combo names={library} label={`Exercise ${i + 1}`} value={r.exercise} onPick={(v) => upd(i, { exercise: v })} />
              <IntBox label={`Sets of ${r.exercise}`} min={0} max={30} value={r.sets} onCommit={(n) => n != null && upd(i, { sets: n })} />
              {r.kind === "mobility" ? <><span /><span /></> : <>
              <div className="row" style={{ gap: 4, flexWrap: "nowrap" }}>
                <IntBox label={`Lowest reps of ${r.exercise}`} min={1} max={100} empty value={r.repLo} onCommit={(n) => upd(i, { repLo: n })} />
                <IntBox label={`Highest reps of ${r.exercise}`} min={1} max={100} empty value={r.repHi} onCommit={(n) => upd(i, { repHi: n })} />
              </div>
              <IntBox label={`RIR of ${r.exercise}`} min={0} max={20} empty value={r.rir} onCommit={(n) => upd(i, { rir: n })} />
              </>}
              <button className="btn ghost icon sm act-remove" aria-label={`Remove ${r.exercise}`} onClick={() => put(rows.filter((_, k) => k !== i))}><Trash2 size={16} /></button>
              <div className="row" style={{ gridColumn: "1 / -1", gap: 4, flexWrap: "wrap" }}>
                <span className="letter" aria-hidden="true">{r.letter || "+"}</span>
                <button className="btn ghost icon sm act-move" aria-label={`Move ${r.exercise || "exercise"} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
                <button className="btn ghost icon sm act-move" aria-label={`Move ${r.exercise || "exercise"} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
                {i > 0 && (() => { const linked = prefix(r.letter) !== "" && lay[i].pos > 0, joined = linked && lay[i].sub > 0; return <>
                  <button className="btn sm" aria-pressed={linked} onClick={() => put(linkPrev(rows, i, !linked))}>{linked ? <Unlink2 size={16} color="var(--accent)" /> : <Link2 size={16} />}{linked ? "Unlink" : "Superset"}</button>
                  <button className="btn sm" aria-pressed={joined} title="Two exercises in one set of a superset, done back to back: A1.1 then A1.2" onClick={() => put(joinPrev(rows, i, !joined))}><Layers size={16} color={joined ? "var(--accent)" : undefined} />{joined ? "Separate set" : "Same set"}</button></>; })()}
                <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={!!r.filler} onChange={(e) => upd(i, { filler: e.target.checked || undefined })} />Filler</label>
              </div>
              <div style={{ gridColumn: "1 / -1" }}><KindSwitch name={r.exercise} item={r} onPatch={(p) => upd(i, p)} /></div>
              {r.kind === "mobility" && <MobilityFields name={r.exercise} item={r} onPatch={(p) => upd(i, p)} />}
              <div className="row" style={{ gridColumn: "1 / -1", gap: 8, flexWrap: "nowrap" }}>
                {!(r.kind === "mobility") && <label className="field" style={{ width: 64, flex: "none" }}><span className="xs">Pause (s)</span><IntBox label={`Pause in seconds of ${r.exercise}`} min={1} max={30} empty value={r.pause ?? null} onCommit={(n) => upd(i, { pause: n ?? undefined })} /></label>}
                {r.kind !== "mobility" && <div style={{ alignSelf: "end", flex: "none" }}><PlanTimer name={r.exercise} value={r.timer} onChange={(t) => upd(i, { timer: t })} /></div>}
                <div style={{ flex: 1, alignSelf: "end" }}>
                {linkOpen === i || r.link ? <input className="input" style={{ textAlign: "left" }} inputMode="url" autoCapitalize="none" autoCorrect="off" maxLength={300} aria-label={`Form video link for ${r.exercise || `exercise ${i + 1}`}`} placeholder="Form video link, for example https://youtu.be/..." value={r.link ?? ""} onChange={(e) => upd(i, { link: e.target.value })} />
                  : <button className="linkbtn" style={{ marginLeft: 0 }} onClick={() => setLinkOpen(i)}>Add form video link</button>}
                </div>
              </div>
            </div>
          ))}
        </div>
        <button className="btn sm" style={{ justifySelf: "start" }} onClick={() => put([...rows, { letter: "", exercise: "", sets: 3, repLo: 8, repHi: 12, rir: 2 }])}><Plus size={16} /> Add exercise</button>
      </section>

      <section className="panel stack" style={{ padding: 10 }}>
        <div className="field"><span>Apply the changes to</span>
          <Seg full value={scope} onChange={setScope} label="Apply to" options={[{ v: "this", label: `Week ${w.week} only` }, { v: "onward", label: `Week ${w.week} onward` }, { v: "all", label: "All weeks" }]} /></div>
        <label className="field"><span>Note for the client (optional)</span><input className="input" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: hack squat instead of leg press while your knee settles" /></label>
        <div className="row wrap"><button className="btn primary" disabled={!dirty || busy} onClick={() => void save()}>Save and send to {client.name}</button>
          {dirty && <button className="btn ghost" onClick={() => setDraft({})}>Discard changes</button>}</div>
        {dirty && <p className="faint xs">Edits to {Object.keys(draft).length} session{Object.keys(draft).length > 1 ? "s" : ""} are waiting. You can switch session or week and keep editing before saving.</p>}
      </section>
    </div>
  );
}
