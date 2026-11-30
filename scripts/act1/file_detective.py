import argparse
import hashlib
from pathlib import Path

parser = argparse.ArgumentParser(description="Inspect files in a folder.")
parser.add_argument("folder", type=Path)
parser.add_argument("action", choices=["hash"])
args = parser.parse_args()

for file_path in sorted(args.folder.iterdir()):
    if file_path.is_file():
        digest = hashlib.md5(file_path.read_bytes()).hexdigest()
        print(f"{file_path.name} {digest}")
