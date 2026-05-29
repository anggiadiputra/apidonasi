import { FastifyRequest, FastifyReply } from "fastify";
import { db } from "../db/index.js";
import { users, passwordResets, passwordResetLogs } from "../db/schema.js";
import { eq, and } from "drizzle-orm";
import { hashPassword, comparePassword } from "../utils/security.js";
import crypto from "crypto";

export async function login(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const { email, password } = request.body as any;

  try {
    const userResult = await request.tenantTx(async (tx) => {
      return await tx
        .select()
        .from(users)
        .where(
          and(
            eq(users.tenantId, request.tenant!.id),
            eq(users.email, email)
          )
        )
        .limit(1);
    });

    if (userResult.length === 0) {
      return reply.status(401).send({ success: false, error: "Invalid credentials" });
    }

    const user = userResult[0];

    if (!user.passwordHash) {
       return reply.status(401).send({ success: false, error: "Invalid credentials" });
    }

    const isMatch = await comparePassword(password, user.passwordHash);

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

  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function register(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const { email, password, displayName, firstName, lastName, role, userWa } = request.body as any;

  try {
    // Check if email already exists in this tenant
    const existingUser = await request.tenantTx(async (tx) => {
      return await tx
        .select()
        .from(users)
        .where(
          and(
            eq(users.tenantId, request.tenant!.id),
            eq(users.email, email)
          )
        )
        .limit(1);
    });

    if (existingUser.length > 0) {
      return reply.status(400).send({ success: false, error: "Email already registered in this tenant" });
    }

    const hashedPassword = await hashPassword(password);
    const userRandid = crypto.randomBytes(4).toString('hex');

    const newUser = await request.tenantTx(async (tx) => {
      return await tx.insert(users).values({
        tenantId: request.tenant!.id,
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

  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function getProfile(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  try {
    const user = request.user as any;
    if (!user || !user.id) {
       return reply.status(401).send({ success: false, error: "Unauthorized" });
    }

    const userProfile = await request.tenantTx(async (tx) => {
      return await tx
        .select({
           id: users.id,
           email: users.email,
           displayName: users.displayName,
           firstName: users.firstName,
           lastName: users.lastName,
           role: users.role,
           userWa: users.userWa,
           createdAt: users.createdAt
        })
        .from(users)
        .where(eq(users.id, user.id))
        .limit(1);
    });

    if (userProfile.length === 0) {
       return reply.status(404).send({ success: false, error: "User not found" });
    }

    return reply.send({
      success: true,
      data: userProfile[0]
    });
  } catch(err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function refreshToken(request: FastifyRequest, reply: FastifyReply) {
  const { refreshToken } = request.body as any;
  if (!refreshToken) {
    return reply.status(400).send({ success: false, error: "Refresh token is required" });
  }

  try {
    const decoded: any = await (request.server as any).jwt.verify(refreshToken);
    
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
  } catch (err: any) {
    request.log.error(err);
    reply.status(401).send({ success: false, error: "Invalid refresh token" });
  }
}

export async function requestPasswordReset(request: FastifyRequest, reply: FastifyReply) {
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  const { email } = request.body as any;

  try {
    const userResult = await request.tenantTx(async (tx) => {
      return await tx.select().from(users).where(and(eq(users.tenantId, request.tenant!.id), eq(users.email, email))).limit(1);
    });

    if (userResult.length > 0) {
      const user = userResult[0];
      const resetToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = await hashPassword(resetToken);
      const expiresAt = new Date();
      expiresAt.setHours(expiresAt.getHours() + 1); // 1 hour expiry

      await request.tenantTx(async (tx) => {
        await tx.insert(passwordResets).values({
          userId: user.id,
          email: user.email,
          resetCode: tokenHash,
          resetStatus: false,
          ip: request.ip,
          os: "Unknown",
          browser: "Unknown",
          expiresAt
        });
        
        await tx.insert(passwordResetLogs).values({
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
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}

export async function resetPassword(request: FastifyRequest, reply: FastifyReply) {
  const { email, token, newPassword } = request.body as any;
  
  if (!request.tenant) {
    return reply.status(400).send({ success: false, error: "Not in tenant scope" });
  }

  try {
    const userResult = await request.tenantTx(async (tx) => {
      return await tx.select().from(users).where(and(eq(users.tenantId, request.tenant!.id), eq(users.email, email))).limit(1);
    });

    if (userResult.length === 0) {
      return reply.status(400).send({ success: false, error: "Invalid request" });
    }

    const user = userResult[0];

    // Find valid token
    const resets = await request.tenantTx(async (tx) => {
      return await tx.select().from(passwordResets)
        .where(and(eq(passwordResets.userId, user.id), eq(passwordResets.resetStatus, false)));
    });

    let validReset = null;
    for (const reset of resets) {
      if (reset.expiresAt && new Date() < reset.expiresAt) {
        const isMatch = await comparePassword(token, reset.resetCode);
        if (isMatch) {
          validReset = reset;
          break;
        }
      }
    }

    if (!validReset) {
      await request.tenantTx(async (tx) => {
         await tx.insert(passwordResetLogs).values({
            email: user.email,
            ip: request.ip,
            os: "Unknown",
            browser: "Unknown"
         });
      });
      return reply.status(400).send({ success: false, error: "Invalid or expired token" });
    }

    // Update password
    const newPasswordHash = await hashPassword(newPassword);
    
    await request.tenantTx(async (tx) => {
      await tx.update(users).set({ passwordHash: newPasswordHash, updatedAt: new Date() }).where(eq(users.id, user.id));
      await tx.update(passwordResets).set({ resetStatus: true, usedAt: new Date() }).where(eq(passwordResets.id, validReset!.id));
      await tx.insert(passwordResetLogs).values({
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
  } catch (err: any) {
    request.log.error(err);
    reply.status(500).send({ success: false, error: err.message });
  }
}
