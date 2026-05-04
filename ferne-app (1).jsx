import { useState, useEffect } from "react";

const STORAGE_KEY = "peritrack_v2_data";

const C = {
  cream: "#faf6f0", parchment: "#f3ede3", card: "#ffffff", cardBorder: "#ede5d8",
  rose: "#b5635c", terracotta: "#b0664a", amber: "#c0904a",
  amberLight: "#f5e8d0", roseLight: "#f0d5d2", sageLight: "#dceadd",
  sage: "#5e8264", dustyPlum: "#856485", ink: "#2a201c",
  inkMid: "#6b5a52", inkLight: "#9e8878", muted: "#bfac9f",
  divider: "#e8ddd4", fernGreen: "#4e7a52", fernLight: "#d4e8d5",
};

const bleedingOptions = ["None", "Spotting", "Light", "Moderate", "Heavy"];
const nightSweatOptions = ["None", "Mild", "Moderate", "Severe"];
const physicalSymptoms = ["Headache", "Joint pain", "Palpitations", "Breast tenderness", "Bloating", "Migraine"];

const feelingData = [
  { label: "Rough", color: C.rose },
  { label: "Low", color: C.terracotta },
  { label: "Okay", color: C.amber },
  { label: "Good", color: "#7aad7e" },
  { label: "Great", color: C.fernGreen },
];

const feelingColors = { "1": C.rose, "2": C.terracotta, "3": C.amber, "4": "#7aad7e", "5": C.fernGreen };
const feelingLabels = { "1": "Rough", "2": "Low", "3": "Okay", "4": "Good", "5": "Great" };

function blankEntry(dateStr) {
  return {
    date: dateStr, sleepHours: "", feeling: "", bleeding: "",
    wakeUps: "", nightSweats: "", anxiety: "", energy: "",
    brainFog: "", stress: "", physicalSymptoms: [],
    lateAlcohol: "", lateCaffeine: "", notes: "",
  };
}

function bleedingColor(type) {
  if (!type || type === "None") return null;
  if (type === "Spotting") return C.amber;
  if (type === "Light") return C.terracotta;
  if (type === "Moderate") return C.rose;
  return "#8b3030";
}

function avgOf(entries, key) {
  const valid = entries.filter(e => e[key] && !isNaN(parseFloat(e[key])));
  if (!valid.length) return null;
  return (valid.reduce((a, b) => a + parseFloat(b[key]), 0) / valid.length).toFixed(1);
}

function getCycleInsight(entries) {
  const recent = [...entries].sort((a, b) => new Date(a.date) - new Date(b.date)).slice(-14);
  if (recent.length < 3) return { label: "Monitoring", color: C.inkLight, bg: C.parchment, desc: "Keep logging — patterns emerge over 2–3 cycles." };
  const sleepE = recent.filter(e => e.sleepHours);
  const avgSleep = sleepE.length ? sleepE.reduce((a, b) => a + parseFloat(b.sleepHours), 0) / sleepE.length : 0;
  const hasNightSweats = recent.some(e => e.nightSweats && e.nightSweats !== "None");
  const hasSpotting = recent.some(e => e.bleeding === "Spotting");
  const highAnxiety = recent.filter(e => parseInt(e.anxiety) >= 4).length >= 3;
  if (avgSleep >= 6.5 && !hasNightSweats && !highAnxiety) return { label: "Stable Phase", color: C.fernGreen, bg: C.fernLight, desc: "Good sleep and low symptoms — likely a progesterone-supported cycle." };
  if (hasNightSweats && avgSleep < 6) return { label: "Disrupted Phase", color: C.rose, bg: C.roseLight, desc: "Night sweats and poor sleep point to low estrogen/progesterone." };
  if (highAnxiety) return { label: "High Anxiety Phase", color: C.dustyPlum, bg: "#ede0ed", desc: "Elevated anxiety — often linked to estrogen fluctuation." };
  if (hasSpotting) return { label: "Transitional Phase", color: C.amber, bg: C.amberLight, desc: "Spotting pattern — irregular lining shed, common in perimenopause." };
  return { label: "Mixed Signals", color: C.inkMid, bg: C.parchment, desc: "Some disruption present. More data will clarify the pattern." };
}

function detectCycles(entries) {
  const sorted = [...entries].filter(e => e.bleeding && e.bleeding !== "None").sort((a, b) => new Date(a.date) - new Date(b.date));
  if (!sorted.length) return [];
  const episodes = [];
  let current = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const diff = (new Date(sorted[i].date) - new Date(sorted[i-1].date)) / 86400000;
    if (diff <= 2) current.push(sorted[i]);
    else { episodes.push(current); current = [sorted[i]]; }
  }
  episodes.push(current);
  return episodes.map((ep, i) => {
    const next = episodes[i + 1];
    const cycleLength = next ? Math.round((new Date(next[0].date) - new Date(ep[0].date)) / 86400000) : null;
    const spottingDays = ep.filter(e => e.bleeding === "Spotting").length;
    const bleedingDays = ep.filter(e => ["Light","Moderate","Heavy"].includes(e.bleeding)).length;
    const peakFlow = ep.find(e => e.bleeding === "Heavy") ? "Heavy" : ep.find(e => e.bleeding === "Moderate") ? "Moderate" : ep.find(e => e.bleeding === "Light") ? "Light" : "Spotting";
    const totalDays = Math.round((new Date(ep[ep.length-1].date) - new Date(ep[0].date)) / 86400000) + 1;
    return { startDate: ep[0].date, spottingDays, bleedingDays, peakFlow, totalDays, cycleLength, episode: ep };
  }).reverse();
}

// ── UI Primitives ─────────────────────────────────────────────────────────────

const S = {
  input: { width: "100%", background: C.parchment, border: `1.5px solid ${C.divider}`, borderRadius: "12px", padding: "11px 14px", color: C.ink, fontSize: "14px", fontFamily: "'DM Sans', sans-serif", boxSizing: "border-box", outline: "none", resize: "vertical", lineHeight: 1.5 },
  primaryBtn: { width: "100%", padding: "16px", background: `linear-gradient(135deg, ${C.fernGreen}, #3d6642)`, border: "none", borderRadius: "14px", color: "#fff", fontSize: "15px", fontFamily: "'DM Sans', sans-serif", fontWeight: 700, cursor: "pointer", letterSpacing: "0.04em", boxShadow: `0 4px 20px ${C.fernGreen}50` },
  hr: { border: "none", borderTop: `1px solid ${C.divider}`, margin: "22px 0" },
};

function Card({ children, style = {} }) {
  return <div style={{ background: C.card, borderRadius: "20px", padding: "22px", border: `1px solid ${C.cardBorder}`, boxShadow: "0 2px 16px rgba(160,130,110,0.07)", ...style }}>{children}</div>;
}

function Chip({ label }) {
  return <span style={{ background: C.parchment, borderRadius: "20px", padding: "4px 12px", fontSize: "12px", color: C.inkMid, border: `1px solid ${C.divider}` }}>{label}</span>;
}

function FieldBlock({ label, hint, children, mb = 24 }) {
  return (
    <div style={{ marginBottom: mb }}>
      <div style={{ fontSize: "11px", letterSpacing: "0.12em", textTransform: "uppercase", color: C.fernGreen, fontWeight: 700, marginBottom: hint ? "4px" : "10px" }}>{label}</div>
      {hint && <div style={{ fontSize: "12px", color: C.muted, marginBottom: "10px", lineHeight: 1.5 }}>{hint}</div>}
      {children}
    </div>
  );
}

function Pills({ options, value, onChange, colorMap }) {
  return (
    <div style={{ display: "flex", gap: "7px", flexWrap: "wrap" }}>
      {options.map(opt => {
        const sel = value === opt;
        const accent = colorMap?.[opt] || C.fernGreen;
        return (
          <button key={opt} onClick={() => onChange(sel ? "" : opt)} style={{
            padding: "8px 16px", borderRadius: "24px", fontSize: "13px", fontFamily: "'DM Sans', sans-serif",
            cursor: "pointer", background: sel ? accent : C.parchment,
            color: sel ? "#fff" : C.inkMid, border: sel ? `1.5px solid ${accent}` : `1.5px solid ${C.divider}`,
            fontWeight: sel ? 600 : 400, boxShadow: sel ? `0 2px 8px ${accent}40` : "none",
          }}>{opt}</button>
        );
      })}
    </div>
  );
}

function StarScale({ value, onChange, low, high }) {
  const colors = [C.sage, "#8dbf7a", C.amber, C.terracotta, C.rose];
  return (
    <div>
      <div style={{ display: "flex", gap: "8px" }}>
        {[1,2,3,4,5].map(n => {
          const sel = parseInt(value) === n;
          return (
            <button key={n} onClick={() => onChange(sel ? "" : String(n))} style={{
              width: "44px", height: "44px", borderRadius: "50%", fontSize: "15px",
              fontFamily: "'DM Sans', sans-serif", cursor: "pointer",
              background: sel ? colors[n-1] : C.parchment, color: sel ? "#fff" : C.inkLight,
              border: sel ? "none" : `1.5px solid ${C.divider}`, fontWeight: sel ? 700 : 500,
              boxShadow: sel ? `0 4px 12px ${colors[n-1]}50` : "none",
            }}>{n}</button>
          );
        })}
      </div>
      {(low || high) && (
        <div style={{ display: "flex", justifyContent: "space-between", marginTop: "6px" }}>
          <span style={{ fontSize: "11px", color: C.muted }}>{low}</span>
          <span style={{ fontSize: "11px", color: C.muted }}>{high}</span>
        </div>
      )}
    </div>
  );
}

function MultiSelect({ options, value = [], onChange }) {
  const toggle = opt => onChange(value.includes(opt) ? value.filter(v => v !== opt) : [...value, opt]);
  return (
    <div style={{ display: "flex", gap: "7px", flexWrap: "wrap" }}>
      {options.map(opt => {
        const sel = value.includes(opt);
        return (
          <button key={opt} onClick={() => toggle(opt)} style={{
            padding: "7px 14px", borderRadius: "20px", fontSize: "12px", fontFamily: "'DM Sans', sans-serif", cursor: "pointer",
            background: sel ? C.fernLight : C.parchment, color: sel ? C.fernGreen : C.inkLight,
            border: sel ? `1.5px solid ${C.fernGreen}` : `1.5px solid ${C.divider}`, fontWeight: sel ? 600 : 400,
          }}>{opt}</button>
        );
      })}
    </div>
  );
}

function YesNo({ value, onChange }) {
  return (
    <div style={{ display: "flex", gap: "8px" }}>
      {["Yes","No"].map(opt => {
        const sel = value === opt;
        const accent = opt === "Yes" ? C.rose : C.sage;
        return (
          <button key={opt} onClick={() => onChange(sel ? "" : opt)} style={{
            padding: "8px 24px", borderRadius: "22px", fontSize: "13px", fontFamily: "'DM Sans', sans-serif", cursor: "pointer",
            background: sel ? accent : C.parchment, color: sel ? "#fff" : C.inkMid,
            border: sel ? "none" : `1.5px solid ${C.divider}`, fontWeight: sel ? 600 : 400,
            boxShadow: sel ? `0 2px 8px ${accent}40` : "none",
          }}>{opt}</button>
        );
      })}
    </div>
  );
}

// ── Log Form ──────────────────────────────────────────────────────────────────
// key={dateStr} must be set by parent so React remounts on date change

// ── Did You Know facts library ────────────────────────────────────────────────

const DID_YOU_KNOW = [
  {
    text: "Joint pain is one of the most underrecognized perimenopause symptoms. Estrogen has powerful anti-inflammatory properties — as it fluctuates and declines, joints throughout your body can ache, stiffen, and swell. Many women are diagnosed with early arthritis when the real cause is hormonal.",
    color: C.terracotta,
    tag: "Surprising symptom",
  },
  {
    text: "The brain fog you experience in perimenopause is a real, measurable phenomenon. As estrogen declines, your brain's primary fuel source shifts — neurons that ran on estrogen-supported glucose metabolism have to adapt. This transition causes memory lapses, word-finding difficulty, and difficulty concentrating.",
    color: C.dustyPlum,
    tag: "What's really happening",
  },
  {
    text: "Heart palpitations affect up to 25% of women in perimenopause, yet most are never told this is a symptom. Estrogen regulates your heart's electrical system. As it fluctuates, you may feel a racing, fluttering, or skipped heartbeat — usually harmless, but alarming if you don't know why it's happening.",
    color: C.rose,
    tag: "Surprising symptom",
  },
  {
    text: "New or worsening anxiety in your 40s is almost always hormonal, not psychological. Estrogen directly regulates serotonin production. When estrogen drops, serotonin drops with it. Many women are prescribed antidepressants when what they actually need is hormonal support.",
    color: C.dustyPlum,
    tag: "Widely misdiagnosed",
  },
  {
    text: "Perimenopause can begin as early as your late 30s — more than a decade before your last period. The first signs are often subtle: cycles getting slightly shorter, sleep becoming lighter, mild mood changes. Most women don't realize what's happening for years.",
    color: C.fernGreen,
    tag: "Earlier than you think",
  },
  {
    text: "Poor sleep is often the very first sign of perimenopause, appearing years before your periods change. Progesterone is a natural sleep promoter — as it becomes more erratic, the ability to fall and stay asleep is often the first thing affected.",
    color: C.inkMid,
    tag: "First signs",
  },
  {
    text: "Dry, itchy, or suddenly sensitive skin is a perimenopause symptom that almost no one talks about. Estrogen maintains skin collagen and moisture — as it declines, skin can thin, dry out, and become more reactive. The same hormonal shift also affects your eyes, mouth, and vaginal tissue.",
    color: C.amber,
    tag: "Nobody talks about this",
  },
  {
    text: "Spotting before your period — which can last days or even weeks — is caused by low progesterone. Without enough progesterone to stabilize it, your uterine lining sheds slowly and unevenly instead of all at once. This is extremely common in perimenopause and not a sign that anything is wrong.",
    color: C.rose,
    tag: "What spotting actually means",
  },
  {
    text: "Electric shock sensations under your skin, known as formication, are a real perimenopause symptom. Some women describe it as a crawling feeling, pins and needles, or brief zapping sensations — particularly in the face, arms, or legs. It's caused by estrogen's effect on the nervous system.",
    color: C.terracotta,
    tag: "You're not imagining it",
  },
  {
    text: "Memory and word-finding difficulties in perimenopause are temporary. Studies following women through the transition show that cognitive function actually improves after menopause as the brain completes its adaptation. The foggy middle years are not a preview of permanent decline.",
    color: C.fernGreen,
    tag: "Reassuring news",
  },
  {
    text: "Gum problems, tooth sensitivity, and a burning mouth can all be perimenopause symptoms. Estrogen receptors are found throughout your mouth and gums. As estrogen declines, gum tissue can become inflamed, recede faster, or feel different. Dentists rarely make this connection.",
    color: C.amber,
    tag: "Nobody talks about this",
  },
  {
    text: "Waking between 1–3am is one of the most characteristic signs of low progesterone. Progesterone promotes deep sleep and has a calming effect on the brain. When it drops — particularly in anovulatory cycles — the 1–3am wake window is extremely common, often accompanied by a feeling of alertness or anxiety.",
    color: C.inkMid,
    tag: "The 1–3am wake",
  },
  {
    text: "Alcohol affects perimenopausal women very differently than it did in their 30s. Even one drink in the evening can significantly worsen night sweats, disrupt sleep architecture, and amplify anxiety the next day. This isn't tolerance — it's estrogen's role in alcohol metabolism changing.",
    color: C.terracotta,
    tag: "Why alcohol hits differently",
  },
  {
    text: "Headaches and migraines often get worse in perimenopause before they get better. Estrogen fluctuation is one of the most powerful migraine triggers known. The erratic rise and fall of estrogen during perimenopause — rather than just low estrogen — is what drives headache frequency up.",
    color: C.rose,
    tag: "Surprising symptom",
  },
  {
    text: "More than a third of women experiencing perimenopause symptoms go undiagnosed — many for over a year. Symptoms like anxiety, fatigue, brain fog, and poor sleep are often attributed to stress, depression, or aging rather than hormonal change. This is why tracking matters so much.",
    color: C.fernGreen,
    tag: "Why tracking matters",
  },
  {
    text: "Strength training is one of the most evidence-backed interventions for perimenopause. It supports bone density (which drops as estrogen declines), improves insulin sensitivity, reduces night sweats, and supports mood through endorphin and growth hormone release. Even two sessions a week makes a measurable difference.",
    color: C.sage,
    tag: "What actually helps",
  },
  {
    text: "Magnesium deficiency is extremely common in perimenopausal women and worsens almost every symptom — sleep, anxiety, headaches, muscle tension, and mood. Magnesium glycinate (300–400mg before bed) is one of the most widely recommended supplements among perimenopause specialists.",
    color: C.fernGreen,
    tag: "What actually helps",
  },
  {
    text: "Digestive changes — bloating, constipation, or increased sensitivity to foods — are a perimenopause symptom. Estrogen influences gut motility and the gut microbiome. As it shifts, many women find their digestion changes, foods they tolerated easily cause bloating, or their bowel habits shift.",
    color: C.amber,
    tag: "Nobody talks about this",
  },
  {
    text: "Testosterone also declines during perimenopause, not just estrogen. This is often what drives low libido, reduced motivation, fatigue, and loss of that driven feeling you used to have. It's rarely discussed but affects the majority of women in this transition.",
    color: C.dustyPlum,
    tag: "The missing hormone",
  },
  {
    text: "Hot flashes and night sweats are not just temperature issues — they're cardiovascular events. During a flash, your heart rate increases, blood vessels dilate, and blood flow to the skin surges. Frequent, severe hot flashes are now linked to increased cardiovascular risk, which is why treating them matters beyond comfort.",
    color: C.rose,
    tag: "More than discomfort",
  },
];

function getRandomInsight(lastIndex) {
  let idx;
  do { idx = Math.floor(Math.random() * DID_YOU_KNOW.length); }
  while (idx === lastIndex && DID_YOU_KNOW.length > 1);
  return { ...DID_YOU_KNOW[idx], index: idx };
}

// ── Treatment options ─────────────────────────────────────────────────────────

const TREATMENTS = {
  hormones: ["HRT patch", "HRT pill", "HRT gel", "Progesterone", "HRT cream"],
  supplements: ["Magnesium", "Evening primrose", "Black cohosh", "Vitamin D", "Omega 3", "B vitamins"],
  lifestyle: ["No alcohol", "Exercise", "Meditation", "Cold exposure", "Early bedtime"],
  alternative: ["Acupuncture", "Therapy", "Herbalist", "Yoga"],
};

function LogForm({ dateStr, entries, setEntries, onSaved, compact }) {
  const todayStr = new Date().toISOString().split("T")[0];
  const isToday = dateStr === todayStr;
  const existing = entries.find(e => e.date === dateStr);

  const [feeling, setFeeling] = useState(existing?.feeling || "");
  const [bleeding, setBleeding] = useState(existing?.bleeding || "");
  const [sleepHours, setSleepHours] = useState(existing?.sleepHours || "");
  const [wakeUps, setWakeUps] = useState(existing?.wakeUps || "");
  const [nightSweats, setNightSweats] = useState(existing?.nightSweats || "");
  const [anxiety, setAnxiety] = useState(existing?.anxiety || "");
  const [energy, setEnergy] = useState(existing?.energy || "");
  const [brainFog, setBrainFog] = useState(existing?.brainFog || "");
  const [stress, setStress] = useState(existing?.stress || "");
  const [physSymptoms, setPhysSymptoms] = useState(existing?.physicalSymptoms || []);
  const [lateAlcohol, setLateAlcohol] = useState(existing?.lateAlcohol || "");
  const [lateCaffeine, setLateCaffeine] = useState(existing?.lateCaffeine || "");
  const [treatments, setTreatments] = useState(existing?.treatments || []);
  const [notes, setNotes] = useState(existing?.notes || "");
  const [expanded, setExpanded] = useState(false);
  const [saved, setSaved] = useState(false);
  const [insight, setInsight] = useState(null);
  const [lastInsightIndex, setLastInsightIndex] = useState(-1);

  const toggleTreatment = t => setTreatments(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);

  const canSave = !!(feeling || bleeding);

  const save = () => {
    const entry = { date: dateStr, feeling, bleeding, sleepHours, wakeUps, nightSweats, anxiety, energy, brainFog, stress, physicalSymptoms: physSymptoms, lateAlcohol, lateCaffeine, treatments, notes };
    const updated = existing
      ? entries.map(e => e.date === dateStr ? entry : e)
      : [...entries, entry];
    setEntries(updated);
    setSaved(true);
    setTimeout(() => {
      setSaved(false);
      onSaved?.();
      const tip = getRandomInsight(lastInsightIndex);
      setLastInsightIndex(tip.index);
      setInsight(tip);
    }, 800);
  };

  return (
    <div>
      {!compact && (
        <div style={{ fontSize: "13px", color: C.muted, marginBottom: "20px", fontStyle: "italic" }}>
          {isToday ? "Today — " : ""}{new Date(dateStr + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
        </div>
      )}

      <Card style={{ marginBottom: "14px" }}>
        {!compact && (
          <div style={{ fontSize: "10px", letterSpacing: "0.18em", textTransform: "uppercase", color: C.muted, marginBottom: "22px" }}>
            {isToday ? "Daily check-in · ~30 seconds" : "Logging past day"}
          </div>
        )}

        <FieldBlock label="How are you feeling?" mb={24}>
          <div style={{ display: "flex", gap: "8px" }}>
            {feelingData.map((f, i) => {
              const n = String(i + 1);
              const sel = feeling === n;
              return (
                <button key={n} onClick={() => setFeeling(sel ? "" : n)} style={{
                  flex: 1, padding: "16px 0 12px", borderRadius: "14px", cursor: "pointer",
                  background: sel ? f.color + "14" : C.parchment,
                  border: sel ? `2px solid ${f.color}` : `2px solid ${C.divider}`,
                  display: "flex", flexDirection: "column", alignItems: "center", gap: "8px",
                  boxShadow: sel ? `0 4px 14px ${f.color}28` : "none",
                }}>
                  <div style={{ width: "28px", height: "28px", borderRadius: "50%", background: sel ? f.color : C.divider, boxShadow: sel ? `0 2px 8px ${f.color}60` : "none" }} />
                  <span style={{ fontSize: "10px", color: sel ? f.color : C.muted, fontWeight: sel ? 700 : 400, fontFamily: "'DM Sans', sans-serif", letterSpacing: "0.05em", textTransform: "uppercase" }}>{f.label}</span>
                </button>
              );
            })}
          </div>
        </FieldBlock>

        <FieldBlock label="Sleep last night" hint="Optional" mb={24}>
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <input type="number" min="0" max="12" step="0.5" value={sleepHours}
              onChange={e => setSleepHours(e.target.value)} placeholder="0"
              style={{ ...S.input, width: "84px", textAlign: "center", fontSize: "26px", padding: "8px", fontWeight: 600 }} />
            <div>
              <div style={{ fontSize: "13px", color: C.inkMid }}>hours</div>
              {sleepHours && (
                <div style={{ fontSize: "12px", fontWeight: 700, marginTop: "2px", color: parseFloat(sleepHours) >= 7 ? C.fernGreen : parseFloat(sleepHours) >= 5.5 ? C.amber : C.rose }}>
                  {parseFloat(sleepHours) >= 7 ? "✓ Good" : parseFloat(sleepHours) >= 5.5 ? "~ Fair" : "↓ Poor"}
                </div>
              )}
            </div>
          </div>
        </FieldBlock>

        <FieldBlock label="Bleeding / Spotting" mb={0}>
          <Pills options={bleedingOptions} value={bleeding} onChange={setBleeding}
            colorMap={{ None: C.inkLight, Spotting: C.amber, Light: C.terracotta, Moderate: C.rose, Heavy: "#8b3030" }} />
        </FieldBlock>
      </Card>

      <button onClick={() => setExpanded(e => !e)} style={{
        width: "100%", padding: "13px", background: C.parchment, border: `1.5px dashed ${C.divider}`,
        borderRadius: "14px", color: C.inkLight, fontSize: "13px", fontFamily: "'DM Sans', sans-serif",
        cursor: "pointer", marginBottom: "14px", display: "flex", alignItems: "center", justifyContent: "center", gap: "8px",
      }}>
        <span style={{ fontSize: "11px" }}>{expanded ? "▲" : "▼"}</span>
        <span>{expanded ? "Hide details" : "Add more detail (optional)"}</span>
      </button>

      {expanded && (
        <Card style={{ marginBottom: "14px" }}>
          <FieldBlock label="Night wake-ups" hint="Did you wake between 1–3am?">
            <Pills options={["No", "Yes — briefly", "Yes — wide awake"]} value={wakeUps} onChange={setWakeUps} />
          </FieldBlock>
          <FieldBlock label="Night sweats">
            <Pills options={nightSweatOptions} value={nightSweats} onChange={setNightSweats}
              colorMap={{ None: C.inkLight, Mild: C.amber, Moderate: C.terracotta, Severe: C.rose }} />
          </FieldBlock>
          <div style={S.hr} />
          <FieldBlock label="Anxiety" hint="1 = calm  ·  5 = very anxious">
            <StarScale value={anxiety} onChange={setAnxiety} low="Calm" high="Very anxious" />
          </FieldBlock>
          <FieldBlock label="Energy" hint="1 = exhausted  ·  5 = energized">
            <StarScale value={energy} onChange={setEnergy} low="Exhausted" high="Energized" />
          </FieldBlock>
          <FieldBlock label="Brain fog" hint="1 = sharp  ·  5 = very foggy">
            <StarScale value={brainFog} onChange={setBrainFog} low="Sharp" high="Very foggy" />
          </FieldBlock>
          <FieldBlock label="Stress" hint="1 = calm  ·  5 = very stressed">
            <StarScale value={stress} onChange={setStress} low="Calm" high="Very stressed" />
          </FieldBlock>
          <div style={S.hr} />
          <FieldBlock label="Physical symptoms" hint="Tap anything present">
            <MultiSelect options={physicalSymptoms} value={physSymptoms} onChange={setPhysSymptoms} />
          </FieldBlock>
          <div style={S.hr} />
          <FieldBlock label="Alcohol after 2pm?">
            <YesNo value={lateAlcohol} onChange={setLateAlcohol} />
          </FieldBlock>
          <FieldBlock label="Caffeine after 2pm?">
            <YesNo value={lateCaffeine} onChange={setLateCaffeine} />
          </FieldBlock>
          <div style={S.hr} />

          {/* Treatments */}
          <div style={{ marginBottom: "0" }}>
            <div style={{ fontSize: "11px", letterSpacing: "0.12em", textTransform: "uppercase", color: C.fernGreen, fontWeight: 700, marginBottom: "4px" }}>Treatments & Remedies</div>
            <div style={{ fontSize: "12px", color: C.muted, marginBottom: "14px" }}>What are you trying today?</div>
            {Object.entries(TREATMENTS).map(([category, options]) => (
              <div key={category} style={{ marginBottom: "14px" }}>
                <div style={{ fontSize: "10px", letterSpacing: "0.14em", textTransform: "uppercase", color: C.inkLight, fontWeight: 700, marginBottom: "8px" }}>{category}</div>
                <div style={{ display: "flex", gap: "7px", flexWrap: "wrap" }}>
                  {options.map(opt => {
                    const sel = treatments.includes(opt);
                    return (
                      <button key={opt} onClick={() => toggleTreatment(opt)} style={{
                        padding: "6px 12px", borderRadius: "20px", fontSize: "12px",
                        fontFamily: "'DM Sans', sans-serif", cursor: "pointer",
                        background: sel ? C.fernLight : C.parchment,
                        color: sel ? C.fernGreen : C.inkLight,
                        border: sel ? `1.5px solid ${C.fernGreen}` : `1.5px solid ${C.divider}`,
                        fontWeight: sel ? 600 : 400,
                      }}>{opt}</button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>

          <div style={S.hr} />
          <FieldBlock label="Notes" mb={0}>
            <textarea value={notes} onChange={e => setNotes(e.target.value)}
              placeholder="Anything worth noting..." rows={3} style={S.input} />
          </FieldBlock>
        </Card>
      )}

      {!canSave && (
        <div style={{ fontSize: "12px", color: C.muted, textAlign: "center", marginBottom: "12px" }}>
          Choose at least a feeling or bleeding level to save
        </div>
      )}

      <button onClick={save} disabled={!canSave} style={{
        ...S.primaryBtn,
        opacity: canSave ? 1 : 0.35,
        cursor: canSave ? "pointer" : "not-allowed",
      }}>
        {saved ? "✓ Saved" : existing ? "Update Entry" : "Save Entry"}
      </button>

      {/* Insight modal overlay */}
      {insight && (
        <div style={{
          position: "fixed", top: 0, left: 0, right: 0, bottom: 0,
          background: "rgba(42,32,28,0.6)", backdropFilter: "blur(4px)",
          zIndex: 1000, display: "flex", alignItems: "flex-end", justifyContent: "center",
          padding: "0 0 20px 0",
        }} onClick={() => setInsight(null)}>
          <div onClick={e => e.stopPropagation()} style={{
            background: C.card, borderRadius: "24px 24px 20px 20px",
            padding: "28px 24px 32px", maxWidth: "480px", width: "100%",
            boxShadow: "0 -8px 40px rgba(42,32,28,0.2)",
            borderTop: `4px solid ${insight.color}`,
          }}>
            {/* Handle bar */}
            <div style={{ width: "36px", height: "4px", borderRadius: "2px", background: C.divider, margin: "0 auto 20px" }} />

            <div style={{ fontSize: "10px", letterSpacing: "0.16em", textTransform: "uppercase", color: insight.color, fontWeight: 700, marginBottom: "8px" }}>
              Ferne insight
            </div>
            <div style={{ fontSize: "15px", fontFamily: "'Cormorant Garamond', serif", color: C.ink, fontWeight: 600, marginBottom: "12px", lineHeight: 1.3 }}>
              What this might mean
            </div>
            <div style={{ fontSize: "14px", color: C.inkMid, lineHeight: 1.75, marginBottom: "24px" }}>
              {insight.text}
            </div>
            <button onClick={() => setInsight(null)} style={{
              ...S.primaryBtn,
              background: insight.color,
              boxShadow: `0 4px 20px ${insight.color}50`,
            }}>
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Log Tab ───────────────────────────────────────────────────────────────────

function LogTab({ entries, setEntries }) {
  const todayStr = new Date().toISOString().split("T")[0];
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [weekOffset, setWeekOffset] = useState(0); // 0 = current week, -1 = last week etc

  const getWeekDates = (offset) => {
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (6 - i) + (offset * 7));
      return d.toISOString().split("T")[0];
    });
  };

  const weekDates = getWeekDates(weekOffset);
  const weekStart = new Date(weekDates[0] + "T12:00:00");
  const weekEnd = new Date(weekDates[6] + "T12:00:00");
  const isCurrentWeek = weekOffset === 0;

  const weekLabel = isCurrentWeek ? "This week" :
    weekOffset === -1 ? "Last week" :
    `${weekStart.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${weekEnd.toLocaleDateString("en-US", { month: "short", day: "numeric" })}`;

  return (
    <div>
      <div style={{ marginBottom: "20px" }}>
        {/* Week navigation */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "12px" }}>
          <button onClick={() => setWeekOffset(w => w - 1)} style={{
            background: "none", border: `1.5px solid ${C.divider}`, borderRadius: "20px",
            padding: "5px 14px", cursor: "pointer", color: C.inkLight, fontSize: "18px",
            fontFamily: "'DM Sans', sans-serif", lineHeight: 1,
          }}>‹</button>
          <div style={{ fontSize: "12px", color: C.inkMid, fontWeight: 600, letterSpacing: "0.04em" }}>{weekLabel}</div>
          <button onClick={() => setWeekOffset(w => w + 1)} disabled={isCurrentWeek} style={{
            background: "none", border: `1.5px solid ${C.divider}`, borderRadius: "20px",
            padding: "5px 14px", cursor: isCurrentWeek ? "default" : "pointer",
            color: isCurrentWeek ? C.divider : C.inkLight, fontSize: "18px",
            fontFamily: "'DM Sans', sans-serif", lineHeight: 1,
          }}>›</button>
        </div>

        {/* Day strip */}
        <div style={{ display: "flex", gap: "6px" }}>
          {weekDates.map(date => {
            const d = new Date(date + "T12:00:00");
            const isSel = date === selectedDate;
            const logged = entries.some(e => e.date === date);
            const isFuture = date > todayStr;
            return (
              <button key={date} onClick={() => !isFuture && setSelectedDate(date)} style={{
                flex: 1, padding: "10px 4px", borderRadius: "14px", cursor: isFuture ? "default" : "pointer",
                background: isSel ? C.fernGreen : C.parchment,
                border: isSel ? "none" : `1.5px solid ${C.divider}`,
                display: "flex", flexDirection: "column", alignItems: "center", gap: "4px",
                boxShadow: isSel ? `0 4px 14px ${C.fernGreen}40` : "none",
                opacity: isFuture ? 0.3 : 1,
              }}>
                <span style={{ fontSize: "9px", textTransform: "uppercase", letterSpacing: "0.08em", color: isSel ? "rgba(255,255,255,0.7)" : C.muted, fontWeight: 600 }}>
                  {d.toLocaleDateString("en-US", { weekday: "short" })}
                </span>
                <span style={{ fontSize: "17px", fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, color: isSel ? "#fff" : C.ink }}>
                  {d.getDate()}
                </span>
                <div style={{ width: "5px", height: "5px", borderRadius: "50%", background: logged ? (isSel ? "rgba(255,255,255,0.8)" : C.fernGreen) : "transparent" }} />
              </button>
            );
          })}
        </div>
      </div>
      <LogForm key={selectedDate} dateStr={selectedDate} entries={entries} setEntries={setEntries} />
    </div>
  );
}

// ── Patterns Tab ──────────────────────────────────────────────────────────────

function PatternsTab({ entries }) {
  const last30 = [...entries].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 30);
  const insight = getCycleInsight(entries);
  const avgSleep = avgOf(last30, "sleepHours");
  const avgAnxiety = avgOf(last30, "anxiety");
  const nightSweatDays = last30.filter(e => e.nightSweats && e.nightSweats !== "None").length;
  const spottingDays = last30.filter(e => e.bleeding === "Spotting").length;
  const bleedingDays = last30.filter(e => ["Light","Moderate","Heavy"].includes(e.bleeding)).length;
  const wakeUpDays = last30.filter(e => e.wakeUps && e.wakeUps !== "No").length;
  const lateAlcoholDays = last30.filter(e => e.lateAlcohol === "Yes").length;
  const symptomCounts = {};
  last30.forEach(e => (e.physicalSymptoms || []).forEach(s => { symptomCounts[s] = (symptomCounts[s] || 0) + 1; }));
  const topSymptoms = Object.entries(symptomCounts).sort((a, b) => b[1] - a[1]).slice(0, 3);

  const [aiInsight, setAiInsight] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  const generateInsight = () => {
    if (entries.length < 3) return;
    setAiLoading(true);
    setAiInsight(null);

    // Gather all the signals
    const cycles = detectCycles(entries);
    const cycleLengths = cycles.filter(c => c.cycleLength).map(c => c.cycleLength);
    const avgCycleLength = cycleLengths.length ? Math.round(cycleLengths.reduce((a,b) => a+b,0) / cycleLengths.length) : null;
    const hasLongCycles = cycleLengths.some(c => c > 45);
    const hasShortCycles = cycleLengths.some(c => c < 32);
    const hasMixedCycles = hasLongCycles && hasShortCycles;
    const mostRecentCycle = cycles[0];
    const spottingDominant = mostRecentCycle && mostRecentCycle.spottingDays > mostRecentCycle.bleedingDays;

    const avgSleepVal = avgSleep ? parseFloat(avgSleep) : null;
    const poorSleep = avgSleepVal && avgSleepVal < 6;
    const goodSleep = avgSleepVal && avgSleepVal >= 7;
    const frequentWakeUps = wakeUpDays >= 5;
    const severeNightSweats = last30.filter(e => e.nightSweats === "Severe" || e.nightSweats === "Moderate").length >= 4;

    const avgAnxietyVal = avgAnxiety ? parseFloat(avgAnxiety) : null;
    const highAnxiety = avgAnxietyVal && avgAnxietyVal >= 3.5;
    const avgEnergyVal = avgOf(last30, "energy");
    const lowEnergy = avgEnergyVal && parseFloat(avgEnergyVal) <= 2.5;
    const brainFogDays = last30.filter(e => parseInt(e.brainFog) >= 4).length;
    const goodDays = last30.filter(e => parseInt(e.feeling) >= 4).length;
    const roughDays = last30.filter(e => parseInt(e.feeling) <= 2).length;

    const treatmentCounts = {};
    last30.forEach(e => (e.treatments || []).forEach(t => { treatmentCounts[t] = (treatmentCounts[t] || 0) + 1; }));
    const usingMagnesium = treatmentCounts["Magnesium"] >= 5;
    const usingHRT = Object.keys(treatmentCounts).some(t => t.startsWith("HRT") && treatmentCounts[t] >= 5);
    const topTreatment = Object.entries(treatmentCounts).sort((a,b) => b[1]-a[1])[0];

    const hasJointPain = symptomCounts["Joint pain"] >= 4;
    const hasPalpitations = symptomCounts["Palpitations"] >= 3;
    const hasHeadaches = symptomCounts["Headache"] >= 4;

    // Build the insight paragraph by paragraph
    const paragraphs = [];

    // ── Paragraph 1: Cycle pattern ──
    if (hasMixedCycles && avgCycleLength) {
      paragraphs.push(`Your cycle data tells a clear perimenopause story. The alternating pattern between longer cycles (${Math.max(...cycleLengths)} days) and shorter ones (${Math.min(...cycleLengths)} days) is a classic sign of irregular ovulation — some months your ovaries are firing normally, others they're not. This isn't something going wrong; it's your hormonal system in transition, and tracking it is exactly the right thing to be doing.`);
    } else if (hasLongCycles && avgCycleLength) {
      paragraphs.push(`Your cycles are running longer than average at around ${avgCycleLength} days, which strongly suggests some of these are anovulatory — months where ovulation doesn't happen. Without ovulation, your body produces little to no progesterone, which explains a lot. Anovulatory cycles are one of the most common patterns in perimenopause and are entirely normal at this stage.`);
    } else if (spottingDominant && mostRecentCycle) {
      paragraphs.push(`Your recent period pattern — mostly spotting with minimal flow — is a hallmark of low progesterone. When progesterone levels are insufficient, the uterine lining doesn't build evenly, so it sheds slowly and unevenly rather than all at once. This is very typical in perimenopause and not a cause for concern, but it's a strong signal about where you are hormonally.`);
    } else if (cycles.length > 0) {
      paragraphs.push(`Your cycle history is building a useful picture. With ${cycles.length} period episode${cycles.length > 1 ? "s" : ""} logged${avgCycleLength ? ` and an average cycle length of ${avgCycleLength} days` : ""}, you're giving Ferne the data it needs to identify your patterns over time. Keep logging consistently — the picture gets clearer with each cycle.`);
    }

    // ── Paragraph 2: Sleep ──
    if (poorSleep && frequentWakeUps && severeNightSweats) {
      paragraphs.push(`Your sleep is significantly disrupted right now — averaging ${avgSleepVal.toFixed(1)} hours with frequent wake-ups and night sweats. This triple combination points to estrogen fluctuation affecting your hypothalamus, the brain's thermostat. The 1–3am wake window you may be experiencing is characteristic of this — your body temperature dips, triggers a response, and cortisol spikes make it hard to fall back asleep. This is one of the most treatable aspects of perimenopause.`);
    } else if (poorSleep && frequentWakeUps) {
      paragraphs.push(`Your sleep is averaging ${avgSleepVal.toFixed(1)} hours with wake-ups on ${wakeUpDays} nights out of ${last30.length} logged. Broken sleep in perimenopause is most commonly driven by low progesterone — progesterone is naturally sleep-promoting, and when it drops (especially in anovulatory cycles), the 1–3am waking pattern often emerges. Magnesium glycinate before bed is one of the most evidence-supported supplements for this specific issue.`);
    } else if (goodSleep) {
      paragraphs.push(`Your sleep is a real bright spot — averaging ${avgSleepVal.toFixed(1)} hours is genuinely good for someone in perimenopause. Good sleep is often a marker of a progesterone-supported cycle, meaning you may be ovulating more consistently right now. Notice if your mood and energy track alongside your better sleep months — this is the progesterone connection at work.`);
    } else if (severeNightSweats) {
      paragraphs.push(`You're logging significant night sweats — a sign of estrogen fluctuation affecting your body's temperature regulation. Even if you're sleeping a reasonable number of hours, night sweats fragment your sleep architecture in ways that affect how rested you feel. Keeping your bedroom cool, avoiding alcohol in the evening, and wearing breathable fabrics can meaningfully reduce their frequency.`);
    }

    // ── Paragraph 3: Mood, energy, other symptoms ──
    const moodPoints = [];
    if (highAnxiety) moodPoints.push(`anxiety averaging ${avgAnxietyVal.toFixed(1)}/5`);
    if (lowEnergy) moodPoints.push(`low energy`);
    if (brainFogDays >= 4) moodPoints.push(`brain fog on ${brainFogDays} days`);
    if (hasJointPain) moodPoints.push(`joint pain`);
    if (hasPalpitations) moodPoints.push(`palpitations`);
    if (hasHeadaches) moodPoints.push(`headaches`);

    if (moodPoints.length >= 2) {
      paragraphs.push(`Beyond sleep, you're logging ${moodPoints.slice(0,-1).join(", ")} and ${moodPoints[moodPoints.length-1]}. These symptoms are all connected — estrogen directly regulates serotonin, dopamine, and inflammatory pathways, so when it fluctuates, mood, cognition, and physical comfort all shift together. This isn't anxiety or aging — it's hormonal. Tracking these patterns is giving you real evidence to bring to your doctor.`);
    } else if (highAnxiety) {
      paragraphs.push(`The anxiety you're logging — averaging ${avgAnxietyVal.toFixed(1)}/5 — is one of the most underrecognized perimenopause symptoms. Estrogen directly influences serotonin production, so as estrogen fluctuates, anxiety often spikes in ways that feel completely disconnected from what's actually happening in your life. If your anxiety is tracking with certain cycle phases, that correlation is clinically meaningful and worth discussing with your doctor.`);
    } else if (goodDays > roughDays && goodDays >= 5) {
      paragraphs.push(`Your mood and energy are holding up reasonably well — ${goodDays} good or great days in this period is something to notice. When your overall feeling score is higher, it often corresponds to more hormonal stability. If you can identify what's different on those better days — sleep, stress, alcohol, exercise — you're building a personal protocol that's specific to your biology.`);
    }

    // ── Paragraph 4: Treatments ──
    if (usingHRT) {
      paragraphs.push(`You're logging HRT consistently, which is worth tracking carefully alongside your symptoms. The first 3 months on HRT are often about finding the right dose and delivery method — your data here is genuinely useful for those conversations with your prescriber. Note which symptoms have shifted since you started.`);
    } else if (usingMagnesium) {
      paragraphs.push(`You're logging magnesium consistently — good instinct. Magnesium glycinate specifically supports sleep quality and helps regulate cortisol, which is often dysregulated in perimenopause. Give it at least 6–8 weeks of consistent use before evaluating its effect, and Ferne will help you see if your sleep data shifts.`);
    } else if (topTreatment && topTreatment[1] >= 5) {
      paragraphs.push(`You've been consistent with ${topTreatment[0]} — ${topTreatment[1]} days logged this month. Keep tracking it alongside your symptoms and Ferne will start to surface correlations over time. The most useful data you can build is which interventions actually move the needle for you specifically.`);
    } else if (Object.keys(treatmentCounts).length === 0 && (poorSleep || highAnxiety)) {
      paragraphs.push(`You're not currently logging any treatments or supplements. Given your sleep pattern${highAnxiety ? " and anxiety levels" : ""}, magnesium glycinate (300–400mg before bed) and reducing alcohol and caffeine after 2pm are two evidence-based starting points that many women in perimenopause find genuinely helpful. Log what you try and Ferne will track whether it makes a difference.`);
    }

    // ── Closing encouragement ──
    const closings = [
      `You're doing exactly the right thing by tracking this carefully — the data you're building is more useful than most women bring to their doctors in years of appointments.`,
      `Every day you log is a data point that makes Ferne's picture of your hormonal health more complete and more useful.`,
      `Understanding what's happening in your body is the first step to feeling more in control of it — and you're already doing that.`,
      `The patterns you're uncovering are real, specific, and actionable — keep going.`,
    ];
    paragraphs.push(closings[Math.floor(Math.random() * closings.length)]);

    // Simulate a brief loading moment so it feels like analysis
    setTimeout(() => {
      setAiInsight(paragraphs.join("\n\n"));
      setAiLoading(false);
    }, 1200);
  };

  const StatCard = ({ label, value, sub, color }) => (
    <div style={{ background: C.card, borderRadius: "16px", padding: "16px", border: `1px solid ${C.cardBorder}`, boxShadow: "0 2px 10px rgba(160,130,110,0.06)" }}>
      <div style={{ fontSize: "10px", color: C.muted, textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: "8px" }}>{label}</div>
      <div style={{ fontSize: "26px", color: color || C.ink, fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, lineHeight: 1 }}>{value ?? "—"}</div>
      {sub && <div style={{ fontSize: "11px", color: C.muted, marginTop: "4px" }}>{sub}</div>}
    </div>
  );

  return (
    <div>
      {/* AI Insight Card */}
      <div style={{ background: `linear-gradient(135deg, ${C.fernLight}, ${C.amberLight})`, borderRadius: "20px", padding: "20px", marginBottom: "18px", border: `1px solid ${C.fernGreen}20` }}>
        <div style={{ fontSize: "10px", letterSpacing: "0.16em", textTransform: "uppercase", color: C.fernGreen, fontWeight: 700, marginBottom: "6px" }}>Ferne intelligence</div>
        <div style={{ fontSize: "17px", fontFamily: "'Cormorant Garamond', serif", color: C.ink, marginBottom: "10px", lineHeight: 1.3 }}>
          What does your data actually mean?
        </div>

        {!aiInsight && !aiLoading && (
          <div style={{ fontSize: "13px", color: C.inkMid, lineHeight: 1.65, marginBottom: "14px" }}>
            Ferne will analyze your logged patterns and explain what they likely mean for your hormones — personally, not generically.
          </div>
        )}

        {aiLoading && (
          <div style={{ marginBottom: "14px" }}>
            <div style={{ fontSize: "13px", color: C.inkMid, marginBottom: "10px", fontStyle: "italic" }}>Analyzing your patterns...</div>
            <div style={{ height: "4px", background: C.divider, borderRadius: "2px", overflow: "hidden" }}>
              <div style={{ height: "100%", width: "40%", background: C.fernGreen, borderRadius: "2px", animation: "slide 1.5s ease-in-out infinite" }} />
            </div>
            <style>{`@keyframes slide { 0% { transform: translateX(-100%) } 100% { transform: translateX(350%) } }`}</style>
          </div>
        )}

        {aiInsight && (
          <div style={{ marginBottom: "14px" }}>
            <div style={{ fontSize: "14px", color: C.ink, lineHeight: 1.8, whiteSpace: "pre-wrap" }}>{aiInsight}</div>
            <button onClick={() => setAiInsight(null)} style={{ marginTop: "12px", background: "none", border: "none", color: C.muted, fontSize: "12px", cursor: "pointer", fontFamily: "'DM Sans', sans-serif", padding: 0 }}>
              Refresh analysis ↺
            </button>
          </div>
        )}

        {!aiInsight && (
          <button onClick={generateInsight} disabled={aiLoading || entries.length < 3} style={{
            ...S.primaryBtn,
            opacity: aiLoading || entries.length < 3 ? 0.5 : 1,
            cursor: aiLoading || entries.length < 3 ? "default" : "pointer",
          }}>
            {aiLoading ? "Analyzing..." : entries.length < 3 ? "Log more days to unlock" : "Analyze my patterns"}
          </button>
        )}
      </div>

      {/* Phase card */}
      <div style={{ background: insight.bg, borderRadius: "20px", padding: "20px", marginBottom: "18px", borderLeft: `4px solid ${insight.color}` }}>
        <div style={{ fontSize: "10px", letterSpacing: "0.14em", textTransform: "uppercase", color: insight.color, marginBottom: "6px", fontWeight: 700 }}>Current phase</div>
        <div style={{ fontSize: "22px", fontFamily: "'Cormorant Garamond', serif", color: C.ink, marginBottom: "6px", fontWeight: 600 }}>{insight.label}</div>
        <div style={{ fontSize: "13px", color: C.inkMid, lineHeight: 1.65 }}>{insight.desc}</div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "14px" }}>
        <StatCard label="Avg sleep" value={avgSleep ? `${avgSleep}h` : "—"} sub="last 30 days" color={avgSleep >= 7 ? C.fernGreen : avgSleep >= 5.5 ? C.amber : C.rose} />
        <StatCard label="Night wake-ups" value={wakeUpDays} sub="days last 30" />
        <StatCard label="Night sweats" value={nightSweatDays} sub="days last 30" />
        <StatCard label="Spotting days" value={spottingDays} sub="last 30" />
        <StatCard label="Bleeding days" value={bleedingDays} sub="last 30" />
        <StatCard label="Avg anxiety" value={avgAnxiety ?? "—"} sub="out of 5" color={avgAnxiety >= 4 ? C.rose : avgAnxiety >= 3 ? C.amber : C.fernGreen} />
      </div>

      {lateAlcoholDays > 3 && (
        <Card style={{ marginBottom: "12px", borderLeft: `4px solid ${C.amber}` }}>
          <div style={{ fontSize: "12px", color: C.amber, marginBottom: "4px", fontWeight: 700 }}>Pattern noticed</div>
          <div style={{ fontSize: "13px", color: C.inkMid, lineHeight: 1.65 }}>Alcohol after 2pm logged {lateAlcoholDays} days this month — this can worsen night sweats and sleep disruption.</div>
        </Card>
      )}

      {topSymptoms.length > 0 && (
        <Card style={{ marginBottom: "12px" }}>
          <div style={{ fontSize: "10px", color: C.muted, textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: "12px" }}>Top physical symptoms</div>
          {topSymptoms.map(([s, count]) => (
            <div key={s} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: `1px solid ${C.divider}` }}>
              <span style={{ fontSize: "13px", color: C.inkMid }}>{s}</span>
              <span style={{ fontSize: "12px", color: C.fernGreen, background: C.fernLight, padding: "3px 12px", borderRadius: "20px", fontWeight: 600 }}>{count} days</span>
            </div>
          ))}
        </Card>
      )}

      {(() => {
        const treatmentCounts = {};
        last30.forEach(e => (e.treatments || []).forEach(t => { treatmentCounts[t] = (treatmentCounts[t] || 0) + 1; }));
        const topTreatments = Object.entries(treatmentCounts).sort((a,b) => b[1]-a[1]).slice(0, 4);
        if (!topTreatments.length) return null;
        return (
          <Card style={{ marginBottom: "12px" }}>
            <div style={{ fontSize: "10px", color: C.muted, textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: "12px" }}>What you're trying</div>
            {topTreatments.map(([t, count]) => (
              <div key={t} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: `1px solid ${C.divider}` }}>
                <span style={{ fontSize: "13px", color: C.inkMid }}>{t}</span>
                <span style={{ fontSize: "12px", color: C.fernGreen, background: C.fernLight, padding: "3px 12px", borderRadius: "20px", fontWeight: 600 }}>{count} days</span>
              </div>
            ))}
          </Card>
        );
      })()}

      {entries.length < 7 && (
        <div style={{ background: C.fernLight, borderRadius: "16px", padding: "16px", marginTop: "14px", fontSize: "13px", color: C.inkMid, lineHeight: 1.7, border: `1px solid ${C.fernGreen}25` }}>
          Log at least 7 days to see meaningful patterns. Consistency matters more than completeness.
        </div>
      )}
    </div>
  );
}

// ── History Tab ───────────────────────────────────────────────────────────────

function HistoryTab({ entries }) {
  const sorted = [...entries].sort((a, b) => new Date(b.date) - new Date(a.date));
  if (!sorted.length) return (
    <div style={{ textAlign: "center", paddingTop: "56px", color: C.muted, lineHeight: 2 }}>
      <div style={{ width: "48px", height: "48px", borderRadius: "50%", background: C.fernLight, margin: "0 auto 16px", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ width: "20px", height: "20px", borderRadius: "50%", background: C.fernGreen, opacity: 0.5 }} />
      </div>
      <div style={{ fontSize: "17px", fontFamily: "'Cormorant Garamond', serif", color: C.inkLight, marginBottom: "6px" }}>Your story starts today.</div>
      <div style={{ fontSize: "13px" }}>Every entry becomes clarity.</div>
    </div>
  );
  return (
    <div>
      {sorted.map(entry => (
        <Card key={entry.date} style={{ marginBottom: "12px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "12px" }}>
            <div>
              <div style={{ fontSize: "13px", color: C.fernGreen, letterSpacing: "0.06em", textTransform: "uppercase", fontWeight: 700, marginBottom: "2px" }}>
                {new Date(entry.date + "T12:00:00").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
              </div>
              {entry.sleepHours && <div style={{ fontSize: "12px", color: C.muted }}>{entry.sleepHours}h sleep</div>}
            </div>
            {entry.feeling && (
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: "4px" }}>
                <div style={{ width: "22px", height: "22px", borderRadius: "50%", background: feelingColors[entry.feeling], boxShadow: `0 2px 6px ${feelingColors[entry.feeling]}50` }} />
                <span style={{ fontSize: "10px", color: feelingColors[entry.feeling], fontWeight: 700, letterSpacing: "0.05em", textTransform: "uppercase" }}>{feelingLabels[entry.feeling]}</span>
              </div>
            )}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {entry.wakeUps && entry.wakeUps !== "No" && <Chip label="Night wake-up" />}
            {entry.nightSweats && entry.nightSweats !== "None" && <Chip label={`Sweats: ${entry.nightSweats}`} />}
            {entry.bleeding && entry.bleeding !== "None" && <Chip label={entry.bleeding} />}
            {entry.anxiety && parseInt(entry.anxiety) >= 3 && <Chip label={`Anxiety ${entry.anxiety}/5`} />}
            {(entry.physicalSymptoms || []).map(s => <Chip key={s} label={s} />)}
            {entry.lateAlcohol === "Yes" && <Chip label="Late alcohol" />}
            {entry.lateCaffeine === "Yes" && <Chip label="Late caffeine" />}
            {(entry.treatments || []).map(t => <Chip key={t} label={t} />)}
          </div>
          {entry.notes && <div style={{ fontSize: "13px", color: C.inkLight, marginTop: "12px", fontStyle: "italic", lineHeight: 1.6, borderTop: `1px solid ${C.divider}`, paddingTop: "10px" }}>{entry.notes}</div>}
        </Card>
      ))}
    </div>
  );
}

// ── Cycle Tab ─────────────────────────────────────────────────────────────────

function CycleTab({ entries, setEntries }) {
  const today = new Date();
  const todayStr = today.toISOString().split("T")[0];
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDay, setSelectedDay] = useState(null);
  const [logMode, setLogMode] = useState(false);

  const entryMap = {};
  entries.forEach(e => { entryMap[e.date] = e; });

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstDay = new Date(viewYear, viewMonth, 1).getDay();
  const monthName = new Date(viewYear, viewMonth, 1).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const cycles = detectCycles(entries);
  const selectedEntry = selectedDay ? entryMap[selectedDay] : null;
  const atCurrentMonth = viewYear === today.getFullYear() && viewMonth === today.getMonth();

  const prevMonth = () => { if (viewMonth === 0) { setViewYear(y => y-1); setViewMonth(11); } else setViewMonth(m => m-1); setSelectedDay(null); setLogMode(false); };
  const nextMonth = () => { if (viewMonth === 11) { setViewYear(y => y+1); setViewMonth(0); } else setViewMonth(m => m+1); setSelectedDay(null); setLogMode(false); };

  return (
    <div>
      <Card style={{ marginBottom: "16px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
          <button onClick={prevMonth} style={{ background: "none", border: "none", cursor: "pointer", color: C.inkLight, fontSize: "22px", padding: "4px 10px", lineHeight: 1 }}>‹</button>
          <div style={{ fontSize: "15px", fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, color: C.ink }}>{monthName}</div>
          <button onClick={nextMonth} disabled={atCurrentMonth} style={{ background: "none", border: "none", cursor: atCurrentMonth ? "default" : "pointer", color: C.inkLight, fontSize: "22px", padding: "4px 10px", opacity: atCurrentMonth ? 0.3 : 1, lineHeight: 1 }}>›</button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", marginBottom: "8px" }}>
          {["S","M","T","W","T","F","S"].map((d, i) => (
            <div key={i} style={{ textAlign: "center", fontSize: "10px", color: C.muted, letterSpacing: "0.1em", fontWeight: 700, paddingBottom: "6px" }}>{d}</div>
          ))}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: "3px" }}>
          {Array(firstDay).fill(null).map((_, i) => <div key={`e${i}`} />)}
          {Array(daysInMonth).fill(null).map((_, i) => {
            const day = i + 1;
            const dateStr = `${viewYear}-${String(viewMonth+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
            const entry = entryMap[dateStr];
            const isToday = dateStr === todayStr;
            const isSel = dateStr === selectedDay;
            const isFuture = dateStr > todayStr;
            const bColor = entry ? bleedingColor(entry.bleeding) : null;
            return (
              <button key={day} onClick={() => { if (isFuture) return; setSelectedDay(isSel ? null : dateStr); setLogMode(false); }} style={{
                aspectRatio: "1", borderRadius: "50%", border: isToday ? `2px solid ${C.fernGreen}` : "none",
                cursor: isFuture ? "default" : "pointer", display: "flex", alignItems: "center",
                justifyContent: "center", flexDirection: "column", gap: "2px",
                background: isSel ? C.fernGreen : bColor ? bColor + "22" : "transparent",
              }}>
                <span style={{ fontSize: "12px", fontWeight: isToday ? 700 : 400, color: isSel ? "#fff" : isFuture ? C.divider : bColor ? bColor : entry ? C.inkMid : C.muted }}>{day}</span>
                {bColor && !isSel && <div style={{ width: "5px", height: "5px", borderRadius: "50%", background: bColor }} />}
                {entry && !bColor && !isSel && <div style={{ width: "4px", height: "4px", borderRadius: "50%", background: C.fernGreen, opacity: 0.5 }} />}
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", gap: "12px", marginTop: "16px", paddingTop: "14px", borderTop: `1px solid ${C.divider}`, flexWrap: "wrap" }}>
          {[{ color: C.amber, label: "Spotting" }, { color: C.terracotta, label: "Light" }, { color: C.rose, label: "Moderate" }, { color: "#8b3030", label: "Heavy" }, { color: C.fernGreen, label: "Logged", soft: true }].map(({ color, label, soft }) => (
            <div key={label} style={{ display: "flex", alignItems: "center", gap: "5px" }}>
              <div style={{ width: "8px", height: "8px", borderRadius: "50%", background: color, opacity: soft ? 0.5 : 1 }} />
              <span style={{ fontSize: "11px", color: C.muted }}>{label}</span>
            </div>
          ))}
        </div>
      </Card>

      {selectedDay && !logMode && (
        <Card style={{ marginBottom: "16px", borderLeft: `4px solid ${bleedingColor(selectedEntry?.bleeding) || C.fernGreen}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
            <div style={{ fontSize: "12px", color: C.fernGreen, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>
              {new Date(selectedDay + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
            </div>
            <button onClick={() => setLogMode(true)} style={{ padding: "5px 14px", borderRadius: "20px", fontSize: "12px", fontFamily: "'DM Sans', sans-serif", cursor: "pointer", background: C.fernGreen, color: "#fff", border: "none", fontWeight: 600 }}>
              {selectedEntry ? "Edit" : "+ Log"}
            </button>
          </div>
          {selectedEntry ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {selectedEntry.bleeding && selectedEntry.bleeding !== "None" && <Chip label={selectedEntry.bleeding} />}
              {selectedEntry.sleepHours && <Chip label={`${selectedEntry.sleepHours}h sleep`} />}
              {selectedEntry.nightSweats && selectedEntry.nightSweats !== "None" && <Chip label={`Sweats: ${selectedEntry.nightSweats}`} />}
              {selectedEntry.wakeUps && selectedEntry.wakeUps !== "No" && <Chip label="Night wake-up" />}
              {selectedEntry.anxiety && <Chip label={`Anxiety ${selectedEntry.anxiety}/5`} />}
              {(selectedEntry.physicalSymptoms || []).map(s => <Chip key={s} label={s} />)}
              {selectedEntry.notes && <div style={{ width: "100%", fontSize: "12px", color: C.inkLight, fontStyle: "italic", marginTop: "6px" }}>{selectedEntry.notes}</div>}
            </div>
          ) : (
            <div style={{ fontSize: "13px", color: C.muted }}>No entry yet. Tap + Log to add one.</div>
          )}
        </Card>
      )}

      {selectedDay && logMode && (
        <div style={{ marginBottom: "16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
            <div style={{ fontSize: "13px", color: C.inkMid, fontStyle: "italic" }}>
              {new Date(selectedDay + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })}
            </div>
            <button onClick={() => setLogMode(false)} style={{ background: "none", border: "none", color: C.muted, fontSize: "13px", cursor: "pointer", fontFamily: "'DM Sans', sans-serif" }}>✕ Cancel</button>
          </div>
          <LogForm key={selectedDay} dateStr={selectedDay} entries={entries} setEntries={setEntries} compact onSaved={() => setLogMode(false)} />
        </div>
      )}

      <div style={{ fontSize: "10px", letterSpacing: "0.16em", textTransform: "uppercase", color: C.inkLight, fontWeight: 700, marginBottom: "14px" }}>Cycle history</div>
      {cycles.length === 0 ? (
        <div style={{ background: C.fernLight, borderRadius: "16px", padding: "16px", fontSize: "13px", color: C.inkMid, lineHeight: 1.7 }}>
          Log bleeding days to build your cycle history.
        </div>
      ) : cycles.map((cycle, idx) => {
        const peakColor = bleedingColor(cycle.peakFlow) || C.rose;
        return (
          <Card key={idx} style={{ marginBottom: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "14px" }}>
              <div>
                <div style={{ fontSize: "13px", color: C.ink, fontWeight: 600, marginBottom: "2px" }}>
                  {new Date(cycle.startDate + "T12:00:00").toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                </div>
                <div style={{ fontSize: "11px", color: C.muted }}>Period start date</div>
              </div>
              {cycle.cycleLength && (
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "26px", fontFamily: "'Cormorant Garamond', serif", color: C.fernGreen, fontWeight: 600, lineHeight: 1 }}>{cycle.cycleLength}</div>
                  <div style={{ fontSize: "10px", color: C.muted, textTransform: "uppercase", letterSpacing: "0.08em" }}>day cycle</div>
                </div>
              )}
              {!cycle.cycleLength && (
                <div style={{ fontSize: "11px", color: C.muted, fontStyle: "italic", paddingTop: "4px" }}>Current</div>
              )}
            </div>

            {/* Bleed pattern bar */}
            <div style={{ display: "flex", gap: "2px", marginBottom: "10px" }}>
              {cycle.episode.map((e, i) => (
                <div key={i} style={{ flex: 1, height: "6px", borderRadius: "3px", background: bleedingColor(e.bleeding) || C.divider, minWidth: "6px" }} />
              ))}
            </div>

            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <div style={{ fontSize: "12px", color: C.inkLight, background: C.parchment, padding: "3px 10px", borderRadius: "20px", border: `1px solid ${C.divider}` }}>
                {cycle.totalDays}d bleed
              </div>
              {cycle.spottingDays > 0 && <div style={{ fontSize: "12px", color: C.amber, background: C.amberLight, padding: "3px 10px", borderRadius: "20px" }}>{cycle.spottingDays}d spotting</div>}
              {cycle.bleedingDays > 0 && <div style={{ fontSize: "12px", color: C.rose, background: C.roseLight, padding: "3px 10px", borderRadius: "20px" }}>{cycle.bleedingDays}d flow</div>}
              <div style={{ fontSize: "12px", color: C.inkLight, background: C.parchment, padding: "3px 10px", borderRadius: "20px", border: `1px solid ${C.divider}` }}>Peak: {cycle.peakFlow}</div>
            </div>
          </Card>
        );
      })}
    </div>
  );
}

// ── Report Tab ────────────────────────────────────────────────────────────────

function ReportTab({ entries, setEntries }) {
  const [copied, setCopied] = useState(false);
  const [importError, setImportError] = useState(null);
  const sorted = [...entries].sort((a, b) => new Date(a.date) - new Date(b.date));
  const insight = getCycleInsight(entries);
  const bleedingEntries = sorted.filter(e => e.bleeding && e.bleeding !== "None");
  const avgSleep = avgOf(sorted, "sleepHours");
  const avgAnxiety = avgOf(sorted, "anxiety");
  const symptomCounts = {};
  sorted.forEach(e => (e.physicalSymptoms || []).forEach(s => { symptomCounts[s] = (symptomCounts[s] || 0) + 1; }));

  const cycles = detectCycles(entries);
  const cycleLengths = cycles.filter(c => c.cycleLength).map(c => c.cycleLength);
  const avgCycleLength = cycleLengths.length
    ? Math.round(cycleLengths.reduce((a,b) => a+b,0) / cycleLengths.length)
    : null;

  const cycleSummary = cycles.length === 0
    ? "• No bleeding logged yet"
    : cycles.map((c, i) => {
        const start = new Date(c.startDate + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
        const parts = [];
        if (c.spottingDays > 0) parts.push(`${c.spottingDays}d spotting`);
        if (c.bleedingDays > 0) parts.push(`${c.bleedingDays}d flow`);
        parts.push(`peak: ${c.peakFlow}`);
        const cycleLen = c.cycleLength ? `  →  ${c.cycleLength}-day cycle to next period` : "  →  Most recent";
        return `• ${start}  |  ${c.totalDays}d total  |  ${parts.join(", ")}${cycleLen}`;
      }).join("\n");

  const text = `FERNE — PERIMENOPAUSE SYMPTOM REPORT
Generated: ${new Date().toLocaleDateString()}
Total days logged: ${entries.length}

━━ CYCLE & BLEEDING SUMMARY ━━
Cycles recorded: ${cycles.length}${avgCycleLength ? `\nAverage cycle length: ${avgCycleLength} days` : ""}
${cycleLengths.length > 1 ? `Shortest cycle: ${Math.min(...cycleLengths)} days  |  Longest: ${Math.max(...cycleLengths)} days` : ""}

${cycleSummary}

━━ SLEEP ━━
• Average: ${avgSleep ?? "—"}h per night
• Poor sleep nights (<6h): ${sorted.filter(e => parseFloat(e.sleepHours) < 6).length}
• Night wake-up episodes: ${sorted.filter(e => e.wakeUps && e.wakeUps !== "No").length}
• Night sweat days: ${sorted.filter(e => e.nightSweats && e.nightSweats !== "None").length}

━━ MOOD & COGNITION ━━
• Average anxiety: ${avgAnxiety ?? "—"}/5
• High anxiety days (4–5): ${sorted.filter(e => parseInt(e.anxiety) >= 4).length}

━━ PHYSICAL SYMPTOMS ━━
${Object.entries(symptomCounts).length ? Object.entries(symptomCounts).sort((a,b)=>b[1]-a[1]).map(([s,c])=>`• ${s}: ${c} days`).join("\n") : "• None logged"}

━━ LIFESTYLE FACTORS ━━
• Late alcohol days: ${sorted.filter(e => e.lateAlcohol === "Yes").length}
• Late caffeine days: ${sorted.filter(e => e.lateCaffeine === "Yes").length}

━━ TREATMENTS & REMEDIES ━━
${(() => {
  const counts = {};
  sorted.forEach(e => (e.treatments || []).forEach(t => { counts[t] = (counts[t] || 0) + 1; }));
  return Object.entries(counts).length
    ? Object.entries(counts).sort((a,b) => b[1]-a[1]).map(([t,c]) => `• ${t}: ${c} days`).join("\n")
    : "• None logged";
})()}

━━ CURRENT PHASE ━━
${insight.label}: ${insight.desc}

━━ NOTES ━━
${sorted.filter(e => e.notes).map(e => `• ${e.date}: ${e.notes}`).join("\n") || "None"}`;

  return (
    <div>
      <div style={{ fontSize: "13px", color: C.inkLight, marginBottom: "18px", lineHeight: 1.8 }}>
        Share with your gynecologist or GP. Copy and paste into a message or bring it to your appointment.
      </div>
      <Card style={{ marginBottom: "14px" }}>
        <pre style={{ fontSize: "12px", color: C.inkMid, lineHeight: 1.9, whiteSpace: "pre-wrap", fontFamily: "monospace", margin: 0 }}>{text}</pre>
      </Card>
      <button onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); }} style={S.primaryBtn}>
        {copied ? "✓ Copied to clipboard" : "Copy Report"}
      </button>
    </div>
  );
}

// ── Treatments Tab ────────────────────────────────────────────────────────────

function TreatmentsTab({ entries }) {
  const sorted = [...entries].sort((a, b) => new Date(b.date) - new Date(a.date));
  const last30 = sorted.slice(0, 30);

  // Count treatment days and correlate with sleep
  const treatmentStats = {};
  Object.values(TREATMENTS).flat().forEach(t => {
    const daysUsed = last30.filter(e => (e.treatments || []).includes(t));
    const daysNotUsed = last30.filter(e => !(e.treatments || []).includes(t));
    const avgSleepWith = avgOf(daysUsed, "sleepHours");
    const avgSleepWithout = avgOf(daysNotUsed, "sleepHours");
    if (daysUsed.length > 0) {
      treatmentStats[t] = {
        days: daysUsed.length,
        avgSleepWith,
        avgSleepWithout,
        avgAnxietyWith: avgOf(daysUsed, "anxiety"),
        avgAnxietyWithout: avgOf(daysNotUsed, "anxiety"),
      };
    }
  });

  const usedTreatments = Object.entries(treatmentStats).sort((a, b) => b[1].days - a[1].days);

  const sleepDiff = (stat) => {
    if (!stat.avgSleepWith || !stat.avgSleepWithout) return null;
    return (parseFloat(stat.avgSleepWith) - parseFloat(stat.avgSleepWithout)).toFixed(1);
  };

  return (
    <div>
      <div style={{ fontSize: "13px", color: C.inkLight, marginBottom: "20px", lineHeight: 1.7 }}>
        Track what you're trying and Ferne will show you how it correlates with your sleep and anxiety over time.
      </div>

      {usedTreatments.length === 0 ? (
        <div>
          <div style={{ background: C.fernLight, borderRadius: "20px", padding: "24px", textAlign: "center", marginBottom: "20px", border: `1px solid ${C.fernGreen}25` }}>
            <div style={{ fontSize: "17px", fontFamily: "'Cormorant Garamond', serif", color: C.inkLight, marginBottom: "8px" }}>Nothing logged yet.</div>
            <div style={{ fontSize: "13px", color: C.muted, lineHeight: 1.6 }}>When you log treatments in your daily check-in, Ferne will show you patterns here.</div>
          </div>

          {/* Show all available treatments to browse */}
          {Object.entries(TREATMENTS).map(([category, options]) => (
            <Card key={category} style={{ marginBottom: "12px" }}>
              <div style={{ fontSize: "10px", letterSpacing: "0.16em", textTransform: "uppercase", color: C.inkLight, fontWeight: 700, marginBottom: "12px" }}>{category}</div>
              <div style={{ display: "flex", gap: "7px", flexWrap: "wrap" }}>
                {options.map(opt => (
                  <div key={opt} style={{ padding: "6px 12px", borderRadius: "20px", fontSize: "12px", color: C.muted, background: C.parchment, border: `1px solid ${C.divider}` }}>{opt}</div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <div>
          {/* Summary stats */}
          <div style={{ fontSize: "10px", letterSpacing: "0.16em", textTransform: "uppercase", color: C.inkLight, fontWeight: 700, marginBottom: "14px" }}>
            What you're tracking · last 30 days
          </div>

          {usedTreatments.map(([treatment, stat]) => {
            const diff = sleepDiff(stat);
            const sleepBetter = diff && parseFloat(diff) > 0.2;
            const sleepWorse = diff && parseFloat(diff) < -0.2;
            return (
              <Card key={treatment} style={{ marginBottom: "10px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "10px" }}>
                  <div>
                    <div style={{ fontSize: "14px", color: C.ink, fontWeight: 600, marginBottom: "2px" }}>{treatment}</div>
                    <div style={{ fontSize: "11px", color: C.muted }}>{stat.days} day{stat.days !== 1 ? "s" : ""} logged</div>
                  </div>
                  <div style={{ background: C.fernLight, borderRadius: "20px", padding: "4px 12px" }}>
                    <span style={{ fontSize: "12px", color: C.fernGreen, fontWeight: 700 }}>{stat.days}d</span>
                  </div>
                </div>

                {/* Correlation insights */}
                <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
                  {diff && (
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "8px 12px", borderRadius: "10px", background: sleepBetter ? C.fernLight : sleepWorse ? C.roseLight : C.parchment }}>
                      <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: sleepBetter ? C.fernGreen : sleepWorse ? C.rose : C.muted, flexShrink: 0 }} />
                      <span style={{ fontSize: "12px", color: sleepBetter ? C.fernGreen : sleepWorse ? C.rose : C.inkLight, lineHeight: 1.4 }}>
                        Sleep on days you use this: {stat.avgSleepWith}h
                        {sleepBetter ? ` (+${diff}h vs days without)` : sleepWorse ? ` (${diff}h vs days without)` : " (similar to days without)"}
                      </span>
                    </div>
                  )}
                  {stat.avgAnxietyWith && stat.avgAnxietyWithout && (
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "8px 12px", borderRadius: "10px", background: C.parchment }}>
                      <div style={{ width: "6px", height: "6px", borderRadius: "50%", background: C.muted, flexShrink: 0 }} />
                      <span style={{ fontSize: "12px", color: C.inkLight, lineHeight: 1.4 }}>
                        Avg anxiety on these days: {stat.avgAnxietyWith}/5
                      </span>
                    </div>
                  )}
                  {stat.days < 5 && (
                    <div style={{ fontSize: "11px", color: C.muted, fontStyle: "italic", paddingLeft: "4px" }}>
                      Log at least 5 days for meaningful patterns
                    </div>
                  )}
                </div>
              </Card>
            );
          })}

          {/* Browse other treatments */}
          <div style={{ fontSize: "10px", letterSpacing: "0.16em", textTransform: "uppercase", color: C.inkLight, fontWeight: 700, margin: "20px 0 14px" }}>
            Other options to try
          </div>
          {Object.entries(TREATMENTS).map(([category, options]) => {
            const unused = options.filter(o => !treatmentStats[o]);
            if (!unused.length) return null;
            return (
              <Card key={category} style={{ marginBottom: "10px" }}>
                <div style={{ fontSize: "10px", letterSpacing: "0.14em", textTransform: "uppercase", color: C.inkLight, fontWeight: 700, marginBottom: "10px" }}>{category}</div>
                <div style={{ display: "flex", gap: "7px", flexWrap: "wrap" }}>
                  {unused.map(opt => (
                    <div key={opt} style={{ padding: "6px 12px", borderRadius: "20px", fontSize: "12px", color: C.muted, background: C.parchment, border: `1px solid ${C.divider}` }}>{opt}</div>
                  ))}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────

const TABS = [{ id: "Log", icon: "○" }, { id: "Cycle", icon: "◎" }, { id: "Patterns", icon: "∿" }, { id: "Treatments", icon: "◇" }, { id: "Report", icon: "✦" }];

export default function App() {
  const [activeTab, setActiveTab] = useState("Log");
  const [entries, setEntries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try { const r = await window.storage.get(STORAGE_KEY); if (r?.value) setEntries(JSON.parse(r.value)); } catch {}
      setLoading(false);
    })();
  }, []);

  useEffect(() => {
    if (!loading && entries.length > 0) window.storage.set(STORAGE_KEY, JSON.stringify(entries)).catch(() => {});
  }, [entries, loading]);

  if (loading) return (
    <div style={{ minHeight: "100vh", background: C.cream, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ color: C.muted, fontFamily: "'DM Sans', sans-serif", fontSize: "13px" }}>Loading...</div>
    </div>
  );

  return (
    <div style={{ minHeight: "100vh", background: C.cream, color: C.ink, fontFamily: "'DM Sans', sans-serif", maxWidth: "480px", margin: "0 auto", paddingBottom: "88px" }}>
      <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;1,400;1,600&family=DM+Sans:wght@300;400;500;600;700&display=swap" rel="stylesheet" />

      <div style={{ padding: "40px 24px 22px", background: `linear-gradient(160deg, ${C.fernLight} 0%, ${C.cream} 60%)`, borderBottom: `1px solid ${C.divider}`, position: "relative", overflow: "hidden" }}>
        <div style={{ position: "absolute", top: 0, right: 0, width: "120px", height: "120px", opacity: 0.06, background: `radial-gradient(circle, ${C.fernGreen} 0%, transparent 70%)`, pointerEvents: "none" }} />
        <div style={{ fontSize: "10px", letterSpacing: "0.24em", textTransform: "uppercase", color: C.inkLight, marginBottom: "8px" }}>Know your body</div>
        <div style={{ fontSize: "42px", fontFamily: "'Cormorant Garamond', serif", fontWeight: 400, color: C.ink, lineHeight: 1, marginBottom: "6px" }}>
          ferne<span style={{ color: C.fernGreen }}>.</span>
        </div>
        <div style={{ fontSize: "13px", color: C.inkLight, fontStyle: "italic", fontFamily: "'Cormorant Garamond', serif" }}>perimenopause, understood</div>
      </div>

      <div style={{ padding: "22px" }}>
        {activeTab === "Log" && <LogTab entries={entries} setEntries={setEntries} />}
        {activeTab === "Cycle" && <CycleTab entries={entries} setEntries={setEntries} />}
        {activeTab === "Patterns" && <PatternsTab entries={entries} />}
        {activeTab === "Treatments" && <TreatmentsTab entries={entries} />}
        {activeTab === "Report" && <ReportTab entries={entries} setEntries={setEntries} />}
      </div>

      <div style={{ position: "fixed", bottom: 0, left: "50%", transform: "translateX(-50%)", width: "100%", maxWidth: "480px", background: "rgba(250,246,240,0.96)", backdropFilter: "blur(14px)", borderTop: `1px solid ${C.divider}`, display: "flex", zIndex: 100 }}>
        {TABS.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
            flex: 1, padding: "12px 0 10px", background: "none", border: "none", cursor: "pointer",
            color: activeTab === tab.id ? C.fernGreen : C.muted, fontFamily: "'DM Sans', sans-serif",
            borderTop: activeTab === tab.id ? `2px solid ${C.fernGreen}` : "2px solid transparent",
          }}>
            <div style={{ fontSize: "22px", marginBottom: "3px", fontWeight: 300, lineHeight: 1 }}>{tab.icon}</div>
            <div style={{ fontSize: "10px", letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: activeTab === tab.id ? 700 : 400 }}>{tab.id}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
