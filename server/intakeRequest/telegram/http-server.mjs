import http from "node:http";
import crypto from "node:crypto";
import { validateTmsIntakePayload, mapTmsPayloadToSharePoint } from "./contract/tms-intake-contract.mjs";

const safeEqual = (left, right) => {
  const a = Buffer.from(String(left || ""));
  const b = Buffer.from(String(right || ""));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const response = (res, status, body, headers = {}) => {
  const data = Buffer.from(JSON.stringify(body));
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": data.length,
    ...headers,
  });
  res.end(data);
};

async function readJson(req, maxBytes) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) {
      const error = new Error("Payload vượt quá giới hạn");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch {
    const error = new Error("JSON không hợp lệ");
    error.status = 400;
    throw error;
  }
}

function validationError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

async function preflightCatalog(payload, catalogRepository, requireSeverity) {
  if (!catalogRepository) throw validationError("TSS catalog chưa được cấu hình");
  const customer = (await catalogRepository.listCustomers()).find((item) => Number(item.id) === payload.analysis.customerId);
  if (!customer) throw validationError("analysis.customerId không tồn tại trong TSS_Customers");
  const project = (await catalogRepository.listProjects(customer.id)).find((item) => Number(item.id) === payload.analysis.projectId);
  if (!project) throw validationError("analysis.projectId không thuộc customerId đã chọn");
  let device;
  if (payload.analysis.deviceId) {
    device = (await catalogRepository.listDevices(project.id)).find((item) => Number(item.id) === payload.analysis.deviceId);
    if (!device) throw validationError("analysis.deviceId không thuộc projectId đã chọn");
  }
  const severity = await catalogRepository.resolveSeverity?.(payload.analysis.severityLevel);
  if (requireSeverity && !severity) throw validationError("analysis.severityLevel không ánh xạ được sang TSS_Severity");
  return {
    ...payload,
    requester: { ...payload.requester, organization: customer.name, email: customer.email || payload.requester.email, phone: customer.phone || payload.requester.phone },
    analysis: {
      ...payload.analysis,
      organization: customer.name,
      requesterEmail: customer.email || payload.analysis.requesterEmail,
      requesterPhone: customer.phone || payload.analysis.requesterPhone,
      customerName: customer.name,
      projectName: project.name,
      deviceName: device?.name || "Không áp dụng",
      suggestedSerial: device?.serial || "",
      severityId: severity?.id,
    },
  };
}

export function createBridgeServer({ config, repository, catalogRepository = null }) {
  return http.createServer(async (req, res) => {
    let corsHeaders = {};
    try {
      const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
      const requestOrigin = String(req.headers.origin || "");
      const syncOrigins = String(config.catalogSyncOrigin || "")
        .split(",")
        .map((origin) => origin.trim().replace(/\/$/, ""))
        .filter(Boolean);
      const allowedBrowserOrigin = requestOrigin && syncOrigins.includes(requestOrigin.replace(/\/$/, "")) ? requestOrigin : "";
      corsHeaders = config.storage === "file" ? {
        ...(allowedBrowserOrigin ? { "access-control-allow-origin": allowedBrowserOrigin } : {}),
        "access-control-allow-methods": "GET, POST, DELETE, OPTIONS",
        "access-control-allow-headers": "content-type, x-tss-intake-api-key",
        "access-control-allow-private-network": "true",
        "vary": "Origin",
      } : {};
      if (req.method === "OPTIONS") return response(res, 204, {}, corsHeaders);
      if (req.method === "GET" && url.pathname === "/health") {
        return response(res, 200, {
          status: "ok",
          storage: config.storage,
          catalogSource: catalogRepository?.source || config.storage,
          catalogSyncedAt: catalogRepository?.capturedAt || null,
        }, corsHeaders);
      }
      if (req.method === "POST" && url.pathname === "/api/catalog/snapshot") {
        if (config.storage !== "file" || typeof catalogRepository?.replace !== "function") {
          return response(res, 409, { error: { code: "snapshot_not_supported" } }, corsHeaders);
        }
        if (!allowedBrowserOrigin) {
          return response(res, 403, { error: { code: "forbidden_origin" } }, corsHeaders);
        }
        const snapshot = await catalogRepository.replace(await readJson(req, config.maxRequestBytes));
        return response(res, 200, {
          source: snapshot.source,
          syncedAt: snapshot.syncedAt,
          counts: {
            customers: snapshot.customers.length,
            projects: snapshot.projects.length,
            devices: snapshot.devices.length,
            severities: snapshot.severities.length,
          },
        }, corsHeaders);
      }
      if (req.method === "GET" && url.pathname.startsWith("/api/catalog/")) {
        if (!config.apiKey || !safeEqual(req.headers["x-tss-intake-api-key"], config.apiKey)) {
          return response(res, 403, { error: { code: "forbidden" } }, corsHeaders);
        }
        if (!catalogRepository) return response(res, 501, { error: { code: "catalog_not_supported" } }, corsHeaders);
        const hasPaging = url.searchParams.has("page") || url.searchParams.has("pageSize") || url.searchParams.has("q");
        const options = {
          query: url.searchParams.get("q") || "",
          page: url.searchParams.get("page") || 1,
          pageSize: url.searchParams.get("pageSize") || 20,
        };
        if (url.pathname === "/api/catalog/customers") {
          const result = hasPaging ? await catalogRepository.listCustomersPage(options) : { items: await catalogRepository.listCustomers() };
          return response(res, 200, { ...result, source: catalogRepository.source || config.storage, syncedAt: catalogRepository.capturedAt || null }, corsHeaders);
        }
        if (url.pathname === "/api/catalog/projects") {
          const result = hasPaging
            ? await catalogRepository.listProjectsPage(url.searchParams.get("customerId"), options)
            : { items: await catalogRepository.listProjects(url.searchParams.get("customerId")) };
          return response(res, 200, { ...result, source: catalogRepository.source || config.storage, syncedAt: catalogRepository.capturedAt || null }, corsHeaders);
        }
        if (url.pathname === "/api/catalog/devices") {
          const result = hasPaging
            ? await catalogRepository.listDevicesPage(url.searchParams.get("projectId"), options)
            : { items: await catalogRepository.listDevices(url.searchParams.get("projectId")) };
          return response(res, 200, { ...result, source: catalogRepository.source || config.storage, syncedAt: catalogRepository.capturedAt || null }, corsHeaders);
        }
        return response(res, 404, { error: { code: "not_found" } }, corsHeaders);
      }
      if (req.method === "GET" && url.pathname === "/api/intake/requests") {
        if (typeof repository.list !== "function") {
          return response(res, 501, { error: { code: "listing_not_supported" } }, corsHeaders);
        }
        const items = await repository.list();
        return response(res, 200, { items }, corsHeaders);
      }
      const deleteMatch = url.pathname.match(/^\/api\/intake\/requests\/(\d+)$/);
      if (req.method === "DELETE" && deleteMatch) {
        if (!allowedBrowserOrigin) return response(res, 403, { error: { code: "forbidden_origin" } }, corsHeaders);
        if (typeof repository.removeById !== "function") {
          return response(res, 409, { error: { code: "delete_not_supported" } }, corsHeaders);
        }
        const removed = await repository.removeById(Number(deleteMatch[1]));
        return response(res, 200, { removed }, corsHeaders);
      }
      if (req.method !== "POST" || url.pathname !== "/api/intake/telegram") {
        return response(res, 404, { error: { code: "not_found" } }, corsHeaders);
      }
      if (!config.apiKey || !safeEqual(req.headers["x-tss-intake-api-key"], config.apiKey)) {
        return response(res, 403, { error: { code: "forbidden" } }, corsHeaders);
      }

      const validatedPayload = validateTmsIntakePayload(await readJson(req, config.maxRequestBytes));
      const payload = await preflightCatalog(validatedPayload, catalogRepository, config.storage === "sharepoint" || catalogRepository?.source === "sharepoint-snapshot");
      const mapped = mapTmsPayloadToSharePoint(payload, { sourceType: config.sourceType });
      const existing = await repository.findBySourceMessageId(mapped.sourceMessageId);
      if (existing) return response(res, 200, {
        intakeId: Number(existing.Id || existing.ID),
        intakeCode: existing.IntakeCode,
        status: existing.Status === "New" || existing.Status === "InReview"
          ? "Confirmed"
          : existing.Status || "Confirmed",
        replay: true,
      }, corsHeaders);
      const created = await repository.create(mapped.fields);
      return response(res, 201, {
        intakeId: Number(created.Id || created.ID),
        intakeCode: created.IntakeCode,
        status: created.Status || "Confirmed",
        replay: false,
      }, corsHeaders);
    } catch (error) {
      const status = Number.isInteger(error.status) ? error.status : error.message?.includes("bắt buộc") || error.message?.includes("không hợp lệ") ? 400 : 500;
      return response(res, status, { error: { code: status === 400 ? "validation_error" : "bridge_error", message: status >= 500 ? "Lỗi TSS Intake bridge" : error.message } }, corsHeaders);
    }
  });
}
