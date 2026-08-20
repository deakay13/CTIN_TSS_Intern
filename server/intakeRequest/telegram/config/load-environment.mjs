import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const bridgeDirectory = path.dirname(fileURLToPath(import.meta.url));
const repositoryRoot = path.resolve(bridgeDirectory, "..", "..", "..", "..");

// Root .env contains non-secret SharePoint names. This Telegram-local file is
// the only place intended for backend credentials and is ignored by Git.
dotenv.config({ path: path.join(repositoryRoot, ".env") });
const localResult = dotenv.config({ path: path.join(bridgeDirectory, "..", ".env.local"), override: true });
if (localResult.error && localResult.error.code !== "ENOENT") throw localResult.error;
