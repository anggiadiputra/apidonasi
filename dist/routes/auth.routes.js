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
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireAuth = void 0;
exports.authRoutes = authRoutes;
const authController = __importStar(require("../controllers/auth.controller.js"));
const security_js_1 = require("../middleware/security.js");
// Require auth middleware
const requireAuth = (roles) => {
    return async (request, reply) => {
        const authHeader = request.headers["authorization"] || request.headers["x-api-key"];
        let isApiKey = false;
        if (authHeader) {
            const token = authHeader.startsWith("Bearer ") ? authHeader.substring(7) : authHeader;
            if (token.startsWith("dja_pat_")) {
                isApiKey = true;
            }
        }
        if (isApiKey) {
            try {
                await (0, security_js_1.authenticateApiKey)(request, reply);
                if (reply.sent)
                    return;
                // Scoped permissions checks for API keys
                const routeUrl = request.routeOptions.url || "";
                const permissions = request.user?.permissions;
                if (routeUrl.includes("/campaigns")) {
                    const isGet = request.method === "GET";
                    if (isGet) {
                        if (!permissions || permissions.read_campaigns !== true) {
                            return reply.status(403).send({ success: false, error: "Forbidden: API key does not have 'read_campaigns' permission" });
                        }
                    }
                    else {
                        if (!permissions || permissions.write_campaigns !== true) {
                            return reply.status(403).send({ success: false, error: "Forbidden: API key does not have 'write_campaigns' permission" });
                        }
                    }
                }
                if (routeUrl.includes("/donations") || routeUrl.includes("/checkout")) {
                    const isGet = request.method === "GET";
                    if (isGet) {
                        if (!permissions || permissions.read_donations !== true) {
                            return reply.status(403).send({ success: false, error: "Forbidden: API key does not have 'read_donations' permission" });
                        }
                    }
                    else {
                        if (!permissions || permissions.write_donations !== true) {
                            return reply.status(403).send({ success: false, error: "Forbidden: API key does not have 'write_donations' permission" });
                        }
                    }
                }
            }
            catch (err) {
                request.log.error(err);
                return reply.status(500).send({ success: false, error: "API key authentication failed internally" });
            }
        }
        else {
            try {
                await request.jwtVerify();
                if (roles && roles.length > 0) {
                    const userRole = request.user.role;
                    if (!roles.includes(userRole)) {
                        return reply.status(403).send({ success: false, error: "Forbidden: Insufficient role" });
                    }
                }
            }
            catch (err) {
                reply.send(err);
            }
        }
    };
};
exports.requireAuth = requireAuth;
async function authRoutes(fastify) {
    // Public routes (tenant-scoped)
    fastify.post("/login", {
        schema: { tags: ["Authentication"], summary: "Login user & get JWT token", security: [] }
    }, authController.login);
    fastify.post("/register", {
        schema: { tags: ["Authentication"], summary: "Register a new user account", security: [] }
    }, authController.register);
    fastify.post("/refresh", {
        schema: { tags: ["Authentication"], summary: "Refresh JWT access token using refresh token", security: [] }
    }, authController.refreshToken);
    fastify.post("/password/reset-request", {
        schema: { tags: ["Authentication"], summary: "Request a password reset link via email", security: [] }
    }, authController.requestPasswordReset);
    fastify.post("/password/reset", {
        schema: { tags: ["Authentication"], summary: "Reset password using token from email", security: [] }
    }, authController.resetPassword);
    // Protected routes (tenant-scoped + requires JWT)
    fastify.get("/profile", {
        preValidation: [(0, exports.requireAuth)()],
        schema: { tags: ["Authentication"], summary: "Get currently authenticated user profile" }
    }, authController.getProfile);
}
