import "dotenv/config";
import { z } from "zod";

const optionalCredential = z.preprocess(
  (value) =>
    typeof value === "string" && value.trim() === "" ? undefined : value,
  z.string().trim().min(1).optional(),
);

const originsSchema = z
  .string()
  .trim()
  .min(1)
  .transform((value) =>
    value
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
  )
  .pipe(z.array(z.url()).min(1));

const envSchema = z
  .object({
    NODE_ENV: z
      .enum(["development", "production", "test"])
      .default("development"),

    PORT: z.coerce.number().int().min(1).max(65535).default(5000),

    DATABASE_URL: z
      .string()
      .trim()
      .url()
      .refine(
        (value) =>
          value.startsWith("postgresql://") || value.startsWith("postgres://"),
        "DATABASE_URL must be a PostgreSQL connection URL",
      ),

    JWT_SECRET: z
      .string()
      .min(32, "JWT_SECRET must contain at least 32 characters"),

    CLIENT_URL: originsSchema.default(["http://localhost:3000"]),

    RAZORPAY_KEY_ID: optionalCredential,
    RAZORPAY_KEY_SECRET: optionalCredential,
    RAZORPAY_WEBHOOK_SECRET: optionalCredential,

    CLOUDINARY_CLOUD_NAME: optionalCredential,
    CLOUDINARY_API_KEY: optionalCredential,
    CLOUDINARY_API_SECRET: optionalCredential,
  })
  .superRefine((values, ctx) => {
    const razorpayCredentials = [
      values.RAZORPAY_KEY_ID,
      values.RAZORPAY_KEY_SECRET,
      values.RAZORPAY_WEBHOOK_SECRET,
    ];

    const cloudinaryCredentials = [
      values.CLOUDINARY_CLOUD_NAME,
      values.CLOUDINARY_API_KEY,
      values.CLOUDINARY_API_SECRET,
    ];

    const validateCredentialGroup = (
      credentials: (string | undefined)[],
      groupName: string,
    ) => {
      const configuredCount = credentials.filter(Boolean).length;

      if (configuredCount > 0 && configuredCount < credentials.length) {
        ctx.addIssue({
          code: "custom",
          message: `${groupName} credentials must be configured completely.`,
          path: [groupName],
        });
      }

      if (values.NODE_ENV === "production" && configuredCount === 0) {
        ctx.addIssue({
          code: "custom",
          message: `${groupName} credentials are required in production.`,
          path: [groupName],
        });
      }
    };

    validateCredentialGroup(razorpayCredentials, "RAZORPAY");
    validateCredentialGroup(cloudinaryCredentials, "CLOUDINARY");

    if (
      values.NODE_ENV === "production" &&
      values.CLIENT_URL.some((origin) => /localhost|127\.0\.0\.1/i.test(origin))
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Production CLIENT_URL cannot contain localhost.",
        path: ["CLIENT_URL"],
      });
    }
  });

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("Invalid application environment configuration:");

  for (const issue of result.error.issues) {
    console.error(`- ${issue.path.join(".")}: ${issue.message}`);
  }

  throw new Error("BuildMart environment validation failed.");
}

export const env = result.data;
