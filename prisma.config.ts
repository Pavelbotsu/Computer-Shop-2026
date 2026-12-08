// Prisma CLI configuration (Prisma 7). Used by `prisma validate | migrate | generate | db seed`,
// not by the running application - the app connects through the PrismaPg adapter (lib/db.ts).
import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    // Prisma 7 never runs the seed implicitly; run it with `npx --no-install prisma db seed`.
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: env("DATABASE_URL"),
  },
});
