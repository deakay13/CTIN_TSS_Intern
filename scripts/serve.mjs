import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(scriptDirectory, "..");
const children = new Set();
let shuttingDown = false;

function start(script) {
  const command = process.env.npm_execpath ? process.execPath : (process.platform === "win32" ? "npm.cmd" : "npm");
  const args = process.env.npm_execpath ? [process.env.npm_execpath, "run", script] : ["run", script];
  const child = spawn(command, args, {
    cwd: repositoryRoot,
    env: process.env,
    stdio: "inherit",
    windowsHide: true,
  });
  children.add(child);
  child.once("exit", (code, signal) => {
    children.delete(child);
    if (shuttingDown) return;
    console.error(`[serve] ${script} stopped (code=${code ?? "none"}, signal=${signal ?? "none"})`);
    void stop(code ?? 1);
  });
  child.once("error", (error) => {
    if (!shuttingDown) {
      console.error(`[serve] không khởi động được ${script}: ${error.message}`);
      void stop(1);
    }
  });
  return child;
}

async function stop(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  const active = [...children];
  for (const child of active) {
    if (process.platform === "win32" && child.pid) {
      spawn("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore", windowsHide: true });
    } else {
      child.kill("SIGTERM");
    }
  }
  await new Promise((resolve) => setTimeout(resolve, 300));
  process.exitCode = exitCode;
}

process.once("SIGINT", () => void stop(0));
process.once("SIGTERM", () => void stop(0));

start("serve:bridge");
start("serve:spfx");
