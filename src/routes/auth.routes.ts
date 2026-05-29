import { FastifyInstance } from "fastify";
import * as authController from "../controllers/auth.controller.js";

import { authenticateApiKey } from "../middleware/security.js";

// Require auth middleware
export const requireAuth = (roles?: string[]) => {
  return async (request: any, reply: any) => {
    const authHeader = request.headers["authorization"] || (request.headers["x-api-key"] as string);
    let isApiKey = false;
    if (authHeader) {
      const token = authHeader.startsWith("Bearer ") ? authHeader.substring(7) : authHeader;
      if (token.startsWith("dja_pat_")) {
        isApiKey = true;
      }
    }

    if (isApiKey) {
      try {
        await authenticateApiKey(request, reply);
        if (reply.sent) return;

        // Scoped permissions checks for API keys
        const routeUrl = request.routeOptions.url || "";
        const permissions = request.user?.permissions;

        if (routeUrl.includes("/campaigns")) {
          const isGet = request.method === "GET";
          if (isGet) {
            if (!permissions || permissions.read_campaigns !== true) {
              return reply.status(403).send({ success: false, error: "Forbidden: API key does not have 'read_campaigns' permission" });
            }
          } else {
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
          } else {
            if (!permissions || permissions.write_donations !== true) {
              return reply.status(403).send({ success: false, error: "Forbidden: API key does not have 'write_donations' permission" });
            }
          }
        }
      } catch (err: any) {
        request.log.error(err);
        return reply.status(500).send({ success: false, error: "API key authentication failed internally" });
      }
    } else {
      try {
        await request.jwtVerify();
        if (roles && roles.length > 0) {
          const userRole = request.user.role;
          if (!roles.includes(userRole)) {
            return reply.status(403).send({ success: false, error: "Forbidden: Insufficient role" });
          }
        }
      } catch (err) {
        reply.send(err);
      }
    }
  };
};

export async function authRoutes(fastify: FastifyInstance) {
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
    preValidation: [requireAuth()],
    schema: { tags: ["Authentication"], summary: "Get currently authenticated user profile" }
  }, authController.getProfile);
}
