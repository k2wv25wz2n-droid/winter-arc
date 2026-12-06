import { useEffect, useMemo, useState } from "react";
import { collection, doc, onSnapshot, setDoc } from "firebase/firestore";
import { auth, db } from "./firebase";
import { getTodayKey } from "./dailyProgress";

type Exercise = { id: string; name: string; sets?: number; reps?: number; weight?: number; minutes?: number; rest?: number; note?: string; phase: "warmup" | "main" | "cooldown" };
type Workout = { id: "A" | "B" | "C"; day: string; subtitle: string; exercises: Exercise[] };
type SetRecord = { weight: string; reps: string; done: boolean };
type RunData = { duration: string; distance: string; avgHeartRate: string; maxHeartRate: string; effort: string; notes: string; intervals: { distance: string; avgHeartRate: string }[] };
const emptyRun = (): RunData => ({ duration: "", distance: "", avgHeartRate: "", maxHeartRate: "", effort: "", notes: "", intervals: Array.from({ length: 4 }, () => ({ distance: "", avgHeartRate: "" })) });
type TrainingId = "A" | "B" | "C" | "RUN" | "INTERVAL";
type Session = { exerciseComments?: Record<string, string>; exerciseSnapshot?: Exercise[]; runData?: RunData; workoutId: string; date: string; sets: Record<string, SetRecord[]>; checks: string[]; finished: boolean; updatedAt: string; startedAt?: string; finishedAt?: string };

const defaultWorkouts: Workout[] = [
  { id: "A", day: "MITTWOCH", subtitle: "GYM A", exercises: [
    { id: "a-run", name: "Laufband", minutes: 5, phase: "warmup" },
    { id: "a-circles-f", name: "Armkreise vorwärts", phase: "warmup" },
    { id: "a-circles-b", name: "Armkreise rückwärts", phase: "warmup" },
    { id: "a-legs", name: "Beinschwünge auf allen Vieren", sets: 2, reps: 15, phase: "warmup" },
    { id: "a-band", name: "Schulteraufwärmen mit Trainingsband", sets: 1, reps: 15, phase: "warmup" },
    { id: "a-pendulum", name: "Pendelübung zum Schulteraufwärmen mit Trainingsband", sets: 2, reps: 15, phase: "warmup" },
    { id: "a-chest-flat", name: "Brustpresse Maschine liegend", sets: 2, reps: 10, phase: "main" },
    { id: "a-chest-incline", name: "Brustpresse Maschine Schrägbank", sets: 3, reps: 10, weight: 50, phase: "main" },
    { id: "a-lat", name: "Latzug mit weitem Parallelgriff", sets: 3, reps: 10, weight: 60, phase: "main" },
    { id: "a-row", name: "Rudern einarmig an Sitzhebelmaschine", sets: 6, reps: 10, weight: 72.5, phase: "main" },
    { id: "a-shoulder", name: "Schulterdrücken Maschine", sets: 2, reps: 10, weight: 25, phase: "main" },
    { id: "a-raise", name: "Seitheben Kabelzug einarmig stehend", sets: 6, reps: 15, weight: 2.5, phase: "main" },
    { id: "a-reverse", name: "Umgekehrte Fliegende sitzend an Maschine", sets: 2, reps: 15, weight: 42.5, phase: "main" },
    { id: "a-triceps", name: "Trizepsdrücken am Kabelzug (Push Downs)", sets: 2, reps: 12, weight: 21.5, phase: "main" },
    { id: "a-scott", name: "Scott Curls an der Maschine", sets: 2, reps: 15, weight: 46, phase: "main" },
  ] },
  { id: "B", day: "FREITAG", subtitle: "GYM B", exercises: [
    { id: "b-bike", name: "Radfahren", phase: "warmup" },
    { id: "b-band", name: "Schulteraufwärmen mit Trainingsband", sets: 1, reps: 15, phase: "warmup" },
    { id: "b-support", name: "Armstütz mit seitlicher Hüft-Abduktion und Beinstrecken, mit Band", sets: 2, reps: 15, phase: "warmup" },
    { id: "b-face", name: "Face Pulls mit Band", sets: 2, reps: 12, phase: "warmup" },
    { id: "b-stretch", name: "Dehnen der seitlichen Bauchmuskeln und des Rückens", note: "2 × 8 Sekunden", phase: "warmup" },
    { id: "b-lat", name: "Latzug an der Maschine (Untergriff)", sets: 2, reps: 10, phase: "main" },
    { id: "b-legpress", name: "Beinpresse sitzend", sets: 3, reps: 10, phase: "main" },
    { id: "b-legcurl", name: "Beinbeuger Maschine sitzend", sets: 3, reps: 12, phase: "main" },
    { id: "b-hip", name: "Stehende Hüftstreck-Maschine", sets: 3, reps: 12, phase: "main" },
    { id: "b-calf", name: "Einbeiniges Wadenheben stehend", sets: 6, reps: 12, weight: 85, phase: "main" },
    { id: "b-abduction", name: "Maschinelle Hüftabduktion im Stand", sets: 2, reps: 15, phase: "main" },
    { id: "b-kickback", name: "Einbeiniges Beinheben nach hinten am Kabelzug", sets: 4, reps: 10, phase: "main" },
  ] },
  { id: "C", day: "SONNTAG", subtitle: "GYM C", exercises: [
    { id: "c-bike", name: "Radfahren", minutes: 5, phase: "warmup" },
    { id: "c-swim", name: "Brustschwimmen (Flexor-Mobility-Übung)", note: "Trockenübung aus Flexor – kein Schwimmen im Wasser", phase: "warmup" },
    { id: "c-box", name: "Boxsprung", sets: 3, reps: 3, phase: "main" },
    { id: "c-hurdles", name: "Seitliche Hürdensprünge", sets: 3, reps: 8, phase: "main" },
    { id: "c-jumpsquat", name: "Sprung-Kniebeugen", sets: 3, reps: 4, phase: "main" },
    { id: "c-legcurl", name: "Beinbeuger Maschine sitzend", sets: 2, reps: 10, phase: "main" },
    { id: "c-calf", name: "Senkrechtes Wadenheben Maschine", sets: 3, reps: 15, phase: "main" },
    { id: "c-reverse", name: "Umgekehrte Fliegende sitzend an Maschine", sets: 2, reps: 15, phase: "main" },
  ] },
];

function emptySession(workoutId: string, date: string): Session {
  return { workoutId, date, sets: {}, checks: [], finished: false, updatedAt: "" };
}
function getSet(session: Session, exercise: Exercise, index: number): SetRecord {
  return session.sets[exercise.id]?.[index] ?? { weight: exercise.weight === undefined ? "" : String(exercise.weight), reps: exercise.reps === undefined ? "" : String(exercise.reps), done: false };
}
function displayNumber(value: string) { return value.replace(".", ","); }

export default function Training() {
  const [workoutId, setWorkoutId] = useState<TrainingId>("A");
  const [date, setDate] = useState(getTodayKey);
  const [session, setSession] = useState<Session>(emptySession("A", getTodayKey()));
  const [history, setHistory] = useState<Session[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  const [historyWorkout, setHistoryWorkout] = useState<"ALL" | TrainingId>("ALL");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const userId = auth.currentUser?.uid;
  const [workouts, setWorkouts] = useState<Workout[]>(defaultWorkouts);
  const [plansReady, setPlansReady] = useState(false);
  const [editing, setEditing] = useState(false);
  const [planBusy, setPlanBusy] = useState(false);
  const currentPlan = workouts.find((item) => item.id === workoutId);
  const workout = currentPlan && session.date === date && session.workoutId === workoutId && session.finished ? { ...currentPlan, exercises: session.exerciseSnapshot ?? defaultWorkouts.find(w => w.id === workoutId)?.exercises ?? currentPlan.exercises } : currentPlan;
  useEffect(() => {
    if (!userId) return;
    setPlansReady(false);
    return onSnapshot(doc(db, "users", userId, "trainingPlans", "gym"), snap => {
      const saved = snap.data()?.workouts as Workout[] | undefined;
      setWorkouts(defaultWorkouts.map(w => saved?.find(x => x.id === w.id) ?? w));
      setPlansReady(true);
    }, () => { setError("Trainingspläne konnten nicht geladen werden. Firebase-Regeln prüfen."); });
  }, [userId]);
  useEffect(() => { setEditing(false); }, [workoutId, date]);
  async function savePlan(plan: Workout) {
    if (!userId || !plansReady || planBusy) return;
    setPlanBusy(true); setError("");
    try {
      await setDoc(doc(db, "users", userId, "trainingPlans", "gym"), { workouts: JSON.parse(JSON.stringify(workouts.map(w => w.id === plan.id ? plan : w))) });
      setEditing(false);
    } catch (e) { console.error(e); setError("Plan konnte nicht gespeichert werden. Firebase-Regeln prüfen."); }
    finally { setPlanBusy(false); }
  }
  const isRun = workoutId === "RUN" || workoutId === "INTERVAL";
  const docId = `${date}_${workoutId}`;

  useEffect(() => {
    if (!userId) return;
    setReady(false);
    setSession(emptySession(workoutId, date));
    return onSnapshot(doc(db, "users", userId, "trainingSessions", docId), (snap) => {
      const data = snap.data();
      setSession(data ? { ...emptySession(workoutId, date), ...data, sets: data.sets ?? {}, checks: data.checks ?? [] } as Session : emptySession(workoutId, date));
      setReady(true);
    }, () => { setError("Training konnte nicht geladen werden."); setReady(false); });
  }, [userId, workoutId, date, docId]);

  useEffect(() => {
    if (!userId) return;
    setHistoryReady(false);
    return onSnapshot(collection(db, "users", userId, "trainingSessions"), (snap) => {
      setHistory(snap.docs.map((item) => item.data() as Session).filter((item) => item.finished && typeof item.date === "string" && ["A", "B", "C", "RUN", "INTERVAL"].includes(item.workoutId)).sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt ?? "").localeCompare(a.updatedAt ?? "")));
      setHistoryReady(true);
    }, () => { setError("Trainingshistorie konnte nicht geladen werden."); setHistoryReady(false); });
  }, [userId]);

  const total = useMemo(() => (workout?.exercises ?? []).reduce((sum, ex) => sum + (ex.sets ?? 1), 0), [workout]);
  const done = (workout?.exercises ?? []).reduce<number>((sum, ex) => sum + (ex.sets ? Array.from({ length: ex.sets }, (_, i) => getSet(session, ex, i).done ? 1 : 0).reduce<number>((a, b) => a + b, 0) : session.checks.includes(ex.id) ? 1 : 0), 0);
  const percentage = total ? Math.round(done / total * 100) : 0;
  const filteredHistory = history.filter((item) => historyWorkout === "ALL" || item.workoutId === historyWorkout);
  const totalSets = history.reduce((sum, item) => sum + Object.values(item.sets ?? {}).reduce((n, sets) => n + sets.filter((set) => set.done).length, 0), 0);
  const arcSessions = history.filter((item) => item.date >= "2026-11-29" && item.date <= "2027-01-22").length;
  const bests = useMemo(() => {
    const records = new Map<string, { name: string; weight: number; reps: number; date: string }>();
    for (const entry of history) {
      const plan = workouts.find((item) => item.id === entry.workoutId);
      const original = defaultWorkouts.find(item => item.id === entry.workoutId);
      const catalog = new Map([...(original?.exercises ?? []), ...(plan?.exercises ?? []), ...(entry.exerciseSnapshot ?? [])].map(ex => [ex.id, ex]));
      for (const exercise of catalog.values()) {
        for (const set of entry.sets?.[exercise.id] ?? []) {
          if (!set.done) continue;
          const weight = Number(set.weight.replace(",", "."));
          const reps = Number(set.reps);
          if (!set.weight.trim() || !Number.isFinite(weight) || weight <= 0 || !Number.isFinite(reps) || reps <= 0) continue;
          const key = exercise.id;
          const previous = records.get(key);
          if (!previous || weight > previous.weight || (weight === previous.weight && reps > previous.reps)) records.set(key, { name: exercise.name, weight, reps, date: entry.date });
        }
      }
    }
    return [...records.values()].sort((a, b) => a.name.localeCompare(b.name, "de"));
  }, [history, workouts]);

  async function persist(next: Session) {
    if (!userId || busy || !ready) return;
    setBusy(true);
    setError("");
    const previous = session;
    const timestamp = new Date().toISOString();
    const savingSession: Session = { ...next, ...(workout ? { exerciseSnapshot: JSON.parse(JSON.stringify(workout.exercises)) } : {}), startedAt: next.startedAt ?? session.startedAt ?? timestamp, finishedAt: next.finished ? (session.finishedAt ?? timestamp) : undefined };
    setSession(savingSession);
    try {
      await setDoc(doc(db, "users", userId, "trainingSessions", docId), { ...savingSession, finishedAt: savingSession.finishedAt ?? null, updatedAt: timestamp });
    } catch (e) {
      console.error(e);
      setSession(previous);
      setError("Speichern fehlgeschlagen. Bitte erneut versuchen.");
    } finally { setBusy(false); }
  }
  function toggleCheck(id: string) {
    const checks = session.checks.includes(id) ? session.checks.filter((item) => item !== id) : [...session.checks, id];
    void persist({ ...session, checks, finished: false });
  }
  function saveSet(exercise: Exercise, index: number, value: SetRecord) {
    const entries = Array.from({ length: Math.max(exercise.sets ?? 0, session.sets[exercise.id]?.length ?? 0) }, (_, i) => i === index ? value : getSet(session, exercise, i));
    void persist({ ...session, sets: { ...session.sets, [exercise.id]: entries }, finished: false });
  }

  return (
    <section style={{ width: "100%", maxWidth: "1000px", boxSizing: "border-box", padding: "28px clamp(16px, 3vw, 40px) 100px", margin: "0 auto", color: "#f5f5f5" }}>
      <header style={{ marginBottom: "32px" }}>
        <div className="eyebrow">WINTER ARC / TRAINING</div>
        <h1 style={{ margin: "14px 0 10px", lineHeight: 1.12 }}>
          Train. Track. Progress.
        </h1>
        <p style={{ color: "#888", margin: 0 }}>
          Deine Workouts und Läufe. Jeder Fortschritt zählt.
        </p>
      </header>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 10, marginBottom: 22 }}>
        {[...workouts, { id: "RUN" as const, day: "MONTAG", subtitle: "DAUERLAUF" }, { id: "INTERVAL" as const, day: "DONNERSTAG", subtitle: "INTERVALLE" }].map((item) => <button key={item.id} type="button" onClick={() => setWorkoutId(item.id)} style={{ cursor: "pointer", borderRadius: 12, padding: "16px 8px", background: item.id === workoutId ? "#f5f5f5" : "#1c1c1c", color: item.id === workoutId ? "#111" : "#ddd", border: "1px solid #383838", fontWeight: 700 }}><span style={{ display: "block", fontSize: 11, opacity: .65, marginBottom: 5 }}>{item.day}</span>{item.id === "RUN" ? "LAUF" : item.id === "INTERVAL" ? "4 × 4" : `GYM ${item.id}`}</button>)}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
        <div><h2 style={{ margin: 0, fontSize: 24 }}>{workout?.subtitle ?? (workoutId === "RUN" ? "Grundlagenausdauer" : "VO₂max – 4 × 4")}</h2><div style={{ color: "#999", fontSize: 12, marginTop: 5 }}>{isRun ? "Messwerte aus Zepp eintragen" : `${done} / ${total} Schritte abgeschlossen`}</div></div>
        <label style={{ fontSize: 12, color: "#aaa" }}>TRAININGSDATUM <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ display: "block", marginTop: 5, padding: 10, borderRadius: 8, border: "1px solid #444", background: "#1a1a1a", color: "#fff", colorScheme: "dark" }} /></label>
      </div>
      {!isRun && currentPlan && <div style={{ marginBottom: 16 }}>
        <button type="button" style={smallButton} disabled={!plansReady || busy || planBusy} onClick={() => setEditing(v => !v)}>{editing ? "Bearbeitung schließen" : "✎ Trainingsplan bearbeiten"}</button>
        {editing && <PlanEditor key={currentPlan.id} plan={currentPlan} busy={planBusy} onSave={savePlan} onCancel={() => setEditing(false)} />}
      </div>}
      {!isRun && (
        <>
          <div style={{ height: 6, background: "#333", borderRadius: 99, overflow: "hidden", marginBottom: 8 }}>
            <div style={{ height: "100%", width: `${percentage}%`, background: "#f5f5f5", transition: "width .2s" }} />
          </div>
          <div style={{ textAlign: "right", color: "#aaa", fontSize: 12, marginBottom: 22 }}>{percentage}%</div>
        </>
      )}
      {error && <p role="alert" style={{ color: "#ff8888" }}>{error}</p>}
      {!ready ? <p style={{ color: "#aaa" }}>Training wird geladen ...</p> : <>
        {isRun ? <RunEditor key={`${workoutId}_${date}`} data={session.runData ?? emptyRun()} interval={workoutId === "INTERVAL"} busy={busy} onSave={(data) => void persist({ ...session, runData: data, finished: false })} /> : (["warmup", "main", "cooldown"] as const).map((phase) => {
          const exercises = workout!.exercises.filter((ex) => ex.phase === phase);
          if (!exercises.length) return null;
          return <div key={phase} style={{ marginBottom: 28 }}><div className="eyebrow" style={{ marginBottom: 12 }}>{phase === "warmup" ? "01 / WARM-UP" : phase === "main" ? "02 / WORKOUT" : "03 / COOLDOWN"}</div>
            {exercises.map((ex) => <ExerciseCard key={ex.id} exercise={ex} session={session} busy={busy} past={history.filter(h => h.date < date && (h.sets?.[ex.id]?.some(row => row.done) || h.exerciseComments?.[ex.id]?.trim() || h.checks?.includes(ex.id)))} onComment={(comment) => persist({ ...session, exerciseComments: { ...session.exerciseComments, [ex.id]: comment } })} onCopy={(rows) => {
              const entries = Array.from({ length: Math.max(ex.sets ?? 0, session.sets[ex.id]?.length ?? 0) }, (_, i) => {
                const old = getSet(session, ex, i);
                return i < (ex.sets ?? 0) && !old.done && rows[i]?.done ? { ...rows[i], done: false } : old;
              });
              void persist({ ...session, sets: { ...session.sets, [ex.id]: entries }, finished: false });
            }} onToggle={() => toggleCheck(ex.id)} onSave={(index, value) => saveSet(ex, index, value)} />)}
          </div>;
        })}
        {!isRun && <p style={{ color: "#888", fontSize: 12, lineHeight: 1.6 }}>Letzte Werte übernehmen: Bereits abgeschlossene Sätze bleiben unverändert. Neue Werte werden erst durch Speichern als absolviert markiert.</p>}
        <button type="button" disabled={busy} onClick={() => void persist({ ...session, finished: !session.finished })} style={{ width: "100%", marginTop: 12, padding: 17, borderRadius: 10, border: "1px solid #777", background: session.finished ? "#292929" : "#f5f5f5", color: session.finished ? "#fff" : "#111", fontWeight: 800, cursor: "pointer" }}>{session.finished ? "TRAINING ALS ABGESCHLOSSEN MARKIERT ✓" : "TRAINING ABSCHLIESSEN"}</button>
      </>}
      <div style={{ marginTop: 38 }}>
        <div className="eyebrow" style={{ marginBottom: 12 }}>DEINE PERFORMANCE</div>
        <h2 style={{ fontSize: 25, margin: "0 0 16px" }}>Trainingsstatistiken</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 9, marginBottom: 28 }}>
          {[{ label: "WORKOUTS", value: history.length }, { label: "SÄTZE", value: totalSets }, { label: "WINTER ARC", value: arcSessions }].map((stat) =>
            <div key={stat.label} style={{ background: "#191919", border: "1px solid #333", borderRadius: 11, padding: "16px 10px" }}>
              <div style={{ fontSize: 10, letterSpacing: 1, color: "#999" }}>{stat.label}</div>
              <div style={{ fontSize: "clamp(24px, 5vw, 34px)", fontWeight: 800, marginTop: 8 }}>{historyReady ? stat.value : "–"}</div>
            </div>
          )}
        </div>
        <div className="eyebrow" style={{ marginBottom: 12 }}>TRAININGSHISTORIE</div>
        <div style={{ display: "flex", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
          {(["ALL", "A", "B", "C", "RUN", "INTERVAL"] as const).map((filter) =>
            <button key={filter} type="button" onClick={() => setHistoryWorkout(filter)} style={{ padding: "9px 15px", borderRadius: 8, border: "1px solid #444", background: historyWorkout === filter ? "#eee" : "#222", color: historyWorkout === filter ? "#111" : "#eee", cursor: "pointer", fontWeight: 700 }}>
              {filter === "ALL" ? "ALLE" : filter === "RUN" ? "DAUERLAUF" : filter === "INTERVAL" ? "INTERVALLE" : `GYM ${filter}`}
            </button>
          )}
        </div>
        {!historyReady ? <p style={{ color: "#999" }}>Historie wird geladen ...</p> : filteredHistory.length ? filteredHistory.map((item) => {
          const completedSets = Object.values(item.sets ?? {}).reduce((sum, sets) => sum + sets.filter((set) => set.done).length, 0);
          const duration = getDurationMinutes(item);
          return <button key={`${item.date}_${item.workoutId}`} type="button" onClick={() => { setWorkoutId(item.workoutId as TrainingId); setDate(item.date); window.scrollTo({ top: 0, behavior: "smooth" }); }} style={{ display: "flex", width: "100%", justifyContent: "space-between", alignItems: "center", gap: 12, padding: 16, marginBottom: 9, background: "#191919", color: "#eee", border: "1px solid #333", borderRadius: 10, cursor: "pointer", textAlign: "left" }}>
            <span><strong>{item.workoutId === "RUN" ? "DAUERLAUF" : item.workoutId === "INTERVAL" ? "INTERVALLE" : `GYM ${item.workoutId}`}</strong><span style={{ display: "block", fontSize: 12, color: "#999", marginTop: 5 }}>{formatDate(item.date)} · {item.runData ? `${item.runData.distance || "–"} km · ${item.runData.duration || "–"} Min.` : `${completedSets} Sätze`}{!item.runData && duration !== null ? ` · ${duration} Min.` : ""}</span></span>
            <span style={{ fontSize: 18 }}>↗</span>
          </button>;
        }) : <p style={{ color: "#999", fontSize: 13 }}>Keine abgeschlossenen Workouts für diese Auswahl.</p>}
        <div className="eyebrow" style={{ margin: "32px 0 12px" }}>PERSÖNLICHE BESTLEISTUNGEN</div>
        <h2 style={{ fontSize: 25, margin: "0 0 14px" }}>Deine Rekorde</h2>
        {bests.length ? bests.map((best) =>
          <div key={best.name} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "14px 0", borderBottom: "1px solid #333" }}>
            <div style={{ minWidth: 0 }}><div style={{ fontSize: 14, fontWeight: 650 }}>{best.name}</div><div style={{ color: "#999", fontSize: 11, marginTop: 4 }}>{formatDate(best.date)}</div></div>
            <div style={{ textAlign: "right", flexShrink: 0, fontWeight: 800 }}>{displayNumber(String(best.weight))} kg<div style={{ fontSize: 11, color: "#aaa", fontWeight: 400 }}>{best.reps} Wdh.</div></div>
          </div>
        ) : <p style={{ color: "#999", fontSize: 13 }}>Sobald du ein Workout abschließt und Gewichte erfasst hast, erscheinen hier deine Bestleistungen.</p>}
      </div>
    </section>
  );
}


function RunEditor({ data, interval, busy, onSave }: { data: RunData; interval: boolean; busy: boolean; onSave: (data: RunData) => void }) {
  const [draft, setDraft] = useState<RunData>(data);
  useEffect(() => { setDraft(data); }, [data]);
  const update = (key: keyof Omit<RunData, "intervals">, value: string) => setDraft((prev) => ({ ...prev, [key]: value }));
  const fields: { key: keyof Omit<RunData, "intervals">; label: string; hint: string }[] = [
    { key: "duration", label: "Gesamtdauer (Minuten)", hint: "z. B. 35:20 oder 35" },
    { key: "distance", label: "Gesamtdistanz (km)", hint: "z. B. 5,20" },
    { key: "avgHeartRate", label: "Ø Herzfrequenz (bpm)", hint: "z. B. 145" },
    { key: "maxHeartRate", label: "Max. Herzfrequenz (bpm)", hint: "z. B. 178" },
    { key: "effort", label: "Anstrengung (1–10)", hint: "z. B. 7" },
  ];
  const box: React.CSSProperties = { background: "#191919", border: "1px solid #333", borderRadius: 12, padding: 16, marginBottom: 12 };
  const pace = (() => {
    const km = Number(draft.distance.replace(",", "."));
    const parts = draft.duration.split(":").map(Number);
    const minutes = parts.length === 2 ? parts[0] + parts[1] / 60 : Number(draft.duration.replace(",", "."));
    if (!km || !Number.isFinite(km) || !minutes || !Number.isFinite(minutes)) return "–";
    const seconds = Math.round(minutes * 60 / km);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} min/km`;
  })();
  return <div>
    <div style={box}>
      <div className="eyebrow" style={{ marginBottom: 12 }}>ZEPP / GESAMTWERTE</div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
        {fields.map(({ key, label, hint }) => <label key={key} style={{ color: "#bbb", fontSize: 12 }}>{label}<input value={draft[key]} onChange={(e) => update(key, e.target.value)} placeholder={hint} inputMode="decimal" style={{ ...inputStyle, display: "block", marginTop: 6 }} /></label>)}
      </div>
      <p style={{ color: "#aaa", fontSize: 13 }}>Ø Pace (berechnet): <strong style={{ color: "#fff" }}>{pace}</strong></p>
    </div>
    {interval && <div style={box}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>4 × 4 MINUTEN / BELASTUNGSINTERVALLE</div>
      <p style={{ color: "#999", fontSize: 12 }}>Trage nur die vier schnellen 4-Minuten-Abschnitte ein, nicht die Erholungspausen. Pace wird aus 4 Minuten und Distanz berechnet.</p>
      {draft.intervals.map((entry, i) => {
        const km = Number(entry.distance.replace(",", "."));
        const seconds = km > 0 ? Math.round(240 / km) : 0;
        const paceText = seconds ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} min/km` : "–";
        const setIntervalField = (key: "distance" | "avgHeartRate", value: string) => setDraft((prev) => ({ ...prev, intervals: prev.intervals.map((row, index) => index === i ? { ...row, [key]: value } : row) }));
        return <div key={i} style={{ borderTop: "1px solid #333", padding: "12px 0" }}>
          <strong>Intervall {i + 1}</strong>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10, marginTop: 8 }}>
            <label style={{ color: "#aaa", fontSize: 12 }}>Distanz (km)<input inputMode="decimal" value={entry.distance} onChange={(e) => setIntervalField("distance", e.target.value)} placeholder="z. B. 0,75" style={{ ...inputStyle, display: "block", marginTop: 5 }} /></label>
            <label style={{ color: "#aaa", fontSize: 12 }}>Ø Puls (bpm)<input inputMode="numeric" value={entry.avgHeartRate} onChange={(e) => setIntervalField("avgHeartRate", e.target.value)} placeholder="optional" style={{ ...inputStyle, display: "block", marginTop: 5 }} /></label>
          </div>
          <div style={{ color: "#aaa", fontSize: 12, marginTop: 8 }}>Pace: {paceText}</div>
        </div>;
      })}
    </div>}
    <div style={box}><label style={{ color: "#aaa", fontSize: 12 }}>Notizen<textarea value={draft.notes} onChange={(e) => update("notes", e.target.value)} placeholder="Wie hat sich der Lauf angefühlt? Leiste, Wetter, Strecke ..." rows={3} style={{ ...inputStyle, display: "block", marginTop: 8, resize: "vertical" }} /></label></div>
    <button type="button" disabled={busy} onClick={() => onSave(draft)} style={{ width: "100%", padding: 14, borderRadius: 9, border: "1px solid #777", background: "#292929", color: "#fff", fontWeight: 700, cursor: "pointer" }}>MESSWERTE SPEICHERN</button>
    <p style={{ color: "#888", fontSize: 12 }}>Speichere deine Werte vor dem Abschluss des Trainings. Änderungen kannst du jederzeit erneut speichern.</p>
  </div>;
}

function ExerciseCard({ exercise, session, busy, past, onCopy, onToggle, onSave, onComment }: { exercise: Exercise; session: Session; busy: boolean; past: Session[]; onComment: (comment: string) => Promise<void>; onCopy: (rows: SetRecord[]) => void; onToggle: () => void; onSave: (index: number, value: SetRecord) => void }) {
  const [drafts, setDrafts] = useState<Record<number, SetRecord>>({});
  useEffect(() => { setDrafts({}); }, [exercise.id, session.date, session.workoutId]);
  const checked = session.checks.includes(exercise.id);
  const [showHistory, setShowHistory] = useState(false);
  const latest = past[0];
  const latestSets = past.find(h => h.sets?.[exercise.id]?.some(row => row.done));
  const latestComment = past.find(h => h.exerciseComments?.[exercise.id]?.trim());
  const savedComment = session.exerciseComments?.[exercise.id] ?? "";
  const [comment, setComment] = useState(savedComment);
  useEffect(() => { setComment(savedComment); }, [savedComment, session.date, session.workoutId, exercise.id]);
  return <div style={{ background: "#191919", border: "1px solid #333", borderRadius: 12, padding: "16px", marginBottom: 10 }}>
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "start" }}><div><div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.45 }}>{exercise.name}</div><div style={{ color: "#999", fontSize: 12, marginTop: 5 }}>{exercise.minutes ? `${exercise.minutes} Minuten` : exercise.sets ? `${exercise.sets} × ${exercise.reps ?? "–"}${exercise.weight !== undefined ? ` · ${displayNumber(String(exercise.weight))} kg Startgewicht` : ""}` : exercise.note ?? "Ohne Vorgabe"}</div>{exercise.note && exercise.sets && <div style={{ color: "#999", fontSize: 12, marginTop: 5 }}>{exercise.note}</div>}</div>{!exercise.sets && <button type="button" disabled={busy} onClick={onToggle} style={{ flexShrink: 0, borderRadius: 8, border: "1px solid #555", padding: "9px 12px", background: checked ? "#f5f5f5" : "#292929", color: checked ? "#111" : "#fff", cursor: "pointer" }}>{checked ? "✓ Erledigt" : "Erledigt"}</button>}</div>
    {exercise.rest !== undefined && <p style={{color:"#aaa",fontSize:12}}>Satzpause: {exercise.rest} Sek.</p>}
    {latest && <div style={{marginTop:12,padding:12,background:"#222",borderRadius:8}}>
      <div style={{color:"#aaa",fontSize:12}}>LETZTES TRAINING · {formatDate(latest.date)}</div>
      <SetHistoryRows rows={latest.sets?.[exercise.id] ?? []} />
      {latestComment && <div style={{margin:"10px 0",padding:10,borderLeft:"2px solid #aaa",whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}><div style={{fontSize:11,color:"#aaa",marginBottom:5}}>LETZTER KOMMENTAR · {formatDate(latestComment.date)}</div>{latestComment.exerciseComments?.[exercise.id]}</div>}
      {exercise.sets && latestSets && <button type="button" style={smallButton} disabled={busy || session.finished} onClick={() => { setDrafts({}); onCopy(latestSets.sets[exercise.id]); }}>Werte vom {formatDate(latestSets.date)} übernehmen</button>}{" "}
      <button type="button" style={smallButton} onClick={() => setShowHistory(v=>!v)}>{showHistory ? "Historie schließen" : "Gesamte Historie"}</button>
      {showHistory && <WeightHistory past={past} exerciseId={exercise.id}/>}
      {showHistory && past.map(h => <div key={`${h.date}_${h.workoutId}`} style={{borderTop:"1px solid #444",marginTop:10,paddingTop:10}}><strong>{formatDate(h.date)} · Gym {h.workoutId}</strong><SetHistoryRows rows={h.sets?.[exercise.id] ?? []}/>{h.exerciseComments?.[exercise.id] && <p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontSize:13}}>{h.exerciseComments[exercise.id]}</p>}</div>)}
    </div>}
    {exercise.sets && <div style={{ marginTop: 14 }}><div style={{ display: "grid", gridTemplateColumns: "35px minmax(0, 1fr) minmax(0, 1fr) 78px", gap: 8, color: "#999", fontSize: 10, marginBottom: 8 }}><span>SATZ</span><span>KG</span><span>WDH.</span><span>STATUS</span></div>{Array.from({ length: exercise.sets }, (_, index) => {
      const stored = getSet(session, exercise, index);
      const value = drafts[index] ?? stored;
      return <div key={index} style={{ display: "grid", gridTemplateColumns: "35px minmax(0, 1fr) minmax(0, 1fr) 78px", gap: 8, alignItems: "center", marginBottom: 8 }}><span style={{ color: "#aaa", fontSize: 12 }}>{index + 1}</span><input aria-label={`Gewicht Satz ${index + 1} ${exercise.name}`} inputMode="decimal" value={value.weight} placeholder="–" onChange={(e) => setDrafts((prev) => ({ ...prev, [index]: { ...value, weight: e.target.value } }))} style={inputStyle} /><input aria-label={`Wiederholungen Satz ${index + 1} ${exercise.name}`} inputMode="numeric" value={value.reps} placeholder="–" onChange={(e) => setDrafts((prev) => ({ ...prev, [index]: { ...value, reps: e.target.value } }))} style={inputStyle} /><button type="button" disabled={busy} onClick={() => { const next = { ...value, done: !stored.done || JSON.stringify({ weight: value.weight, reps: value.reps }) !== JSON.stringify({ weight: stored.weight, reps: stored.reps }) }; onSave(index, next); setDrafts((prev) => { const updated = { ...prev }; delete updated[index]; return updated; }); }} style={{ padding: "11px 3px", background: stored.done ? "#f5f5f5" : "#292929", color: stored.done ? "#111" : "#eee", border: "1px solid #555", borderRadius: 7, fontSize: 11, cursor: "pointer" }}>{stored.done ? "✓ / Ändern" : "Speichern"}</button></div>;
    })}</div>}
    <div style={{marginTop:14,borderTop:"1px solid #333",paddingTop:12}}>
      <label style={{fontSize:12,color:"#bbb"}}>Kommentar für das nächste Training<textarea rows={2} style={{...inputStyle,display:"block",marginTop:6,resize:"vertical"}} value={comment} onChange={e=>setComment(e.target.value)} placeholder="Gewicht erhöhen? Technik, Sitzhöhe, Belastungsgefühl …" /></label>
      <button type="button" style={smallButton} disabled={busy || comment===savedComment} onClick={()=>void onComment(comment.trim())}>Kommentar speichern</button>
      {comment===savedComment && savedComment && <span style={{fontSize:12,color:"#aaa",marginLeft:8}}>✓ Gespeichert</span>}
    </div>
  </div>;
}
function WeightHistory({past,exerciseId}: {past:Session[];exerciseId:string}) {
  const points = [...past].reverse().flatMap(h=>{
    const weights=(h.sets?.[exerciseId]??[]).filter(r=>r.done && r.weight.trim()).map(r=>Number(r.weight.replace(",","."))).filter(n=>Number.isFinite(n)&&n>=0);
    return weights.length ? [{date:h.date,kg:Math.max(...weights)}] : [];
  });
  if (!points.length) return null;
  const max=Math.max(1,...points.map(p=>p.kg));
  const x=(i:number)=>points.length===1?160:38+i*266/(points.length-1);
  const y=(kg:number)=>110-kg/max*88;
  return <div style={{marginTop:12}}><div style={{fontSize:12,color:"#aaa"}}>Höchstes absolviertes Satzgewicht (kg)</div><svg viewBox="0 0 320 140" role="img" aria-label="Gewichtsentwicklung" style={{width:"100%",maxHeight:180}}><path d="M38 18 V110 H304" fill="none" stroke="#777"/><text x="3" y="25" fill="#aaa" fontSize="10">{max}</text><text x="15" y="113" fill="#aaa" fontSize="10">0</text><polyline points={points.map((p,i)=>`${x(i)},${y(p.kg)}`).join(" ")} fill="none" stroke="#eee" strokeWidth="2"/>{points.map((p,i)=><circle key={i} cx={x(i)} cy={y(p.kg)} r="3" fill="#eee"><title>{formatDate(p.date)}: {p.kg} kg</title></circle>)}<text x="38" y="130" fill="#aaa" fontSize="10">{formatDate(points[0].date)}</text>{points.length>1 && <text x="304" y="130" textAnchor="end" fill="#aaa" fontSize="10">{formatDate(points[points.length-1].date)}</text>}</svg></div>;
}
const inputStyle: React.CSSProperties = { minWidth: 0, width: "100%", boxSizing: "border-box", border: "1px solid #454545", borderRadius: 7, padding: "11px 7px", background: "#262626", color: "#fff", fontSize: 14 };

function formatDate(date: string): string {
  const [year, month, day] = date.split("-");
  return year && month && day ? `${day}.${month}.${year}` : date;
}

function getDurationMinutes(session: Session): number | null {
  if (!session.startedAt || !session.finishedAt) return null;
  const start = Date.parse(session.startedAt);
  const end = Date.parse(session.finishedAt);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return Math.round((end - start) / 60_000);
}

const smallButton: React.CSSProperties = { padding: "9px 12px", margin: "4px 0", borderRadius: 8, border: "1px solid #555", background: "#292929", color: "#fff", cursor: "pointer" };
function SetHistoryRows({rows}: {rows: SetRecord[]}) {
  return <div style={{fontSize:13,margin:"8px 0"}}>{rows.map((r,i) => r.done ? <div key={i}>Satz {i+1}: {r.weight ? `${displayNumber(r.weight)} kg` : "Ohne Gewichtsangabe"} × {r.reps || "–"} Wdh.</div> : null)}</div>;
}
function PlanEditor({plan,busy,onSave,onCancel}: {plan:Workout;busy:boolean;onSave:(p:Workout)=>void;onCancel:()=>void}) {
  const [draft,setDraft] = useState<Workout>(()=>({...plan,exercises:plan.exercises.map(e=>({...e}))}));
  const update = (id:string, patch:Partial<Exercise>) => setDraft(p=>({...p,exercises:p.exercises.map(e=>e.id===id?{...e,...patch}:e)}));
  const move = (id:string, direction:number) => setDraft(p=>{const a=[...p.exercises];const i=a.findIndex(e=>e.id===id);let j=i+direction;while(j>=0&&j<a.length&&a[j].phase!==a[i].phase)j+=direction;if(j>=0&&j<a.length)[a[i],a[j]]=[a[j],a[i]];return {...p,exercises:a};});
  const add = () => setDraft(p=>({...p,exercises:[...p.exercises,{id:crypto.randomUUID(),name:"",phase:"main",sets:3,reps:10}]}));
  const valid = draft.exercises.every(e=>e.name.trim() && (e.sets===undefined || Number.isInteger(e.sets)&&e.sets>=1&&e.sets<=50) && [e.reps,e.weight,e.minutes,e.rest].every(n=>n===undefined||Number.isFinite(n)&&n>=0));
  return <div style={{background:"#191919",border:"1px solid #444",borderRadius:12,padding:14,marginTop:12}}>
    <h3>Gym {plan.id} bearbeiten</h3><p style={{color:"#aaa",fontSize:12}}>Änderungen gelten für zukünftige und offene Trainings. Abgeschlossene Trainings behalten ihren gespeicherten Plan, soweit vorhanden.</p>
    {(["warmup","main","cooldown"] as const).map(phase=><div key={phase}><h4>{phase==="warmup"?"Warm-up":phase==="main"?"Hauptteil":"Cooldown"}</h4>{draft.exercises.filter(e=>e.phase===phase).map(e=><div key={e.id} style={{borderTop:"1px solid #444",padding:"12px 0"}}>
      <label>Übungsname<input style={inputStyle} value={e.name} onChange={v=>update(e.id,{name:v.target.value})}/></label>
      <label>Phase<select style={inputStyle} value={e.phase} onChange={v=>update(e.id,{phase:v.target.value as Exercise["phase"]})}><option value="warmup">Warm-up</option><option value="main">Hauptteil</option><option value="cooldown">Cooldown</option></select></label>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(100px,1fr))",gap:8,marginTop:8}}>{([ ["sets","Sätze"],["reps","Wdh."],["weight","Startgewicht kg"],["minutes","Dauer Min."],["rest","Pause Sek."] ] as const).map(([k,label])=><label key={k} style={{fontSize:12}}>{label}<input type="number" min={k==="sets"?1:0} step={k==="weight"?"any":1} style={inputStyle} value={e[k]??""} onChange={v=>update(e.id,{[k]:v.target.value===""?undefined:Number(v.target.value)})}/></label>)}</div>
      <label style={{fontSize:12}}>Notiz<input style={inputStyle} value={e.note??""} onChange={v=>update(e.id,{note:v.target.value})}/></label>
      <button type="button" style={smallButton} onClick={()=>move(e.id,-1)}>↑</button>{" "}<button type="button" style={smallButton} onClick={()=>move(e.id,1)}>↓</button>{" "}<button type="button" style={smallButton} onClick={()=>{if(window.confirm("Übung aus dem Plan entfernen? Gespeicherte Sätze bleiben erhalten."))setDraft(p=>({...p,exercises:p.exercises.filter(x=>x.id!==e.id)}));}}>Entfernen</button>
    </div>)}</div>)}
    <button type="button" style={smallButton} onClick={add}>+ Übung hinzufügen</button><div style={{marginTop:12}}><button type="button" style={smallButton} disabled={!valid||busy} onClick={()=>onSave({...draft,exercises:draft.exercises.map(e=>({...e,name:e.name.trim()}))})}>{busy?"Speichert …":"Plan speichern"}</button>{" "}<button type="button" style={smallButton} disabled={busy} onClick={onCancel}>Abbrechen</button></div>
  </div>;
}
