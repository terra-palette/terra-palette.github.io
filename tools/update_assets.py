"""Incremental local importer. A write to the collection requires --apply or menu confirmation."""
import argparse
import base64
import copy
from datetime import datetime, timezone
import json
from pathlib import Path
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory

from PIL import Image, ImageOps, __version__ as pillow_version, features

from asset_sources import find_image, local_source, online
from asset_store import (DB, INDEX, PRIVATE, atomic, digest, encode, locked, publish,
                         read, recover, require, restore, safe, target)
from preview import ROOT, validate_catalog

LIMIT = {"art": 720, "faces": 128}
BUILDER = Path(__file__).with_name("build_palettes.cjs")


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def image_path(key):
    return "local-assets/" + key + ".webp"


def entries(data):
    for op in data["operators"]:
        yield "faces/" + op["id"], op
        for skin in op["skins"]:
            yield "art/" + skin["key"], skin


def read_image(path, *, webp=False):
    with Image.open(path, formats=["WEBP"] if webp else ["WEBP", "PNG", "JPEG"]) as im:
        require(im.width*im.height <= 40_000_000 and not getattr(im, "is_animated", False),
                f"图片过大或为动画 {path.name}")
        can_copy = im.format == "WEBP" and im.getexif().get(274, 1) == 1
        image = ImageOps.exif_transpose(im).convert("RGBA")
        require(image.getchannel("A").getextrema()[1] >= 150, f"无有效像素 {path.name}")
        return image, can_copy


def decode(path, *, webp=False):
    return read_image(path, webp=webp)[0]


def convert(path, output, key):
    image, can_copy = read_image(path)
    limit = LIMIT[key.split("/")[0]]
    if can_copy and max(image.size) <= limit:
        # Preserve an already sized preview byte for byte, including any embedded credit.
        shutil.copyfile(path, output)
    else:
        if key.startswith("art/"):
            image = image.crop(image.getchannel("A").getbbox())
        image.thumbnail((limit, limit), Image.Resampling.LANCZOS)
        image.save(output, "WEBP", quality=92, method=5, exact=True)
    require(max(decode(output, webp=True).size) <= limit, "输出尺寸错误")


def node_path():
    node = shutil.which("node")
    hint = ROOT / ".venv/node-path.txt"
    if not node and hint.is_file():
        candidate = Path(hint.read_text(encoding="utf-8-sig").strip())
        if candidate.is_absolute() and candidate.name in ("node.exe", "node") and candidate.is_file():
            node = str(candidate)
    require(node, "取色需要 Node.js，请安装后重试或参阅 guide/UPDATES.md")
    return node


def generate(queue, rows, log):
    if not queue:
        return
    node = node_path()
    items = list(queue.items())
    for start in range(0, len(items), 32):
        batch = items[start:start+32]
        samples = []
        for key, path in batch:
            image = decode(path, webp=True)
            image.thumbnail((144, 144), Image.Resampling.LANCZOS)
            samples.append(dict(width=image.width, height=image.height,
                                rgba=base64.b64encode(image.tobytes()).decode("ascii")))
        result = subprocess.run([node, str(BUILDER)], input=encode(samples),
                                capture_output=True, timeout=120)
        require(result.returncode == 0, "取色失败，原配色保留 " + result.stderr.decode(errors="replace")[:300])
        for (key, _), value in zip(batch, json.loads(result.stdout), strict=True):
            if value["count"] < 5:
                log(f"{key} 仅 {value['count']} 个代表色，按面积拆分权重补足五格")
            rows[key]["p"] = value["p"]
            rows[key]["accents"] = value["accents"]
        log(f"已取色 {start+len(batch)} / {len(items)}")


def scan(root, catalog, index, expected):
    """Use the last validated output hash as a fast path, never as a source image hash."""
    health = {}
    for key, _ in entries(catalog):
        name = image_path(key)
        path = target(root, name)
        checksum = expected[name] = digest(path)
        stored = index.get(key, {}).get("sha256")
        if not checksum:
            health[key] = "缺失"
        elif stored != checksum:
            try:
                decode(path, webp=True)
            except (OSError, ValueError, Image.DecompressionBombError):
                health[key] = "损坏"
            else:
                if stored:
                    health[key] = "哈希不符"
    return health


def merge(current, incoming, log, *, full_tables=False):
    merged = copy.deepcopy(current)
    if not incoming:
        return merged, 0, 0
    existing = {o["id"]: o for o in merged["operators"]}
    owners = {v["key"]: o["id"] for o in existing.values() for v in o["skins"]}
    missing = set(dict(entries(current))) - set(dict(entries(incoming)))
    if missing:
        log(f"警告：来源中未列出 {len(missing)} 个本地条目，全部保留")
    modified = new = 0
    for row in incoming["operators"]:
        oid = row["id"]
        if oid not in existing:
            existing[oid] = {k: row[k] for k in ("id", "n", "job", "no", "en")}
            existing[oid]["skins"] = []
            merged["operators"].append(existing[oid])
            new += 1
        op = existing[oid]
        fields = {k: row[k] for k in ("n", "job", "no", "en")}
        modified += any(op[k] != value for k, value in fields.items())
        op.update(fields)
        skins = {v["key"]: v for v in op["skins"]}
        for variant in row["skins"]:
            key = variant["key"]
            require(owners.get(key, oid) == oid, f"版本所属干员冲突 {key}")
            meta = {k: variant[k] for k in ("key", "title", "line", "by", "type", "job") if k in variant}
            if key not in skins:
                op["skins"].append(meta)
            else:
                skin = skins[key]
                before = skin.copy()
                skin.update(meta)
                if full_tables and "job" not in meta:
                    skin.pop("job", None)
                modified += before != skin
    if not current["operators"]:
        merged["featured"] = incoming.get("featured", [])
    validate_catalog(merged, metadata_only=True)
    return merged, new, modified


def plan_images(root, source, native, old, rows, index, health, expected, repair, replace, baseline):
    changes, unknown, absent = {}, {}, []
    for key in rows:
        name = image_path(key)
        if repair and key not in health:
            continue
        if key not in old:
            require(not target(root, name).exists(), f"发现无索引同名文件，已停止以免覆盖 {name}")
            expected[name] = None
        imported = find_image(source, key, native.get(key))
        if not imported:
            if key not in old or key in health:
                absent.append(key)
            continue
        sha = digest(imported)
        if key in old and key not in health:
            previous = index.get(key, {}).get("input")
            if sha == previous or (not previous and sha == expected[name] and not baseline):
                continue
            if not previous and not replace:
                unknown[key] = (imported, sha)
                continue
        changes[key] = (imported, sha)
    return changes, unknown, absent


def update(root, action, source=None, *, apply=False, replace=False, key=None, network=False,
           baseline=False, log=print, confirm=None):
    root = root.resolve()
    with locked(root):
        recover(root)
        if action == "restore":
            if confirm:
                log("预演恢复 " + restore(root, dry_run=True))
                if not confirm():
                    return
            stamp = restore(root, dry_run=not apply)
            log(("已恢复 " if apply else "预演恢复 ") + stamp)
            return
        if action in ("auto-on", "auto-off"):
            flag = safe(root, PRIVATE + "/auto")
            if action == "auto-on":
                if not flag.exists():
                    atomic(flag, b"")
                log("已启用预览启动时的每日版本检查，仅访问两处公开提交记录")
            else:
                flag.unlink(missing_ok=True)
                log("已关闭自动检查")
            return
        with TemporaryDirectory(dir=root / PRIVATE, prefix="stage-") as tmp:
            return process(root, action, Path(tmp), source, apply, replace, key, network, baseline, log, confirm)


def process(root, action, tmp, source, apply, replace, key, network, baseline, log, confirm):
    expected = {name: digest(target(root, name)) for name in (DB, INDEX)}
    current = read(root / DB) if expected[DB] else {"format": "terra-palette-1", "operators": []}
    if expected[DB]:
        validate_catalog(current)
    index = read(root / INDEX) if expected[INDEX] else {}
    old = dict(entries(current))
    log("正在核对本地文件及 SHA-256…")
    health = scan(root, current, index, expected)
    faces = len(current["operators"])
    missing = sum(x == "缺失" for x in health.values())
    log(f"干员 {faces} · 立绘配色 {len(old)-faces} · 可用头像 {faces-sum(k.startswith('faces/') for k in health)}"
        f" · 缺失 {missing} · 损坏或哈希不符 {len(health)-missing}")
    log(f"数据版本 {current.get('version') or '未记录'} · 最近成功更新 {current.get('updatedAt') or '未记录'}")
    for name, reason in list(health.items())[:15]:
        log(f"{reason} {name}")
    if action == "info":
        return health
    require(action in ("update", "import", "repair", "check", "rebuild"), "操作无效")
    require(not network or action == "check", "在线功能仅支持检查")
    require(not baseline or (action in ("update", "import") and not replace), "基准登记不能和替换同时使用")
    require(key is None or action == "rebuild", "指定 key 仅用于重新取色")
    repair = action == "repair"
    if repair and not health:
        require(old, "本地色库为空，请先导入清单与素材")
        log("所有已登记图片均正常")
        return
    incoming, native, changes, unknown, absent = None, {}, {}, {}, []
    if network:
        incoming, blobs = online(tmp, log)
    elif action != "rebuild":
        source = (source or root / "asset-import").resolve()
        require(source != root, "请选择单独的导入目录")
        incoming, native = local_source(source)
    merged, new_ops, modified = merge(current, None if repair else incoming, log,
                                      full_tables=network or bool(native))
    rows = dict(entries(merged))
    new_art = len(rows)-len(old)-new_ops
    additions = [(name, row.get("title", row.get("n"))) for name, row in rows.items() if name not in old]
    for name, title in additions[:20]:
        log(f"新增 {title}  {name}")
    if len(additions) > 20:
        log(f"另有 {len(additions)-20} 项新增")
    if incoming:
        log(f"来源版本 {incoming.get('version') or '未记录'}")
    if network:
        cache = safe(root, PRIVATE + "/blobs.json")
        prior = read(cache) if cache.exists() else {}
        changed = {k for k in old if k in prior and k in blobs and prior[k] != blobs[k]}
        for name in sorted(changed)[:20]:
            log(f"上游图片变动 {name}")
        log(f"新增干员 {new_ops} · 新增立绘 {new_art} · 资料修改 {modified} · 上游图片变化 {len(changed)}"
            + ("（相对上次检查）" if prior else "（首次建立上游目录基准）"))
        log(f"预计需准备图片 {len((set(rows)-set(old)) | changed | set(health))} 张 · 自动下载图片 0 张")
        log("版本检查只比较公开元数据。请将有权使用的图片与数据表放在导入目录。")
        atomic(cache, encode(blobs))
        return
    queue = {}
    if action == "rebuild":
        queue = {k: root / image_path(k) for k in old if k.startswith("art/") and
                 (key is None or k == "art/" + key)}
        require(queue, "未找到可重新取色的版本")
        require(not health, "请先修复缺失、损坏或校验不符的素材")
    else:
        changes, unknown, absent = plan_images(root, source, native, old, rows, index, health,
                                               expected, repair, replace, baseline)
    stats = dict(operators=new_ops, skins=new_art, metadata=modified, files=len(changes)+len(queue),
                 unresolved=len(absent), unconfirmed=len(unknown))
    log(f"新增干员 {new_ops} · 新增立绘 {new_art} · 资料修改 {modified} · 图片替换或修复 "
        f"{len(changes.keys() & old.keys())} · 预计处理图片 {stats['files']} · 下载 0")
    if unknown:
        log(f"{len(unknown)} 张已有图片缺少可比的原图哈希，默认保留。可登记基准或明确选择替换。")
    if absent:
        log(f"来源缺 {len(absent)} 张所需图片，例如 " + ", ".join(absent[:5]))
    if action == "check":
        return stats
    require(not absent, "缺少所需图片，未写入。请补齐后重试")
    require(rows, "本地色库为空，需要提供含版本的清单和图片")
    if baseline:
        require(not (changes or modified or health), "基准登记只接受已核对且无待更新项的来源")
        for src, sha in unknown.values():
            decode(src)
            require(digest(src) == sha, f"基准文件发生变化 {src.name}")
        log(f"登记 {len(unknown)} 张原图哈希，不改动预览图及配色")
    files = {}
    supplied = dict(entries(incoming)) if incoming else {}
    for i, (name, (src, checksum)) in enumerate(changes.items(), 1):
        rel = image_path(name)
        staged = tmp / rel
        staged.parent.mkdir(parents=True, exist_ok=True)
        convert(src, staged, name)
        require(digest(src) == checksum, f"来源在处理期间发生变化 {name}")
        files[rel] = staged
        restored_preview = (repair and src.suffix.lower() == ".webp" and digest(staged) == checksum
                            and supplied.get(name, {}).get("p") == rows[name].get("p"))
        if (name.startswith("art/") and not restored_preview
                and digest(staged) != index.get(name, {}).get("sha256")):
            queue[name] = staged
        if i % 50 == 0 or i == len(changes):
            log(f"图片校验 {i} / {len(changes)}")
    generate(queue, rows, log)
    validate_catalog(merged)
    if baseline:
        changes = unknown
    version = (incoming or {}).get("version", "")
    require(isinstance(version, str), "版本字段无效")
    if (not repair and not baseline and version and not unknown and incoming
            and (changes or merged != current or current.get("version"))
            and set(old).issubset(supplied)):
        merged["version"] = version
    elif not repair and not baseline and incoming and (modified or changes):
        merged.pop("version", None)
    if not changes and merged == current:
        log("无须更新，色库和预览文件保持原样")
        return stats
    for name, row in rows.items():
        rel = image_path(name)
        record = index.setdefault(name, {})
        if name in changes:
            src, sha = changes[name]
            record.update(input=sha, source=src.relative_to(source).as_posix(),
                          sourceVersion=version, by=row.get("by", ""))
        record["sha256"] = digest(files[rel]) if rel in files else expected[rel]
        if name.startswith("art/"):
            record["by"] = row.get("by", "")
    if not baseline:
        merged["updatedAt"] = now()
        files[DB] = tmp / DB
        files[DB].write_bytes(encode(merged))
        validate_catalog(read(files[DB]))
    files[INDEX] = tmp / "index.json"
    files[INDEX].write_bytes(encode(index))
    if not apply:
        log("预演完成，未写入色库、图片或索引")
        return stats
    if confirm and not confirm():
        log("已取消，未写入色库、图片或索引")
        return stats
    require(all(digest(target(root, name)) == value for name, value in expected.items()),
            "操作期间本地文件发生变化，请重新检查")
    folder = publish(root, files, expected)
    log(f"更新成功。备份位于 {folder}。请重新启动本地预览。")
    return stats

def run(action, **options):
    def log(message):
        print(message, flush=True)
        with safe(ROOT, PRIVATE + "/updates.log").open("a", encoding="utf-8") as handle:
            handle.write(f"{now()} {message}\n")
    safe(ROOT, PRIVATE).mkdir(exist_ok=True)
    try:
        log(f"开始 {action}")
        update(ROOT, action, log=log, **options)
        return 0
    except (OSError, ValueError, RuntimeError, KeyError, IndexError, TypeError, AttributeError,
            OverflowError, subprocess.SubprocessError, Image.DecompressionBombError) as exc:
        log(f"操作未完成，请检查目录、文件格式和备份。{exc}")
        return 1


def menu():
    while True:
        enabled = (ROOT / PRIVATE / "auto").is_file()
        print("\n泰拉拾色  /  本地素材管理\n"
              "1  检查更新（在线元数据或本地目录）\n2  增量更新（asset-import 目录）\n"
              "3  从指定本地目录导入\n4  检查并修复缺图或损坏图片\n5  重新计算配色\n"
              "6  数据库信息和完整性检查\n7  恢复上一次备份\n"
              f"8  每日启动检查（当前{'开启' if enabled else '关闭'}）\n0  退出")
        choice = input("请选择 > ").strip()
        if choice == "0":
            return 0
        if choice == "8":
            if enabled or input("将联网读取两处 GitHub 公开提交，输入 Y 开启 > ").lower() == "y":
                run("auto-off" if enabled else "auto-on")
            continue
        if choice not in ("1", "2", "3", "4", "5", "6", "7"):
            print("请输入菜单中的数字")
            continue
        action = ("check", "update", "import", "repair", "rebuild", "info", "restore")[int(choice)-1]
        options = {}
        if choice == "1" and input("回车联网只读检查，输入 L 检查本地目录 > ").lower() != "l":
            run("check", network=True)
            continue
        if choice in ("1", "3", "4"):
            path = input("粘贴来源文件夹路径，回车使用 asset-import > ").strip().strip('"')
            if path:
                options["source"] = Path(path)
        if choice == "5":
            options["key"] = input("输入立绘 key，留空重算全部（可能耗时较长） > ").strip() or None
        if choice in ("2", "3"):
            mode = input("无原图基准时回车保留现有图片，B 登记同版原图，R 允许替换同名图片 > ").lower()
            options.update(replace=mode == "r", baseline=mode == "b")
        if choice in ("1", "6"):
            run(action, **options)
            continue
        def confirm():
            return input("确认有权使用来源且已关闭预览，输入 YES 按上方预演执行，其他键取消 > ") == "YES"
        run(action, apply=True, confirm=confirm, **options)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check-deps", action="store_true", help="仅检查 Pillow 版本和 WebP 支持")
    parser.add_argument("action", nargs="?", default="menu",
                        choices=("check", "update", "import", "repair", "rebuild", "info", "restore",
                                 "auto-on", "auto-off", "menu"))
    parser.add_argument("--source", type=Path, help="导入文件夹，默认 asset-import")
    parser.add_argument("--online", action="store_true", dest="network", help="只读检查上游元数据")
    parser.add_argument("--key", help="仅重新计算指定版本")
    parser.add_argument("--replace-existing", action="store_true", dest="replace", help="允许替换无原图基准的旧图片")
    parser.add_argument("--baseline", action="store_true", help="登记同版原图哈希，不重压缩图片")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--apply", action="store_true", help="实际写入，默认预演")
    mode.add_argument("--dry-run", action="store_true", help="模拟导入、修复、取色或恢复")
    args = vars(parser.parse_args())
    pins = (ROOT / "requirements.txt").read_text(encoding="utf-8-sig").splitlines()
    if f"Pillow=={pillow_version}" not in pins or not features.check("webp"):
        parser.error("请用 Update-Assets.cmd 安装 requirements.txt 指定且支持 WebP 的 Pillow。")
    if args.pop("check_deps"):
        return 0
    action = args.pop("action")
    dry = args.pop("dry_run")
    if dry and action in ("auto-on", "auto-off", "menu"):
        parser.error("此操作不支持 --dry-run")
    return menu() if action == "menu" else run(action, **args)


if __name__ == "__main__":
    try:
        sys.exit(main())
    except (KeyboardInterrupt, EOFError):
        sys.exit("操作已取消。")
