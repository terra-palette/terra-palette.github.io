"""File transactions shared by the updater and crash recovery at preview startup."""
from contextlib import contextmanager
from datetime import datetime, timezone
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
from tempfile import NamedTemporaryFile
import uuid

PRIVATE = ".terra-updates"
INDEX = PRIVATE + "/state.json"
DB = "Terra-Palette-local.json"
JOURNAL = PRIVATE + "/transaction.json"
KEY = re.compile(r"[A-Za-z0-9_-]{1,96}")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique(pairs):
    result = {}
    for name, value in pairs:
        require(name not in result, f"JSON 键重复 {name}")
        result[name] = value
    return result


def read(path):
    return json.loads(path.read_text(encoding="utf-8-sig"), object_pairs_hook=unique)


def encode(data):
    return json.dumps(data, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode()


def digest(path):
    if not path.exists():
        return None
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def safe(root, rel):
    path = root / rel
    require(path.resolve() == path.absolute() and root in path.parents, f"拒绝链接或越界路径 {rel}")
    return path


def target(root, name):
    require(name in (DB, INDEX) or re.fullmatch(r"local-assets/(art|faces)/[a-zA-Z0-9_-]{1,96}\.webp", name),
            f"拒绝未知目标 {name}")
    return safe(root, name)


def atomic(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False, suffix=".tmp") as f:
        tmp = Path(f.name)
        try:
            f.write(payload)
            f.flush()
            os.fsync(f.fileno())
        except BaseException:
            f.close()
            tmp.unlink(missing_ok=True)
            raise
    try:
        os.replace(tmp, path)
    finally:
        tmp.unlink(missing_ok=True)


@contextmanager
def locked(root):
    # OS locks are released even if the terminal is closed or Python is killed.
    directory = safe(root, PRIVATE)
    directory.mkdir(exist_ok=True)
    with safe(root, PRIVATE + "/writer.lock").open("a+b") as f:
        try:
            if os.name == "nt":
                import msvcrt
                f.seek(0)
                msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl
                fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            raise RuntimeError("另一个更新进程正在运行，请稍后重试") from exc
        yield


def backup_files(root, ref):
    require(re.fullmatch(r"\d{8}-\d{6}-[a-f0-9]{12}", ref["id"]), "备份编号无效")
    folder = safe(root, f"{PRIVATE}/backups/{ref['id']}")
    manifest = safe(folder, "manifest.json")
    require(digest(manifest) == ref["sha256"], "备份清单校验失败")
    original = {}
    records = read(manifest)
    for name, hashes in records.items():
        target(root, name)
        before = hashes["before"]
        src = safe(folder, name) if before else None
        if src:
            require(digest(src) == before, f"备份损坏 {name}")
        original[name] = src
    return original, records


def install(path, source, checksum):
    if source is None:
        require(checksum is None, "校验失败")
        path.unlink(missing_ok=True)
    else:
        data = source.read_bytes()
        require(hashlib.sha256(data).hexdigest() == checksum, f"暂存内容变动 {path.name}")
        atomic(path, data)
    require(digest(path) == checksum, f"写入后校验失败 {path.name}")


def recover(root):
    journal = safe(root, JOURNAL)
    if not journal.exists():
        return
    state = read(journal)
    if "pending" not in state:
        return
    original, records = backup_files(root, state["pending"])
    for name in reversed(original):
        path = target(root, name)
        current = digest(path)
        if current == records[name]["before"]:
            continue
        require(current == records[name]["after"], f"中断后文件已被外部修改，请核对备份 {name}")
        install(path, original[name], records[name]["before"])
    atomic(journal, encode({"last": state["last"]}))
    print("已自动恢复中断前的数据。")


def publish(root, files, expected):
    journal = safe(root, JOURNAL)
    previous = read(journal).get("last") if journal.exists() else None
    stamp = datetime.now(timezone.utc).strftime("%Y%m%d-%H%M%S-") + uuid.uuid4().hex[:12]
    folder = safe(root, f"{PRIVATE}/backups/{stamp}")
    folder.mkdir(parents=True, exist_ok=False)
    records = {}
    # The in-memory preview loads the catalog only at startup. Publish it last.
    for name in sorted(files, key=lambda x: x == DB):
        path = target(root, name)
        before = expected[name]
        if before is not None:
            copy = folder / name
            copy.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(path, copy)
            require(digest(copy) == before, f"备份源发生变化 {name}")
        after = digest(files[name]) if files[name] else None
        require(files[name] is None or after, f"暂存文件缺失 {name}")
        records[name] = {"before": before, "after": after}
    manifest = folder / "manifest.json"
    atomic(manifest, encode(records))
    ref = {"id": stamp, "sha256": digest(manifest)}
    backup_files(root, ref)
    atomic(journal, encode({"last": previous, "pending": ref}))
    try:
        for name, hashes in records.items():
            path = target(root, name)
            require(digest(path) == hashes["before"], f"文件已被修改 {name}")
            install(path, files[name], hashes["after"])
        atomic(journal, encode({"last": ref}))
    except BaseException:
        recover(root)
        raise
    return folder


def restore(root, dry_run=False):
    journal = safe(root, JOURNAL)
    last = read(journal).get("last") if journal.exists() else None
    require(last, "没有可恢复的更新备份")
    files, records = backup_files(root, last)
    expected = {name: digest(target(root, name)) for name in files}
    for name, value in expected.items():
        if files[name] is None:
            require(value in (None, records[name]["after"]), f"拒绝移除已另行修改的文件 {name}")
    if not dry_run:
        publish(root, files, expected)
    return last["id"]
