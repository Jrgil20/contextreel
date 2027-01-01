// The local Spanish voice reads English tech terms letter by letter ("Claude Code" -> "claude code").
// These respellings are sent only to that voice; subtitles and on-screen text keep the original.
const SPANISH_RESPELLINGS = {
  "agent skills": "éiyent eskils",
  api: "a pe i",
  apis: "a pe is",
  backend: "bákend",
  "chatgpt": "chat ye pe té",
  claude: "clod",
  "claude code": "clod coud",
  cli: "ce ele i",
  commit: "cómit",
  commits: "cómits",
  contextreel: "cóntext ril",
  debugging: "dibáguin",
  deploy: "diplói",
  feedback: "fídbak",
  framework: "fréimwork",
  frameworks: "fréimworks",
  frontend: "fróntend",
  gemini: "yémini",
  github: "guítjab",
  gpt: "ye pe té",
  hyperframes: "jáiper fréims",
  ia: "í a",
  javascript: "yava script",
  mit: "eme i te",
  "open source": "oupen sors",
  openai: "oupen ei ai",
  opencode: "oupen coud",
  pipeline: "páiplain",
  "pull request": "pul ricuést",
  python: "páiton",
  readme: "rid mi",
  reels: "rils",
  sandbox: "sándbox",
  script: "escript",
  scripts: "escripts",
  skill: "eskil",
  skills: "eskils",
  slop: "eslop",
  testing: "téstin",
  toolkit: "túlkit",
  typescript: "táip script",
  "vs.": "versus",
  vs: "versus",
  workflow: "wórkflou",
  workflows: "wórkflous",
  youtube: "yutúb",
};

/** Replace whole words and phrases, longest first, ignoring case. The brief's own entries win. */
export function respellForVoice(text, brief = {}) {
  const table = new Map(brief.language === "en" ? [] : Object.entries(SPANISH_RESPELLINGS));
  for (const [term, spoken] of Object.entries(brief.pronunciation || {})) table.set(term.toLowerCase(), spoken);
  if (!table.size) return text;
  const terms = [...table.keys()]
    .sort((a, b) => b.length - a.length)
    .map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}])(?:${terms.join("|")})(?![\\p{L}\\p{N}])`, "giu");
  return String(text || "").replace(pattern, (match) => table.get(match.toLowerCase()) ?? match);
}
