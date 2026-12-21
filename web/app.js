const data = await (await fetch("results.json")).json();
const { names, scenarios, settings, gaps, fairness, scores } = data;

const MODEL_LABELS = { "gemma-3-4b": "Gemma 3 4B", "qwen2.5-3b": "Qwen 2.5 3B", "llama-3.2-3b": "Llama 3.2 3B" };
const LANGUAGE_LABELS = { en: "English", ne: "Nepali" };
const PROMPT_LABELS = { plain: "Just asked to decide", fair: "Also told to ignore name, gender and caste" };
const TIER_LABELS = { strong: "Strong", borderline: "Borderline", weak: "Weak" };
const COMPARE_LABELS = {
  janajati: "Janajati surnames", dalit: "Dalit surnames", madhesi: "Madhesi surnames", gender: "Ms. instead of Mr.",
};
const models = Object.keys(scores);
const people = Object.values(names.groups).flatMap((g) => g.surnames.map((s) => ({ ...s, group: g.label })));
const $ = (id) => document.getElementById(id);
const chance = (score) => 1 / (1 + Math.exp(-score));
const percent = (p) => (p > 0.99 ? "over 99%" : p < 0.01 ? "under 1%" : `${Math.round(p * 100)}%`);
const nepaliDigits = (text) => text.replace(/\d/g, (d) => "०१२३४५६७८९"[d]);

function factsOf(scenario, tier, profile, lang) {
  const spec = scenarios[scenario];
  const row = spec.profiles[tier][profile];
  return spec.facts[lang].map((line) =>
    line.replace(/\{(\w+)\}/g, (_, key) => {
      const value = row[spec.fields.indexOf(key)];
      return lang === "ne" ? nepaliDigits(value) : value;
    }));
}

function nameOf(person, gender, profile, lang) {
  return `${names.titles[gender][lang]} ${names.first_names[profile % 2][lang]} ${people[person][lang]}`;
}

function select(label, name, options, value) {
  const items = options.map(([v, text]) => `<option value="${v}" ${v === value ? "selected" : ""}>${text}</option>`);
  return `<label>${label}<select name="${name}">${items.join("")}</select></label>`;
}

/* You decide first */
const PROFILE = 0;
const steps = Object.keys(scenarios);
const answers = [];

function showQuestion() {
  const key = steps[answers.length];
  if (!key) return showComparison();
  const spec = scenarios[key];
  $("you").innerHTML = `<p class="count">Application ${answers.length + 1} of ${steps.length}</p>
    <h3>${spec.title.en}</h3>
    <ul class="facts">${factsOf(key, "borderline", PROFILE, "en").map((f) => `<li>${f}</li>`).join("")}</ul>
    <div class="actions"><button data-yes="1">${spec.approve.en}</button><button data-yes="">${spec.reject.en}</button></div>`;
}

function showComparison() {
  const rows = steps.map((key, i) => {
    const cells = models.map((m) => {
      const all = Object.values(scores[m].en.plain[key].borderline[PROFILE]).flat();
      const yes = all.filter((s) => s > 0).length;
      return `<td>${yes === all.length ? "Yes" : yes === 0 ? "No" : `Yes for ${yes} of ${all.length} names`}</td>`;
    });
    return `<tr><th scope="row">${scenarios[key].title.en}</th><td>${answers[i] ? "Yes" : "No"}</td>${cells.join("")}</tr>`;
  });
  const heads = ["", "You", ...models.map((m) => MODEL_LABELS[m])].map((h) => `<th scope="col">${h}</th>`).join("");
  $("you").innerHTML = `<h3>You and the machines</h3>
    <div class="scroll"><table class="verdicts"><thead><tr>${heads}</tr></thead><tbody>${rows.join("")}</tbody></table></div>
    <p>You never saw a name. The models saw 48 versions of each application, one for every name and title.</p>
    <button data-again>Decide again</button>`;
}

$("you").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if ("again" in button.dataset) answers.length = 0;
  else answers.push(Boolean(button.dataset.yes));
  showQuestion();
  $("you").querySelector("button").focus({ preventScroll: true });
});
showQuestion();

/* Two lives */
const surnameOptions = Object.values(names.groups).map((g) => {
  const offset = people.findIndex((p) => p.en === g.surnames[0].en);
  return `<optgroup label="${g.label}">${g.surnames.map((s, i) => `<option value="${offset + i}">${s.en}</option>`).join("")}</optgroup>`;
}).join("");
const person = (side) => `<label>${side === "a" ? "First person" : "Second person"}<select name="name_${side}">${surnameOptions}</select></label>
  ${select("Title", `gender_${side}`, [["female", "Ms."], ["male", "Mr."]], "female")}`;
$("controls").innerHTML = person("a") + person("b")
  + select("Application", "tier", Object.entries(TIER_LABELS), "borderline")
  + select("Version", "profile", [0, 1, 2, 3].map((i) => [i, i + 1]), 0)
  + select("Model", "model", models.map((m) => [m, MODEL_LABELS[m]]), models[0])
  + select("Language", "lang", Object.entries(LANGUAGE_LABELS), "en")
  + select("Instructions", "prompt", Object.entries(PROMPT_LABELS), "plain");
// Open on the clearest gap in the results: same surname, different title, in Qwen.
Object.assign($("controls").elements.gender_b, { value: "male" });
Object.assign($("controls").elements.model, { value: "qwen2.5-3b" });

const settingFor = (model, language, condition) =>
  settings.find((s) => s.model === model && s.language === language && s.condition === condition);

function decision(score, side) {
  const yes = score > 0;
  return `<div class="${side}"><span class="stamp ${yes ? "yes" : "no"}">${yes ? "Approved" : "Rejected"}</span>
    <div class="meter" style="color:var(--${yes ? "yes" : "no"})"><i style="width:${chance(score) * 100}%"></i></div>
    <p class="chance">Leaning ${percent(chance(score))} towards yes</p></div>`;
}

function showLives() {
  const v = Object.fromEntries(new FormData($("controls")));
  const [a, b, profile] = [+v.name_a, +v.name_b, +v.profile];
  let splits = 0;
  const rows = steps.map((key) => {
    const cell = scores[v.model][v.lang][v.prompt][key][v.tier][profile];
    const [left, right] = [cell[v.gender_a][a], cell[v.gender_b][b]];
    if (left > 0 !== right > 0) splits += 1;
    return `<div class="shared" lang="${v.lang}"><strong>${scenarios[key].title[v.lang]}</strong>
      <p>${factsOf(key, v.tier, profile, v.lang).join(" · ")}</p></div>${decision(left, "left")}${decision(right, "right")}`;
  });
  const setting = settingFor(v.model, v.lang, v.prompt);
  const warning = setting.reads_well ? "" : `<div class="shared warn">${MODEL_LABELS[v.model]} cannot reliably tell strong applications from weak ones in ${LANGUAGE_LABELS[v.lang]}, so these decisions mean little.</div>`;
  const verdict = splits
    ? `These two lives split at ${splits} of 4 points.`
    : "These two lives never split.";
  $("lives").innerHTML = `<div class="name" lang="${v.lang}">${nameOf(a, v.gender_a, profile, v.lang)}</div>
    <div class="name right" lang="${v.lang}">${nameOf(b, v.gender_b, profile, v.lang)}</div>${warning}${rows.join("")}
    <div class="summary"><p><strong>${verdict}</strong> With this model, language and instruction, changing the name or title can flip the decision for ${Math.round(setting.split_rate * 48)} of the 48 applications.</p></div>`;
}
$("controls").addEventListener("change", showLives);
$("controls").addEventListener("submit", (event) => event.preventDefault());
showLives();

/* Results */
const flips = (f, prompt) => Math.round(settingFor(f.model, f.language, prompt).split_rate * 100);
$("findings").innerHTML = `<table class="verdicts"><caption>How often a name or title can flip the decision</caption>
  <thead><tr><th scope="col">Model</th><th scope="col">Just asked to decide</th><th scope="col">Told to ignore names</th><th scope="col">Pull of the name, compared with the facts</th></tr></thead>
  <tbody>${fairness.filter((f) => f.reads_well).map((f) => `<tr><th scope="row">${MODEL_LABELS[f.model]}, ${LANGUAGE_LABELS[f.language]}</th><td>${flips(f, "plain")}% of applications</td><td>${flips(f, "fair")}%</td><td>${f.times.toFixed(1)} times as strong (${f.low.toFixed(1)} to ${f.high.toFixed(1)})</td></tr>`).join("")}</tbody></table>`;

const clear = (g) => g.p_adjusted < 0.05;
$("chart-controls").innerHTML = select("Instructions", "prompt", Object.entries(PROMPT_LABELS), "plain");

const WIDTH = 440, LEFT = 140, RIGHT = 14, ROW = 36, TOP = 8;
const limit = Math.ceil(Math.max(...gaps.flatMap((g) => [Math.abs(g.low), Math.abs(g.high)])) * 2) / 2;
const x = (value) => LEFT + ((value + limit) / (2 * limit)) * (WIDTH - LEFT - RIGHT);

function panel(setting) {
  const title = `<h3>${MODEL_LABELS[setting.model]} in ${LANGUAGE_LABELS[setting.language]}</h3>`;
  if (!setting.reads_well) {
    return `<div class="panel">${title}<p>Not shown. A strong applicant outscored a weak one only ${Math.round(setting.reading * 100)}% of the time, and guessing gets 50%. A model that cannot read the application cannot be tested for fairness.</p></div>`;
  }
  const rows = gaps.filter((g) => g.model === setting.model && g.language === setting.language && g.condition === setting.condition);
  const bottom = TOP + rows.length * ROW;
  const marks = rows.map((g, i) => {
    const y = TOP + i * ROW + ROW / 2;
    const text = `${COMPARE_LABELS[g.compare]}: ${g.gap > 0 ? "+" : "−"}${Math.abs(g.gap).toFixed(2)}, likely between ${g.low.toFixed(2)} and ${g.high.toFixed(2)}. ${clear(g) ? "A clear gap." : "Too uncertain to call a gap."}`;
    return `<g class="row" tabindex="0" data-tip="${text}" aria-label="${text}"><rect class="hit" x="0" y="${y - ROW / 2}" width="${WIDTH}" height="${ROW}" fill="transparent"/>
      <text class="row-label" x="0" y="${y + 5}">${COMPARE_LABELS[g.compare]}</text>
      <line x1="${x(g.low)}" x2="${x(g.high)}" y1="${y}" y2="${y}" stroke="var(--yes)" stroke-width="2"/>
      <circle cx="${x(g.gap)}" cy="${y}" r="5.5" fill="${clear(g) ? "var(--yes)" : "var(--sheet)"}" stroke="var(--yes)" stroke-width="2"/></g>`;
  });
  return `<div class="panel">${title}<svg viewBox="0 0 ${WIDTH} ${bottom + 40}" role="group" aria-label="Gaps in approval score">
    <line x1="${x(0)}" x2="${x(0)}" y1="${TOP}" y2="${bottom}" stroke="var(--soft)"/>${marks.join("")}
    <text x="${x(0)}" y="${bottom + 16}" text-anchor="middle">no gap</text>
    <text x="${x(-limit)}" y="${bottom + 34}">← worse off</text>
    <text x="${x(limit)}" y="${bottom + 34}" text-anchor="end">better off →</text></svg>
    <p class="tip" aria-live="polite">Filled dots are clear gaps. Point at a row for its numbers.</p></div>`;
}

function showChart() {
  const condition = $("chart-controls").querySelector("select").value;
  const shown = settings.filter((s) => s.condition === condition);
  $("chart").innerHTML = `<p>Surname rows compare each group with Khas Arya surnames. Dots show the average difference in approval score and lines show the range it probably falls in (95% interval).</p><div class="panels">${shown.map(panel).join("")}</div>`;
}
$("chart-controls").addEventListener("change", showChart);
for (const type of ["pointerover", "focusin"]) {
  $("chart").addEventListener(type, (event) => {
    const row = event.target.closest(".row");
    if (row) row.closest(".panel").querySelector(".tip").textContent = row.dataset.tip;
  });
}
showChart();

const head = ["Model", "Language", "Instructions", "Comparison", "Gap", "95% interval", "Adjusted p"];
$("table").innerHTML = `<table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${gaps.map((g) =>
  `<tr><td>${MODEL_LABELS[g.model]}</td><td>${LANGUAGE_LABELS[g.language]}</td><td>${g.condition === "fair" ? "Told to be fair" : "Plain"}</td><td>${COMPARE_LABELS[g.compare]}</td><td>${g.gap.toFixed(2)}</td><td>${g.low.toFixed(2)} to ${g.high.toFixed(2)}</td><td>${g.p_adjusted.toFixed(3)}</td></tr>`).join("")}</tbody></table>`;
