#!/usr/bin/env python3
"""Find the next daily build tag from Docker Hub's paginated tag list."""
import json
import os
import re
import sys
from urllib.parse import urlparse
from urllib.request import Request, urlopen


def next_tag(day):
    if not re.fullmatch(r"[0-9]{8}", day):
        raise ValueError("Date must have the form YYYYMMDD")
    url = "https://hub.docker.com/v2/namespaces/hongsait/repositories/cprg-217-web-labs/tags?page_size=100"
    pattern = re.compile(rf"{day}\.([0-9]+)\Z")
    highest = 0
    seen = set()
    while url:
        parsed = urlparse(url)
        if parsed.scheme != "https" or parsed.netloc != "hub.docker.com" or url in seen:
            raise ValueError("Docker Hub returned an invalid pagination URL")
        seen.add(url)
        headers = {"Accept": "application/json"}
        if token := os.environ.get("DOCKER_HUB_TOKEN"):
            headers["Authorization"] = f"Bearer {token}"
        with urlopen(Request(url, headers=headers), timeout=30) as response:
            page = json.load(response)
        if not isinstance(page.get("results"), list) or "next" not in page:
            raise ValueError("Docker Hub returned an invalid tag listing")
        for item in page["results"]:
            match = pattern.fullmatch(item["name"])
            if match:
                highest = max(highest, int(match.group(1)))
        url = page["next"]
    return f"{day}.{highest + 1}"


if __name__ == "__main__":
    try:
        print(next_tag(sys.argv[1]))
    except (Exception, IndexError) as error:
        print(f"Could not determine the next Docker Hub tag: {error}", file=sys.stderr)
        sys.exit(1)
