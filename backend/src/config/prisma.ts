import { PrismaClient } from "../../generated/prisma/client.js";
import { PrismaPg } from "@prisma/adapter-pg";
import { env } from "./env.js";

const adapter = new PrismaPg({
  connectionString: env.DATABASE_URL,
});

const prisma = new PrismaClient({
  adapter,
  log:
    env.NODE_ENV === "development"
      ? ["warn", "error"]
      : ["error"],
});

export const connectDatabase = async (): Promise<void> => {
  await prisma.$connect();
  console.log("BuildMart database connected successfully.");
};

export const disconnectDatabase = async (): Promise<void> => {
  await prisma.$disconnect();
  console.log("BuildMart database disconnected successfully.");
};

export default prisma;