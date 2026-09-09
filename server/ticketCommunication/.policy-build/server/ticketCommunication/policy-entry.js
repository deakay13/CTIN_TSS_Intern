"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TICKET_COMMUNICATION_ACTION_CODES = exports.AuthorizationPolicy = exports.AuthorizationService = void 0;
// Compile the existing pure policies; never maintain a second RBAC implementation.
var AuthorizationService_1 = require("../../src/features/supportAccess/services/AuthorizationService");
Object.defineProperty(exports, "AuthorizationService", { enumerable: true, get: function () { return AuthorizationService_1.AuthorizationService; } });
var AuthorizationPolicy_1 = require("../../src/features/supportAccess/domain/policies/AuthorizationPolicy");
Object.defineProperty(exports, "AuthorizationPolicy", { enumerable: true, get: function () { return AuthorizationPolicy_1.AuthorizationPolicy; } });
var constants_1 = require("../../src/features/ticketCommunication/constants");
Object.defineProperty(exports, "TICKET_COMMUNICATION_ACTION_CODES", { enumerable: true, get: function () { return constants_1.TICKET_COMMUNICATION_ACTION_CODES; } });
