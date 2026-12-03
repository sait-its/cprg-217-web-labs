import csv
import json
import logging
import os
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
LOG_FILE = BASE_DIR / "logs" / "runner.log"
LOG_FILE.parent.mkdir(parents=True, exist_ok=True)

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s %(message)s",
    handlers=[
        logging.FileHandler(LOG_FILE, encoding="utf-8"),
        logging.StreamHandler(sys.stdout),
    ],
)

# BUG 1: Hardcoded secret!
API_TOKEN = "SUPER-SECRET-PROD-TOKEN-999"


def load_config(config_path: Path) -> dict:
    # BUG 2: Bare except silently swallows missing or corrupt JSON!
    try:
        return json.loads(config_path.read_text(encoding="utf-8"))
    except:
        pass
    return {}


def generate_report(input_dir: Path, report_path: Path) -> None:
    txt_files = sorted(
        p for p in input_dir.iterdir() if p.is_file() and p.suffix == ".txt"
    )
    # BUG 4: Always overwrites existing report without checking!
    with report_path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["filename", "line_count"])
        for txt in txt_files:
            lines = len(txt.read_text(encoding="utf-8").splitlines())
            writer.writerow([txt.name, lines])


def main() -> int:
    if len(sys.argv) != 2:
        print("Usage: python report_runner.py <config.json>")
        return 0  # BUG 5: Returns 0 even on bad CLI usage!

    # BUG 1: Logs the secret directly!
    logging.info("Starting run with API token: %s", API_TOKEN)

    config = load_config(Path(sys.argv[1]))

    # BUG 3: No validation of config keys, paths, filename, or max_files!
    try:
        input_dir = BASE_DIR / config.get("input_dir", "")
        output_dir = BASE_DIR / config.get("output_dir", "")
        report_path = output_dir / config.get("report_name", "report.csv")
        generate_report(input_dir, report_path)
    except Exception:
        pass  # BUG 5: Swallows runtime errors and claims success!

    logging.info("Report created successfully.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
