"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.login = login;
exports.register = register;
exports.getProfile = getProfile;
exports.refreshToken = refreshToken;
exports.requestPasswordReset = requestPasswordReset;
exports.resetPassword = resetPassword;
const schema_js_1 = require("../db/schema.js");
const drizzle_orm_1 = require("drizzle-orm");
const security_js_1 = require("../utils/security.js");
const crypto_1 = __importDefault(require("crypto"));
async function login(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { email, password } = request.body;
    try {
        const userResult = await request.tenantTx(async (tx) => {
            return await tx
                .select()
                .from(schema_js_1.users)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.users.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.users.email, email)))
                .limit(1);
        });
        if (userResult.length === 0) {
            return reply.status(401).send({ success: false, error: "Invalid credentials" });
        }
        const user = userResult[0];
        if (!user.passwordHash) {
            return reply.status(401).send({ success: false, error: "Invalid credentials" });
        }
        const isMatch = await (0, security_js_1.comparePassword)(password, user.passwordHash);
        if (!isMatch) {
            return reply.status(401).send({ success: false, error: "Invalid credentials" });
        }
        // Generate JWT Access Token and Refresh Token
        const payload = {
            id: user.id,
            tenantId: user.tenantId,
            email: user.email,
            role: user.role
        };
        const token = await reply.jwtSign(payload, {
            expiresIn: '15m' // short-lived access token
        });
        const refreshToken = await reply.jwtSign(payload, {
            expiresIn: '7d' // long-lived refresh token
        });
        return reply.send({
            success: true,
            data: {
                token,
                refreshToken,
                user: {
                    id: user.id,
                    email: user.email,
                    displayName: user.displayName,
                    role: user.role
                }
            }
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function register(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { email, password, displayName, firstName, lastName, role, userWa } = request.body;
    try {
        // Check if email already exists in this tenant
        const existingUser = await request.tenantTx(async (tx) => {
            return await tx
                .select()
                .from(schema_js_1.users)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.users.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.users.email, email)))
                .limit(1);
        });
        if (existingUser.length > 0) {
            return reply.status(400).send({ success: false, error: "Email already registered in this tenant" });
        }
        const hashedPassword = await (0, security_js_1.hashPassword)(password);
        const userRandid = crypto_1.default.randomBytes(4).toString('hex');
        const newUser = await request.tenantTx(async (tx) => {
            return await tx.insert(schema_js_1.users).values({
                tenantId: request.tenant.id,
                email,
                passwordHash: hashedPassword,
                displayName,
                firstName,
                lastName,
                role: role || "donatur",
                userWa,
                userRandid
            }).returning();
        });
        return reply.status(201).send({
            success: true,
            message: "User registered successfully",
            data: {
                id: newUser[0].id,
                email: newUser[0].email,
                role: newUser[0].role
            }
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function getProfile(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const user = request.user;
        if (!user || !user.id) {
            return reply.status(401).send({ success: false, error: "Unauthorized" });
        }
        const userProfile = await request.tenantTx(async (tx) => {
            return await tx
                .select({
                id: schema_js_1.users.id,
                email: schema_js_1.users.email,
                displayName: schema_js_1.users.displayName,
                firstName: schema_js_1.users.firstName,
                lastName: schema_js_1.users.lastName,
                role: schema_js_1.users.role,
                userWa: schema_js_1.users.userWa,
                createdAt: schema_js_1.users.createdAt
            })
                .from(schema_js_1.users)
                .where((0, drizzle_orm_1.eq)(schema_js_1.users.id, user.id))
                .limit(1);
        });
        if (userProfile.length === 0) {
            return reply.status(404).send({ success: false, error: "User not found" });
        }
        return reply.send({
            success: true,
            data: userProfile[0]
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function refreshToken(request, reply) {
    const { refreshToken } = request.body;
    if (!refreshToken) {
        return reply.status(400).send({ success: false, error: "Refresh token is required" });
    }
    try {
        const decoded = await request.server.jwt.verify(refreshToken);
        // Generate new tokens
        const payload = {
            id: decoded.id,
            tenantId: decoded.tenantId,
            email: decoded.email,
            role: decoded.role
        };
        const token = await reply.jwtSign(payload, { expiresIn: '15m' });
        const newRefreshToken = await reply.jwtSign(payload, { expiresIn: '7d' });
        return reply.send({
            success: true,
            data: {
                token,
                refreshToken: newRefreshToken
            }
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(401).send({ success: false, error: "Invalid refresh token" });
    }
}
async function requestPasswordReset(request, reply) {
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    const { email } = request.body;
    try {
        const userResult = await request.tenantTx(async (tx) => {
            return await tx.select().from(schema_js_1.users).where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.users.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.users.email, email))).limit(1);
        });
        if (userResult.length > 0) {
            const user = userResult[0];
            const resetToken = crypto_1.default.randomBytes(32).toString('hex');
            const tokenHash = await (0, security_js_1.hashPassword)(resetToken);
            const expiresAt = new Date();
            expiresAt.setHours(expiresAt.getHours() + 1); // 1 hour expiry
            await request.tenantTx(async (tx) => {
                await tx.insert(schema_js_1.passwordResets).values({
                    userId: user.id,
                    email: user.email,
                    resetCode: tokenHash,
                    resetStatus: false,
                    ip: request.ip,
                    os: "Unknown",
                    browser: "Unknown",
                    expiresAt
                });
                await tx.insert(schema_js_1.passwordResetLogs).values({
                    email: user.email,
                    ip: request.ip,
                    os: "Unknown",
                    browser: "Unknown"
                });
            });
            // Simulate sending email with resetToken
            request.log.info(`Reset token for ${email}: ${resetToken}`);
        }
        // Always return success even if email not found to prevent user enumeration
        return reply.send({
            success: true,
            message: "If the email is registered, a password reset link will be sent."
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
async function resetPassword(request, reply) {
    const { email, token, newPassword } = request.body;
    if (!request.tenant) {
        return reply.status(400).send({ success: false, error: "Not in tenant scope" });
    }
    try {
        const userResult = await request.tenantTx(async (tx) => {
            return await tx.select().from(schema_js_1.users).where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.users.tenantId, request.tenant.id), (0, drizzle_orm_1.eq)(schema_js_1.users.email, email))).limit(1);
        });
        if (userResult.length === 0) {
            return reply.status(400).send({ success: false, error: "Invalid request" });
        }
        const user = userResult[0];
        // Find valid token
        const resets = await request.tenantTx(async (tx) => {
            return await tx.select().from(schema_js_1.passwordResets)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_js_1.passwordResets.userId, user.id), (0, drizzle_orm_1.eq)(schema_js_1.passwordResets.resetStatus, false)));
        });
        let validReset = null;
        for (const reset of resets) {
            if (reset.expiresAt && new Date() < reset.expiresAt) {
                const isMatch = await (0, security_js_1.comparePassword)(token, reset.resetCode);
                if (isMatch) {
                    validReset = reset;
                    break;
                }
            }
        }
        if (!validReset) {
            await request.tenantTx(async (tx) => {
                await tx.insert(schema_js_1.passwordResetLogs).values({
                    email: user.email,
                    ip: request.ip,
                    os: "Unknown",
                    browser: "Unknown"
                });
            });
            return reply.status(400).send({ success: false, error: "Invalid or expired token" });
        }
        // Update password
        const newPasswordHash = await (0, security_js_1.hashPassword)(newPassword);
        await request.tenantTx(async (tx) => {
            await tx.update(schema_js_1.users).set({ passwordHash: newPasswordHash, updatedAt: new Date() }).where((0, drizzle_orm_1.eq)(schema_js_1.users.id, user.id));
            await tx.update(schema_js_1.passwordResets).set({ resetStatus: true, usedAt: new Date() }).where((0, drizzle_orm_1.eq)(schema_js_1.passwordResets.id, validReset.id));
            await tx.insert(schema_js_1.passwordResetLogs).values({
                email: user.email,
                ip: request.ip,
                os: "Unknown",
                browser: "Unknown"
            });
        });
        return reply.send({
            success: true,
            message: "Password has been successfully reset"
        });
    }
    catch (err) {
        request.log.error(err);
        reply.status(500).send({ success: false, error: err.message });
    }
}
