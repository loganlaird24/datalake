"""Land FRED series (no API key needed) into raw/fred/<dataset>/ via the land tool.

Usage: uv run python -m ingest.sources.fred
"""
from ingest.land import main as land

# dataset -> FRED series ids. IMF monthly commodity prices, USD.
SERIES = {
    "coffee_prices": [
        "PCOFFOTMUSDM",  # Coffee, Other Mild Arabica, US cents/lb
        "PCOFFROBUSDM",  # Coffee, Robusta, US cents/lb
    ],
}

if __name__ == "__main__":
    for dataset, ids in SERIES.items():
        for sid in ids:
            land([f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}",
                  "--source", "fred", "--dataset", dataset, "--name", f"{sid}.csv"])
