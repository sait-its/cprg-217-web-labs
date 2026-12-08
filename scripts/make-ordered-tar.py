#!/usr/bin/env python3
"""Create a deterministic tar archive of a rootfs ordered by boot/warm/cold tier for mkfs.erofs --tar=f --sort=none."""
import os
import stat
import sys
import tarfile

BOOT_PREFIXES = (
    "usr/local/sbin/kw-init",
    "etc/",
    "bin",
    "sbin",
    "lib",
    "usr/lib/kw-",
    "usr/lib/aarch64-linux-gnu/ld-linux",
    "usr/lib/aarch64-linux-gnu/libc.so",
    "usr/lib/aarch64-linux-gnu/libtinfo.so",
    "usr/lib/aarch64-linux-gnu/libreadline.so",
    "usr/lib/aarch64-linux-gnu/libpcre2",
    "usr/lib/aarch64-linux-gnu/libselinux.so",
    "usr/lib/aarch64-linux-gnu/libacl.so",
    "usr/lib/aarch64-linux-gnu/libattr.so",
    "usr/lib/aarch64-linux-gnu/libcap.so",
    "usr/lib/aarch64-linux-gnu/libmount.so",
    "usr/lib/aarch64-linux-gnu/libblkid.so",
    "usr/lib/aarch64-linux-gnu/libsmartcols.so",
    "usr/lib/aarch64-linux-gnu/libpam",
    "usr/bin/bash",
    "usr/bin/sh",
    "usr/bin/dash",
    "usr/bin/ls",
    "usr/bin/mkdir",
    "usr/bin/cat",
    "usr/bin/sed",
    "usr/bin/grep",
    "usr/bin/mount",
    "usr/bin/mountpoint",
    "usr/bin/hostname",
    "usr/bin/dircolors",
    "usr/bin/id",
    "usr/bin/env",
    "usr/bin/clear",
    "usr/bin/tput",
    "home/student/",
    "usr/share/cprg217/",
)

WARM_PREFIXES = (
    "usr/local/bin/python",
    "usr/bin/python",
    "usr/local/lib/libpython",
    "usr/local/lib/python",
    "usr/bin/vim",
    "usr/bin/nano",
    "usr/sbin/cron",
    "usr/bin/crontab",
    "usr/bin/tree",
    "usr/bin/lscpu",
    "usr/bin/free",
    "usr/bin/df",
    "usr/bin/ps",
    "usr/bin/top",
    "usr/bin/chmod",
    "usr/bin/cp",
    "usr/bin/rm",
    "usr/bin/mv",
    "usr/bin/wc",
    "usr/bin/sort",
    "usr/bin/head",
    "usr/bin/tail",
    "usr/bin/cut",
    "usr/bin/tr",
    "usr/bin/find",
    "usr/bin/date",
    "usr/lib/aarch64-linux-gnu/",
    "usr/share/nano/",
    "usr/share/terminfo/",
    "usr/share/vim/vim91/defaults.vim",
    "usr/share/vim/vim91/filetype.vim",
    "usr/share/vim/vim91/scripts.vim",
    "usr/share/vim/vim91/syntax/syntax.vim",
    "usr/share/vim/vim91/syntax/synload.vim",
    "usr/share/vim/vim91/syntax/syncolor.vim",
    "usr/share/vim/vim91/syntax/python.vim",
    "usr/share/vim/vim91/syntax/sh.vim",
    "usr/share/vim/vim91/syntax/json.vim",
    "usr/share/vim/vim91/colors/",
    "var/spool/cron/",
)


def classify(rel: str) -> int:
    for p in BOOT_PREFIXES:
        if rel == p.rstrip("/") or rel.startswith(p):
            return 0
    for p in WARM_PREFIXES:
        if rel == p.rstrip("/") or rel.startswith(p):
            return 1
    return 2


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(f"Usage: {sys.argv[0]} ROOTFS_DIR OUT_TAR")
    root = os.path.abspath(sys.argv[1])
    out_tar = sys.argv[2]

    dirs = []
    entries = []
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        dirnames.sort()
        filenames.sort()
        rel_dir = os.path.relpath(dirpath, root)
        if rel_dir != ".":
            dirs.append(rel_dir)
        # Note: symlinked directories appear in dirnames when followlinks=False
        for name in dirnames:
            full = os.path.join(dirpath, name)
            if os.path.islink(full):
                rel = os.path.relpath(full, root)
                entries.append((classify(rel), rel))
        for name in filenames:
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, root)
            entries.append((classify(rel), rel))

    entries.sort(key=lambda x: (x[0], x[1]))

    seen_inodes: dict[tuple[int, int], str] = {}
    tier_bytes = [0, 0, 0]

    with tarfile.open(out_tar, "w", format=tarfile.PAX_FORMAT) as tf:
        # Emit all directories first (metadata stays compact at the front)
        for rel in sorted(dirs):
            full = os.path.join(root, rel)
            if os.path.islink(full):
                continue
            ti = tf.gettarinfo(full, arcname=rel)
            ti.uname = ""
            ti.gname = ""
            tf.addfile(ti)

        # Emit files/symlinks in boot -> warm -> cold order
        for tier, rel in entries:
            full = os.path.join(root, rel)
            st = os.lstat(full)
            ti = tf.gettarinfo(full, arcname=rel)
            ti.uname = ""
            ti.gname = ""
            if stat.S_ISREG(st.st_mode):
                key = (st.st_dev, st.st_ino)
                if st.st_nlink > 1 and key in seen_inodes:
                    ti.type = tarfile.LNKTYPE
                    ti.linkname = seen_inodes[key]
                    ti.size = 0
                    tf.addfile(ti)
                else:
                    if st.st_nlink > 1:
                        seen_inodes[key] = rel
                    tier_bytes[tier] += st.st_size
                    with open(full, "rb") as f:
                        tf.addfile(ti, f)
            else:
                tf.addfile(ti)

    print(
        f"Ordered tar written: boot={tier_bytes[0] / 1048576:.1f} MiB, "
        f"warm={tier_bytes[1] / 1048576:.1f} MiB, "
        f"cold={tier_bytes[2] / 1048576:.1f} MiB (uncompressed)"
    )


if __name__ == "__main__":
    main()
