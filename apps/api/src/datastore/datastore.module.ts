import { Global, Module } from "@nestjs/common";
import { env } from "../config/env";
import { DATA_STORE, type DataStore } from "./datastore.interface";
import { JsonFileStore } from "./json/json-file.store";

/**
 * Selects the DataStore implementation ONCE at bootstrap from DATA_MODE.
 *
 * IMPORTANT: PrismaStore is loaded with a dynamic import so that
 * @prisma/client is never resolved in local dev (it is not even installed
 * locally — see infra/docker/Dockerfile.api).
 */
async function createDataStore(): Promise<DataStore> {
  let store: DataStore;
  switch (env.DATA_MODE) {
    case "prisma": {
      const { PrismaStore } = await import("./prisma/prisma.store");
      store = new PrismaStore();
      break;
    }
    case "sqlite": {
      // TODO(impl): optional better-sqlite3 store for larger local datasets.
      throw new Error("DATA_MODE=sqlite not implemented yet — use mock");
    }
    case "mock":
    default:
      store = new JsonFileStore();
  }
  await store.init();
  return store;
}

@Global()
@Module({
  providers: [
    {
      provide: DATA_STORE,
      useFactory: createDataStore,
    },
  ],
  exports: [DATA_STORE],
})
export class DataStoreModule {}
