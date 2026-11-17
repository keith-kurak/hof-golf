import { SQLiteProvider } from "expo-sqlite";
import type { ReactNode } from "react";

// Web has no native binary to embed the database in, so it imports the file
// as a Metro asset.
export function LahmanDatabaseProvider({ children }: { children: ReactNode }) {
  return (
    <SQLiteProvider
      databaseName="test.db"
      // Metro resolves the .sqlite file as an asset only through require()
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      assetSource={{ assetId: require("../../lahman/db/database.sqlite") }}
    >
      {children}
    </SQLiteProvider>
  );
}
