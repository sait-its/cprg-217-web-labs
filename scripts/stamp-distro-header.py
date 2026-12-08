#!/usr/bin/env python3
"""Stamp unkernel's 128/136-byte KWDISTRO header into bytes 0..1023 of an EROFS image."""
import argparse
import os
import struct
import sys


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("image", help="Path to the EROFS image")
    parser.add_argument("--distro", required=True, help="Distro name (max 31 bytes)")
    parser.add_argument("--image-id", required=True, help="Image ID (max 63 bytes)")
    parser.add_argument(
        "--prefetch-mib",
        type=int,
        default=4,
        help="Leading MiB to prefetch eagerly over HTTP (default: 4; images <=16 MiB prefetch whole)",
    )
    parser.add_argument(
        "--background-mib",
        type=int,
        default=0,
        help="Optional warm-set end offset in MiB to fetch in background (default: 0)",
    )
    args = parser.parse_args()

    distro_b = args.distro.strip().encode("utf-8")
    image_b = args.image_id.strip().encode("utf-8")
    if len(distro_b) > 31 or len(image_b) > 63:
        sys.exit(
            f"KWDISTRO error: distro ({len(distro_b)}B) or image-id ({len(image_b)}B) too long"
        )

    size = os.path.getsize(args.image)
    if size <= 16 * 1024 * 1024:
        prefetch = size
        background = 0
    else:
        prefetch = min(size, max(0, args.prefetch_mib) * 1024 * 1024)
        background = min(size, max(0, args.background_mib) * 1024 * 1024)
        if background <= prefetch:
            background = 0

    hlen = 136 if background else 128
    head = struct.pack(
        "<8sIIQQ32s64s", b"KWDISTRO", 1, hlen, size, prefetch, distro_b, image_b
    )
    if background:
        head += struct.pack("<Q", background)

    with open(args.image, "r+b") as f:
        leading = f.read(1024)
        if len(leading) < 1024 or leading.strip(b"\0"):
            sys.exit(f"KWDISTRO error: {args.image}: first 1024 bytes are not zeroed")
        f.seek(0)
        f.write(head)

    print(
        f"Stamped KWDISTRO v1 ({hlen}B): distro={args.distro.strip()} "
        f"image={args.image_id.strip()} size={size} prefetch={prefetch} background={background}"
    )


if __name__ == "__main__":
    main()
