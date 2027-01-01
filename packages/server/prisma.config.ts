import { defineConfig as ormConfig } from "@prisma/orm-postgres/config";
import { definePrismaConfig } from "prisma/config";

export default definePrismaConfig({
	orm: ormConfig({
		contract: "./src/prisma/contract.prisma",
		// Empty while planning, which needs no database.
		db: { connection: process.env.DATABASE_URL ?? "" },
	}),
});
