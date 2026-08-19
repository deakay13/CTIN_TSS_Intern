import "./config/load-environment.mjs";
import { loadBridgeConfig, validateBridgeConfig } from "./config/bridge-config.mjs";
import { createBridgeServer } from "./http-server.mjs";
import { MemoryIntakeRepository } from "./repositories/memory-intake-repository.mjs";
import { FileIntakeRepository } from "./repositories/file-intake-repository.mjs";
import { SharePointIntakeRepository } from "./repositories/sharepoint-intake-repository.mjs";
import { SnapshotCatalogRepository } from "./repositories/snapshot-catalog-repository.mjs";
import { SharePointCatalogRepository } from "./repositories/sharepoint-catalog-repository.mjs";

const config = loadBridgeConfig();
const missing = validateBridgeConfig(config);
if (missing.length) throw new Error(`TSS Intake bridge cấu hình chưa hợp lệ: ${missing.join(", ")}`);

const repository = config.storage === "memory"
  ? new MemoryIntakeRepository()
  : config.storage === "file"
    ? new FileIntakeRepository(config.dataFile)
    : new SharePointIntakeRepository(config);
if (repository.initialize) await repository.initialize();
const catalogRepository = config.storage === "sharepoint"
  ? new SharePointCatalogRepository(repository, config)
  : config.storage === "file"
    ? new SnapshotCatalogRepository(config.catalogSnapshotFile, config.catalogSnapshotMaxAgeMs)
    : new SnapshotCatalogRepository(config.catalogSnapshotFile, config.catalogSnapshotMaxAgeMs);
if (catalogRepository.initialize) await catalogRepository.initialize();
const server = createBridgeServer({ config, repository, catalogRepository });
server.listen(config.port, config.host, () => {
  console.log(`[tss-intake-bridge] http://${config.host}:${config.port} storage=${config.storage}`);
});

const close = () => server.close(() => process.exit(0));
process.on("SIGINT", close);
process.on("SIGTERM", close);
