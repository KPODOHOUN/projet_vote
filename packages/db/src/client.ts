import { PrismaClient } from "@prisma/client";

let _prisma: PrismaClient | null = null;

function getPrisma(): PrismaClient {
  if (!_prisma) {
    // READ COMMITTED : le REPEATABLE READ par défaut de MySQL ferait relire un
    // instantané périmé juste après un SELECT … FOR UPDATE (stock de billets, soldes).
    _prisma = new PrismaClient({ transactionOptions: { isolationLevel: "ReadCommitted" } });
  }
  return _prisma;
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_, prop) {
    return getPrisma()[prop as keyof PrismaClient];
  },
  set(_, prop, value) {
    return Reflect.set(getPrisma(), prop, value);
  },
});
