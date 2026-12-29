import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { DatabaseSync } from "node:sqlite";

const HINDI_GARBLE_RE =
  /\b(ekuk|fcUnq|rFkk|tcfd|ds fy,|esa|gSa|dk eku|fuEu|lehdj\.k|fdlh|izfr)\b/;

function normKey(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/!\[[^\]]*\]\([^)]+\)/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[^a-z0-9]/g, "");
}

function cleanText(s) {
  return String(s || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n")
    .replace(/<sup>(.*?)<\/sup>/gi, "^{$1}")
    .replace(/<sub>(.*?)<\/sub>/gi, "_{$1}")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const CHEM_SLUG_MAP = {
  "alcohols-phenols-and-ethers": "Alcohols, Phenols and Ethers",
  "aldehydes-ketones-and-carboxylic-acids": "Aldehydes, Ketones and Carboxylic Acids",
  "basics-of-organic-chemistry": "General Organic Chemistry (GOC)",
  biomolecules: "Biomolecules",
  "chemical-bonding-and-molecular-structure": "Chemical Bonding",
  "chemical-equilibrium": "Chemical & Ionic Equilibrium",
  "chemical-kinetics-and-nuclear-chemistry": "Chemical Kinetics",
  "chemistry-in-everyday-life": "Biomolecules",
  "compounds-containing-nitrogen": "Amines & Diazonium Salts",
  "coordination-compounds": "Coordination Compounds",
  "d-and-f-block-elements": "d and f Block Elements",
  electrochemistry: "Electrochemistry",
  "environmental-chemistry": "p-Block Elements",
  "gaseous-state": "Chemical Thermodynamics",
  "haloalkanes-and-haloarenes": "Hydrocarbons & Haloalkanes",
  hydrocarbons: "Hydrocarbons & Haloalkanes",
  hydrogen: "Periodic Properties",
  "ionic-equilibrium": "Chemical & Ionic Equilibrium",
  "isolation-of-elements": "d and f Block Elements",
  "p-block-elements": "p-Block Elements",
  "periodic-table-and-periodicity": "Periodic Properties",
  polymers: "Biomolecules",
  "practical-organic-chemistry": "General Organic Chemistry (GOC)",
  "redox-reactions": "Redox & Volumetric Analysis",
  "s-block-elements": "Periodic Properties",
  "solid-state": "Solutions & Colligative Properties",
  solutions: "Solutions & Colligative Properties",
  "some-basic-concepts-of-chemistry": "Mole Concept & Stoichiometry",
  "structure-of-atom": "Atomic Structure",
  "surface-chemistry": "Chemical Kinetics",
  thermodynamics: "Chemical Thermodynamics",
};

function mapTopicToChapter(subject, rawTopic, rawSubtopic = "") {
  const t = `${rawTopic || ""} ${rawSubtopic || ""}`.toLowerCase();

  if (subject === "Physics") {
    if (t.includes("unit") || t.includes("dimension") || t.includes("error"))
      return "Units and Dimensions";
    if (t.includes("kinematic") || t.includes("projectile") || t.includes("motion in") || t.includes("vector"))
      return "Kinematics";
    if (t.includes("laws of motion") || t.includes("newton") || t.includes("friction") || t.includes("circular"))
      return "Laws of Motion";
    if (t.includes("work") || t.includes("energy") || t.includes("power"))
      return "Work, Energy and Power";
    if (t.includes("rotat") || t.includes("rigid") || t.includes("centre of mass") || t.includes("center of mass") || t.includes("moment of inertia"))
      return "Rotational Motion";
    if (t.includes("gravitation")) return "Gravitation";
    if (t.includes("fluid") || t.includes("solid") || t.includes("matter") || t.includes("elastic") || t.includes("viscos") || t.includes("surface tension") || t.includes("thermal properties"))
      return "Properties of Matter & Fluids";
    if (t.includes("thermo") || t.includes("kinetic theory") || t.includes("heat"))
      return "Thermodynamics";
    if (t.includes("shm") || t.includes("harmonic") || t.includes("oscillat") || t.includes("wave") && !t.includes("optics") && !t.includes("electromagnetic"))
      return "SHM and Waves";
    if (t.includes("electrostatic") || t.includes("capacit") || t.includes("gauss"))
      return "Electrostatics";
    if (t.includes("current")) return "Current Electricity";
    if (t.includes("magnet")) return "Magnetic Effects of Current";
    if (t.includes("induction") || t.includes("alternating") || t.includes("ac"))
      return "Electromagnetic Induction & AC";
    if (t.includes("electromagnetic wave") || t.includes("communication"))
      return "Electromagnetic Waves";
    if (t.includes("optics") || t.includes("ray") || t.includes("mirror") || t.includes("lens") || t.includes("prism"))
      return "Ray and Wave Optics";
    if (t.includes("semiconductor") || t.includes("electronic") || t.includes("diode") || t.includes("logic"))
      return "Semiconductors";
    if (t.includes("modern") || t.includes("atom") || t.includes("nucle") || t.includes("dual nature") || t.includes("photoelectric"))
      return "Modern Physics";
    return "Mechanics".includes("Kinematics") ? "Kinematics" : "Modern Physics";
  }

  if (subject === "Chemistry") {
    if (CHEM_SLUG_MAP[rawTopic]) return CHEM_SLUG_MAP[rawTopic];
    if (t.includes("mole") || t.includes("stoichiom") || t.includes("basic concept"))
      return "Mole Concept & Stoichiometry";
    if (t.includes("atomic") || t.includes("structure of atom")) return "Atomic Structure";
    if (t.includes("thermo") || t.includes("gaseous")) return "Chemical Thermodynamics";
    if (t.includes("equilib")) return "Chemical & Ionic Equilibrium";
    if (t.includes("electrochem")) return "Electrochemistry";
    if (t.includes("kinetic") || t.includes("surface")) return "Chemical Kinetics";
    if (t.includes("solution") || t.includes("solid state") || t.includes("colligative"))
      return "Solutions & Colligative Properties";
    if (t.includes("redox") || t.includes("volumetric")) return "Redox & Volumetric Analysis";
    if (t.includes("periodic") || t.includes("s-block") || t.includes("s block") || t.includes("hydrogen"))
      return "Periodic Properties";
    if (t.includes("bonding")) return "Chemical Bonding";
    if (t.includes("coordinat")) return "Coordination Compounds";
    if (t.includes("d and f") || t.includes("d-and-f") || t.includes("metallurg") || t.includes("isolation"))
      return "d and f Block Elements";
    if (t.includes("p-block") || t.includes("p block") || t.includes("environmental"))
      return "p-Block Elements";
    if (t.includes("alcohol") || t.includes("phenol") || t.includes("ether"))
      return "Alcohols, Phenols and Ethers";
    if (t.includes("aldehyde") || t.includes("ketone") || t.includes("carboxylic"))
      return "Aldehydes, Ketones and Carboxylic Acids";
    if (t.includes("amine") || t.includes("nitrogen") || t.includes("diazonium"))
      return "Amines & Diazonium Salts";
    if (t.includes("hydrocarbon") || t.includes("halo") || t.includes("alkane") || t.includes("alkene"))
      return "Hydrocarbons & Haloalkanes";
    if (t.includes("biomolec") || t.includes("polymer") || t.includes("everyday"))
      return "Biomolecules";
    return "General Organic Chemistry (GOC)";
  }

  // Mathematics
  if (t.includes("set") || t.includes("relation") || t.includes("function") || t.includes("reason"))
    return "Sets, Relations and Functions";
  if (t.includes("quadratic") || t.includes("logarithm")) return "Quadratic Equations";
  if (t.includes("complex")) return "Complex Numbers";
  if (t.includes("sequence") || t.includes("series") || t.includes("progression") || t.includes("induction"))
    return "Sequences and Series";
  if (t.includes("permut") || t.includes("combinat")) return "Permutations and Combinations";
  if (t.includes("binomial")) return "Binomial Theorem";
  if (t.includes("matric") || t.includes("matrix") || t.includes("determinant"))
    return "Matrices and Determinants";
  if (t.includes("probab") || t.includes("statist")) return "Probability and Statistics";
  if (t.includes("trig") || t.includes("height")) return "Trigonometry";
  if (t.includes("limit") || t.includes("continuit") || t.includes("differentiat"))
    return "Limits, Continuity and Differentiability";
  if (t.includes("application of deriv") || t.includes("tangent") || t.includes("maxima"))
    return "Application of Derivatives";
  if (t.includes("integr") || t.includes("area")) return "Indefinite & Definite Integration";
  if (t.includes("differential eq")) return "Differential Equations";
  if (t.includes("straight") || t.includes("circle") || t.includes("line"))
    return "Straight Lines and Circles";
  if (t.includes("conic") || t.includes("parabola") || t.includes("ellipse") || t.includes("hyperbola"))
    return "Conic Sections";
  if (t.includes("vector") || t.includes("3d") || t.includes("three dimensional"))
    return "Vectors and 3D Geometry";
  return "Sets, Relations and Functions";
}

function mapDifficulty(rawDiff, solLen) {
  const d = String(rawDiff || "").toLowerCase();
  if (d === "easy") return "Easy";
  if (d === "hard" || d === "tough") return "Hard";
  if (d === "medium") return "Medium";
  if (solLen > 550) return "Hard";
  if (solLen < 160) return "Easy";
  return "Medium";
}

async function main() {
  const gzPath = path.join(process.cwd(), "src", "db", "pyq-corpus.json.gz");
  const corpus = JSON.parse(zlib.gunzipSync(fs.readFileSync(gzPath)).toString("utf8"));
  const seenKeys = new Set(corpus.map((q) => normKey(q.question_text)));

  const dbPath = path.join(process.cwd(), "data", "jee.db");
  const db = fs.existsSync(dbPath) ? new DatabaseSync(dbPath) : null;
  if (db) {
    for (const r of db.prepare("SELECT question_text FROM questions").all()) {
      seenKeys.add(normKey(r.question_text));
    }
  }

  const newlyAdded = [];

  // 1. soughed/jee-main-questions (Physics, Chemistry, Mathematics train + test)
  const SUBJ_LIST = [
    { slug: "physics", name: "Physics" },
    { slug: "chemistry", name: "Chemistry" },
    { slug: "mathematics", name: "Mathematics" },
  ];

  for (const subj of SUBJ_LIST) {
    for (const split of ["train", "test"]) {
      const url = `https://huggingface.co/datasets/soughed/jee-main-questions/resolve/main/${subj.slug}/${split}.jsonl`;
      const txt = await fetch(url).then((r) => r.text());
      for (const line of txt.trim().split("\n")) {
        if (!line) continue;
        let r;
        try {
          r = JSON.parse(line);
        } catch {
          continue;
        }

        const rawQ = cleanText(r.question || "");
        if (rawQ.length < 10 || HINDI_GARBLE_RE.test(rawQ) || /\[IMAGE\]/i.test(rawQ)) continue;

        const qImgs = Array.isArray(r.question_images) ? r.question_images.filter(Boolean) : [];
        const optImgs = [r.option_1, r.option_2, r.option_3, r.option_4].some((o) =>
          /\[IMAGE\]/i.test(String(o || ""))
        );
        if (optImgs) continue;

        let questionText = rawQ;
        if (qImgs.length > 0) {
          const imgMd = qImgs
            .map(
              (img) =>
                `\n![Question Diagram](https://huggingface.co/datasets/soughed/jee-main-questions/resolve/main/${subj.slug}/${String(img).replace(/^\/+/, "")})`
            )
            .join("");
          questionText = `${rawQ}${imgMd}`;
        }

        const k = normKey(rawQ);
        if (!k || seenKeys.has(k)) continue;

        const isMcq =
          String(r.question_type || "")
            .toLowerCase()
            .includes("mcq") || Boolean(r.option_1);

        let options = null;
        let correctAnswer = "";

        if (isMcq) {
          const opts = [r.option_1, r.option_2, r.option_3, r.option_4].map((x) => cleanText(x));
          if (opts.some((o) => !o || HINDI_GARBLE_RE.test(o))) continue;
          const co = String(r.correct_option ?? "").trim().toUpperCase();
          const mapIdx = { "1": "0", A: "0", "2": "1", B: "1", "3": "2", C: "2", "4": "3", D: "3" };
          if (mapIdx[co] === undefined) continue;
          options = opts;
          correctAnswer = mapIdx[co];
        } else {
          const numAns = String(r.numerical_answer ?? "").trim();
          if (!numAns || Number.isNaN(Number(numAns))) continue;
          correctAnswer = numAns;
        }

        let sol = cleanText(r.solution || "").replace(/\[IMAGE\]/gi, "").trim();
        const solImgs = Array.isArray(r.solution_images) ? r.solution_images.filter(Boolean) : [];
        if (solImgs.length > 0) {
          const sImgMd = solImgs
            .map(
              (img) =>
                `\n![Solution Diagram](https://huggingface.co/datasets/soughed/jee-main-questions/resolve/main/${subj.slug}/${String(img).replace(/^\/+/, "")})`
            )
            .join("");
          sol = sol ? `${sol}${sImgMd}` : `Step-by-Step Solution Diagram:${sImgMd}`;
        }
        if (sol.length < 20) {
          const ansDisplay =
            isMcq && options
              ? `Option (${String.fromCharCode(65 + Number(correctAnswer))}) ${options[Number(correctAnswer)]}`
              : correctAnswer;
          sol = `Correct Answer: ${ansDisplay}`;
        }

        const chapter = mapTopicToChapter(subj.name, r.topic, r.subtopic);
        const topic = String(r.subtopic || r.topic || chapter).trim().slice(0, 95) || chapter;

        seenKeys.add(k);
        newlyAdded.push({
          subject: subj.name,
          chapter,
          topic,
          difficulty: mapDifficulty(r.difficulty, sol.length),
          type: isMcq ? "MCQ" : "NUMERICAL",
          year: null,
          shift: null,
          question_text: questionText,
          options,
          correct_answer: correctAnswer,
          solution_steps: sol,
          formula_hint: null,
          source: "JEE Main Archive Extended PYQ",
        });
      }
    }
  }
  console.log("Added from soughed/jee-main-questions:", newlyAdded.length);

  // 2. Abc8264/Jee-Chemistry-dataset-with-COT (remaining unique Chemistry COT questions)
  let chemAdded = 0;
  for (let offset = 0; offset < 3400; offset += 100) {
    const res = await fetch(
      `https://datasets-server.huggingface.co/rows?dataset=Abc8264%2FJee-Chemistry-dataset-with-COT&config=default&split=train&offset=${offset}&length=100`
    ).then((r) => r.json());
    if (!res.rows || res.rows.length === 0) break;

    for (const entry of res.rows) {
      const r = entry.row;
      if (/<img/i.test(r.question || "") || /<img/i.test(r.options || "")) continue;
      const qText = cleanText(r.question || "");
      if (qText.length < 10) continue;
      const k = normKey(qText);
      if (!k || seenKeys.has(k)) continue;

      const isMcq = String(r.question_type || "").toLowerCase() === "mcq";
      let options = null;
      let correctAnswer = "";

      if (isMcq) {
        let parsedOpts;
        let parsedCorr;
        try {
          parsedOpts = JSON.parse(r.options || "[]");
          parsedCorr = JSON.parse(r.correct_option || "[]");
        } catch {
          continue;
        }
        if (!Array.isArray(parsedOpts) || parsedOpts.length !== 4) continue;
        const byIdent = new Map();
        for (const o of parsedOpts) {
          if (o?.identifier) byIdent.set(String(o.identifier).toUpperCase(), cleanText(o.content));
        }
        const ordered = ["A", "B", "C", "D"].map((l) => byIdent.get(l) || "");
        if (ordered.some((o) => !o)) continue;
        if (!Array.isArray(parsedCorr) || parsedCorr.length !== 1) continue;
        const mapOpt = { A: "0", B: "1", C: "2", D: "3" };
        const ansIdx = mapOpt[String(parsedCorr[0]).toUpperCase()];
        if (ansIdx === undefined) continue;
        options = ordered;
        correctAnswer = ansIdx;
      } else {
        const ans = String(r.answer ?? "").trim();
        if (!ans || Number.isNaN(Number(ans))) continue;
        correctAnswer = ans;
      }

      const sol = cleanText(r.solution || "");
      if (sol.length < 25) continue;
      const chapter = mapTopicToChapter("Chemistry", r.chapter, r.topic);
      const topic = String(r.topic || chapter).replace(/-/g, " ").trim().slice(0, 95) || chapter;

      seenKeys.add(k);
      newlyAdded.push({
        subject: "Chemistry",
        chapter,
        topic,
        difficulty: mapDifficulty("", sol.length),
        type: isMcq ? "MCQ" : "NUMERICAL",
        year: null,
        shift: null,
        question_text: qText,
        options,
        correct_answer: correctAnswer,
        solution_steps: sol,
        formula_hint: null,
        source: "JEE Chemistry COT PYQ",
      });
      chemAdded++;
    }
  }
  console.log("Added from Abc8264 Chemistry COT:", chemAdded);

  const updatedCorpus = [...corpus, ...newlyAdded];
  const compressed = zlib.gzipSync(Buffer.from(JSON.stringify(updatedCorpus), "utf8"), {
    level: 9,
  });
  fs.writeFileSync(gzPath, compressed);
  console.log(
    "Updated pyq-corpus.json.gz:",
    updatedCorpus.length,
    "items | size MB:",
    (compressed.length / 1024 / 1024).toFixed(2)
  );

  if (db && newlyAdded.length > 0) {
    const insertStmt = db.prepare(`
      INSERT INTO questions (
        subject, chapter, topic, difficulty, type, year, shift,
        question_text, options_json, correct_answer, solution_steps, formula_hint, source, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
    `);
    const now = new Date().toISOString();
    db.exec("BEGIN TRANSACTION");
    try {
      for (const q of newlyAdded) {
        insertStmt.run(
          q.subject,
          q.chapter,
          q.topic,
          q.difficulty,
          q.type,
          q.year,
          q.shift,
          q.question_text,
          q.options ? JSON.stringify(q.options) : null,
          q.correct_answer,
          q.solution_steps,
          q.formula_hint,
          q.source,
          now
        );
      }
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }

    const total = db.prepare("SELECT COUNT(*) as c FROM questions").get().c;
    const bySubj = db
      .prepare("SELECT subject, COUNT(*) as c FROM questions GROUP BY subject ORDER BY subject")
      .all();
    const byType = db
      .prepare("SELECT type, COUNT(*) as c FROM questions GROUP BY type ORDER BY type")
      .all();
    console.log("SQLite new total:", total);
    console.log("By subject:", bySubj);
    console.log("By type:", byType);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
