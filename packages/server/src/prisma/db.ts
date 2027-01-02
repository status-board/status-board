import postgres from "@prisma/orm-postgres/runtime";
import { contractFromJson } from "@prisma/orm-postgres/static";
import type { Pool } from "pg";
import type { Contract } from "./contract.d.ts";
import contractJson from "./contract.json" with { type: "json" };

const contract = contractFromJson<Contract>(contractJson);

export const createDb = (pool: Pool) => postgres({ contract, pg: pool });

export type Db = ReturnType<typeof createDb>;
