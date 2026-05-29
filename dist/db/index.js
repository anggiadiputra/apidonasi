"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.db = exports.pool = void 0;
exports.withTenantTransaction = withTenantTransaction;
exports.withBypassRLSTransaction = withBypassRLSTransaction;
const node_postgres_1 = require("drizzle-orm/node-postgres");
const pg_1 = __importDefault(require("pg"));
const dotenv = __importStar(require("dotenv"));
const drizzle_orm_1 = require("drizzle-orm");
const schema = __importStar(require("./schema.js"));
dotenv.config();
const connectionString = process.env.DATABASE_URL || "postgresql://postgres:postgres@localhost:5432/saasdonasi";
exports.pool = new pg_1.default.Pool({
    connectionString,
});
exports.db = (0, node_postgres_1.drizzle)(exports.pool, { schema });
// Helper to run query inside tenant transaction securely enforcing RLS via SET LOCAL
async function withTenantTransaction(tenantId, callback) {
    return await exports.db.transaction(async (tx) => {
        // Set local session variable app.current_tenant_id which is reset when this transaction ends (COMMIT/ROLLBACK)
        await tx.execute(drizzle_orm_1.sql.raw(`SET LOCAL app.current_tenant_id = '${tenantId}'`));
        return await callback(tx);
    });
}
// Helper to run query bypassing tenant RLS context securely (Super Admin/Gateway Webhook context)
async function withBypassRLSTransaction(callback) {
    return await exports.db.transaction(async (tx) => {
        await tx.execute(drizzle_orm_1.sql.raw("SET LOCAL ROLE service_role"));
        try {
            return await callback(tx);
        }
        finally {
            await tx.execute(drizzle_orm_1.sql.raw("RESET ROLE"));
        }
    });
}
