"""dbt-duckdb plugin: create $LAKE_ROOT/lake/<schema>/ folders so external models can COPY into them."""
import os
from pathlib import Path

from dbt.adapters.duckdb.plugins import BasePlugin


class Plugin(BasePlugin):
    def initialize(self, plugin_config):
        root = Path(os.environ.get("LAKE_ROOT", "../data")) / "lake"
        for schema in plugin_config.get("schemas", []):
            (root / schema).mkdir(parents=True, exist_ok=True)
