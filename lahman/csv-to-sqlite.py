"""Convert the Lahman CSV files in lahman/csvs/ to lahman/base/lahman.sqlite.

This is the base database only. Run lahman/build.py after it.

Run from the repository root:
    python3 lahman/csv-to-sqlite.py
"""

import glob
import os
import sqlite3
import sys

import pandas as pd

BASE = "lahman/base/lahman.sqlite"

csv_files = sorted(glob.glob("lahman/csvs/*.csv"))
if not csv_files:
    sys.exit("No CSV files in lahman/csvs/")

# Start from an empty file, so no table of an older release stays behind
partial = BASE + ".partial"
if os.path.exists(partial):
    os.remove(partial)
conn = sqlite3.connect(partial)
for csv_file in csv_files:
    table_name = os.path.basename(csv_file).removesuffix(".csv")
    df = pd.read_csv(csv_file)
    df.to_sql(table_name, conn, if_exists="replace", index=False)
    print(f"Imported {table_name}: {len(df)} rows")
conn.commit()
conn.close()
os.replace(partial, BASE)
print(f"Done! {BASE} created. Now run: python3 lahman/build.py")
