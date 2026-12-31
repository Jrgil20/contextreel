import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const SAFE_ID = /^[a-zA-Z0-9_-]{3,80}$/;

export function projectsDir(runtime) {
  return path.join(runtime.dataDir, "projects");
}

export function newProjectId(now = new Date()) {
  const pad = (value) => String(value).padStart(2, "0");
  const stamp =
    `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-` +
    `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${stamp}-${crypto.randomBytes(3).toString("hex")}`;
}

export function projectDir(runtime, id) {
  if (!SAFE_ID.test(String(id || ""))) throw new Error("Identificador de proyecto inválido.");
  return path.join(projectsDir(runtime), id);
}

export function projectPaths(runtime, id) {
  const dir = projectDir(runtime, id);
  return {
    id,
    dir,
    projectFile: path.join(dir, "project.json"),
    briefFile: path.join(dir, "brief.json"),
    scriptFile: path.join(dir, "script.json"),
    iterationsFile: path.join(dir, "iterations.json"),
    eventsFile: path.join(dir, "events.ndjson"),
    compositionDir: path.join(dir, "composition"),
    reportsDir: path.join(dir, "reports"),
    outputDir: path.join(dir, "output"),
    videoFile: path.join(dir, "output", "video.mp4"),
    posterFile: path.join(dir, "output", "poster.jpg"),
  };
}

export function readStoredProject(runtime, id) {
  try {
    const paths = projectPaths(runtime, id);
    if (!fs.existsSync(paths.projectFile)) return null;
    return JSON.parse(fs.readFileSync(paths.projectFile, "utf8"));
  } catch {
    return null;
  }
}

/**
 * True when a stored project says it is in progress but nobody is working on it. A PID that belongs
 * to another user, or to this same process, cannot be the job that wrote the record.
 */
export function isAbandoned(project) {
  if (project?.status !== "queued" && project?.status !== "running") return false;
  const pid = project.pid;
  if (!Number.isSafeInteger(pid) || pid <= 1 || pid === process.pid) return true;
  try {
    process.kill(pid, 0);
    return false;
  } catch {
    return true;
  }
}

/** Record as failed a job whose process ended before it could do so. */
export function failAbandoned(runtime, project) {
  Object.assign(project, {
    status: "failed",
    error: "La generación se interrumpió antes de terminar. Vuelve a lanzar el video.",
    completedAt: new Date().toISOString(),
  });
  try {
    writeJsonFile(projectPaths(runtime, project.id).projectFile, project);
  } catch {
    // the caller still shows it as failed
  }
  return project;
}

export function listStoredProjects(runtime) {
  const dir = projectsDir(runtime);
  if (!fs.existsSync(dir)) return [];
  const projects = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory() || !SAFE_ID.test(entry.name)) continue;
    const project = readStoredProject(runtime, entry.name);
    if (project) projects.push(project);
  }
  projects.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  return projects;
}

export function writeJsonFile(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2), "utf8");
  fs.renameSync(tmp, file);
}
