import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, Search } from "lucide-react";
import { useStore } from "../store";
import { EXAMPLES, FAQS, GROUPS, MICRO, RULE, START, STEPS, STEP_RULE, T, TERMS, TRACK, tl, type Example, type L } from "../data/learn";
import { Seg, useView } from "./common";
import { useLearnNav, type LearnView } from "../lib/learnNav";

const VIEWS = ["start", "progression", "terms", "faq"] as const;
type View = LearnView;

/** letters only, lower case, no accents: so "ανάπαυση" matches "αναπαυση" */
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function Entry({ id, title, open, jump, children }: { id?: string; title: string; open?: boolean; /** scroll to it, for a link from another screen */ jump?: boolean; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (open && ref.current) ref.current.open = true; }, [open]);
  useEffect(() => { if (jump) ref.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [jump]);
  return (
    <details className="panel fold" id={id} ref={ref}>
      <summary><span><b>{title}</b></span><ChevronDown size={18} aria-hidden="true" /></summary>
      <div className="fold-body stack">{children}</div>
    </details>
  );
}

function Start({ go }: { go: (v: View, term?: string) => void }) {
  const { settings, setSettings } = useStore();
  const read = settings.learn === "read";
  const first = ["rir", "rep-range", "double"].map((id) => TERMS.find((t) => t.id === id)!);
  return (
    <div className="stack-lg">
      <p className="sub">{tl(T.startSub)}</p>
      <section className="stack" aria-label={tl(T.firstWords)}>
        <h2>{tl(T.firstWords)}</h2>
        {first.map((t) => (
          <div key={t.id} className="panel stack" style={{ padding: 16, gap: 8 }}>
            <b>{tl(t.name)}</b>
            <p className="dim" style={{ margin: 0 }}>{tl(t.def)}</p>
            {t.eg && <p className="faint small" style={{ margin: 0 }}>{tl(t.eg)}</p>}
          </div>
        ))}
        <button className="btn ghost" style={{ justifySelf: "start" }} onClick={() => go("terms")}>{tl(T.terms)}</button>
      </section>
      <section className="stack" aria-label="Steps">
        <h2>{tl(["How a session works", "Πώς δουλεύει μια προπόνηση"])}</h2>
        <ol className="learn-steps">
          {START.map((s, i) => (
            <li key={i} className="panel"><span className="n" aria-hidden="true">{i + 1}</span><div><b>{tl(s.title)}</b><p className="dim small" style={{ margin: "4px 0 0" }}>{tl(s.text)}</p></div></li>
          ))}
        </ol>
      </section>
      <div className="row wrap" style={{ gap: 8 }}>
        <button className="btn primary" onClick={() => go("progression")}>{tl(T.readNext)}</button>
        <button className="btn" aria-pressed={read} onClick={() => setSettings({ learn: "read" })} disabled={read}>{read ? <><Check size={18} /> {tl(T.read)}</> : tl(T.markRead)}</button>
      </div>
    </div>
  );
}

function Rows({ ex }: { ex: Example }) {
  return (
    <div className="panel stack" style={{ padding: 16, gap: 12 }}>
      <div className="row between wrap" style={{ gap: 8 }}><b>{tl(ex.name)}</b><span className="pill">{ex.range}</span></div>
      <div className="learn-table ex"><table>
        <thead><tr><th>{tl(T.week)}</th><th>{tl(T.weight)}</th><th>{tl(T.repsH)}</th><th /></tr></thead>
        <tbody>{ex.weeks.map((w) => (
          <tr key={w.w}>
            <td>{w.w}</td><td>{w.kg} kg</td><td><b>{w.reps}</b></td>
            <td>{w.flag && <span className={`pill ${w.flag === "top" ? "ok" : w.flag === "up" ? "warn" : "bad"}`}>{tl(w.flag === "top" ? T.top : w.flag === "up" ? T.up : T.big)}</span>}</td>
          </tr>
        ))}</tbody>
      </table></div>
      <p className="dim small" style={{ margin: 0 }}>{tl(ex.note)}</p>
    </div>
  );
}

function List({ items }: { items: readonly L[] }) {
  return <ul className="learn-list">{items.map((l, i) => <li key={i}>{tl(l)}</li>)}</ul>;
}

function Progression() {
  return (
    <div className="stack-lg">
      <p className="sub">{tl(T.progSub)}</p>
      <section className="stack"><h2>{tl(T.rule)}</h2><List items={RULE} /></section>
      <section className="stack"><h2>{tl(T.examples)}</h2>{EXAMPLES.map((e) => <Rows key={e.id} ex={e} />)}<p className="faint xs">{tl(T.illus)}</p></section>
      <section className="stack"><h2>{tl(T.steps)}</h2>
        <div className="panel learn-table" style={{ padding: "4px 16px" }}><table>
          <thead><tr><th>{tl(T.exercise)}</th><th>{tl(T.step)}</th></tr></thead>
          <tbody>{STEPS.map((s) => <tr key={s.name}><td>{s.name}</td><td>{tl(s.step)}</td></tr>)}</tbody>
        </table></div>
        <p className="dim small" style={{ margin: 0 }}>{tl(STEP_RULE)}</p>
      </section>
      <section className="stack"><h2>{tl(T.micro)}</h2><p className="dim" style={{ margin: 0 }}>{tl(MICRO.intro)}</p><List items={MICRO.items} /><p className="dim" style={{ margin: 0 }}>{tl(MICRO.example)}</p></section>
      <section className="stack"><h2>{tl(T.track)}</h2><List items={TRACK} /></section>
    </div>
  );
}

function Terms({ focus }: { focus: string | null }) {
  const [q, setQ] = useState("");
  const f = fold(q.trim());
  const shown = useMemo(() => TERMS.filter((t) => !f || fold(`${t.name.join(" ")} ${t.def.join(" ")} ${t.also ?? ""}`).includes(f)), [f]);
  return (
    <div className="stack-lg">
      <div style={{ position: "relative" }}>
          <Search size={18} aria-hidden="true" style={{ position: "absolute", left: 14, top: 14, color: "var(--faint)" }} />
          <input className="input" style={{ paddingLeft: 42 }} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tl(T.search)} aria-label={tl(T.search)} />
      </div>
      {!shown.length && <p className="dim">{tl(T.none)}</p>}
      {GROUPS.map((g) => {
        const list = shown.filter((t) => t.group === g.id);
        if (!list.length) return null;
        return (
          <section className="stack" key={g.id} aria-label={tl(g.name)}>
            <h2>{tl(g.name)}</h2>
            {list.map((t) => (
              <Entry key={t.id} id={`term-${t.id}`} title={tl(t.name)} open={focus === t.id || (!!f && list.length <= 3)} jump={focus === t.id}>
                <p style={{ margin: 0 }}>{tl(t.def)}</p>
                {t.eg && <p className="dim small" style={{ margin: 0 }}>{tl(t.eg)}</p>}
              </Entry>
            ))}
          </section>
        );
      })}
    </div>
  );
}

function Faq() {
  return (
    <div className="stack-lg">
      <p className="sub">{tl(T.faqSub)}</p>
      <div className="stack">{FAQS.map((x, i) => <Entry key={i} title={tl(x.q)}><p style={{ margin: 0 }}>{tl(x.a)}</p></Entry>)}</div>
    </div>
  );
}

/** Onboarding for clients and a reference for everyone: the first words to know, how weight goes up, every term in the app, and common questions. */
export function Learn() {
  const [view, setView] = useView<View>("learn", "start", VIEWS);
  const nav = useLearnNav();
  useEffect(() => { if (nav.view) { setView(nav.view); useLearnNav.setState({ view: null }); } }, [nav.view]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = (v: View, term?: string) => { setView(v); useLearnNav.setState({ term: term ?? null }); window.scrollTo({ top: 0 }); };
  return (
    <div className="stack-lg">
      <div className="page-head"><div><h1>{tl(T.title)}</h1></div>
        <Seg full value={view} onChange={(v) => go(v)} label="Learn view" options={VIEWS.map((v) => ({ v, label: tl(T[v]) }))} />
      </div>
      {view === "start" ? <Start go={go} /> : view === "progression" ? <Progression /> : view === "terms" ? <Terms focus={nav.term} /> : <Faq />}
    </div>
  );
}
