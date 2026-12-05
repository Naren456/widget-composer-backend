import { type Prisma, type PrismaClient } from "@prisma/client";

type Db = PrismaClient | Prisma.TransactionClient;

export function createUser(db: Db, id: string) {
  return db.user.create({ data: { id } });
}

export function findUserByGoogleSub(db: Db, googleSub: string) {
  return db.user.findUnique({ where: { googleSub }, select: { id: true } });
}

export function attachGoogleSub(db: Db, userId: string, googleSub: string) {
  return db.user.updateMany({
    where: { id: userId, googleSub: null },
    data: { googleSub },
  });
}

export function upsertGoogleUser(db: Db, id: string, googleSub: string) {
  return db.user.upsert({
    where: { googleSub },
    create: { id, googleSub },
    update: {},
    select: { id: true },
  });
}

export function findUserByAppleSub(db: Db, appleSub: string) {
  return db.user.findUnique({ where: { appleSub }, select: { id: true } });
}

export function attachAppleSub(db: Db, userId: string, appleSub: string) {
  return db.user.updateMany({
    where: { id: userId, appleSub: null },
    data: { appleSub },
  });
}

export function upsertAppleUser(db: Db, id: string, appleSub: string) {
  return db.user.upsert({
    where: { appleSub },
    create: { id, appleSub },
    update: {},
    select: { id: true },
  });
}

export function createRefreshToken(db: Db, data: { tokenHash: string; userId: string; expiresAt: Date }) {
  return db.refreshToken.create({ data });
}

export function findRefreshToken(db: Db, tokenHash: string) {
  return db.refreshToken.findUnique({ where: { tokenHash } });
}

export function revokeRefreshToken(db: Db, tokenHash: string, revokedAt: Date) {
  return db.refreshToken.updateMany({
    where: { tokenHash, revokedAt: null },
    data: { revokedAt },
  });
}

export function revokeUserRefreshTokens(db: Db, userId: string, revokedAt: Date) {
  return db.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt },
  });
}
