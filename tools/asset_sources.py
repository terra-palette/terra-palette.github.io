"""Read-only metadata adapters. Game images are accepted only from a local directory."""
from http.client import HTTPException
from pathlib import Path
import re
from tempfile import TemporaryDirectory
import time
from urllib.request import Request, urlopen

from asset_store import PRIVATE, atomic, encode, locked, read, require, safe
from preview import validate_catalog

DATA = "Kengxxiao/ArknightsGameData"
RESOURCE = "yuanyan3060/ArknightsGameResource"
EXCEL = "zh_CN/gamedata/excel"
JOBS = dict(WARRIOR="近卫", CASTER="术师", SNIPER="狙击", SPECIAL="特种",
            SUPPORT="辅助", TANK="重装", PIONEER="先锋", MEDIC="医疗")
TABLES = ("character_table.json", "skin_table.json", "char_patch_table.json")


def parse_tables(folder):
    characters = read(folder / TABLES[0])
    skins = read(folder / TABLES[1])["charSkins"]
    patch = folder / TABLES[2]
    forms = read(patch)["patchChars"] if patch.exists() else {}
    rows, names = {}, {}
    for key, char in characters.items():
        if not key.startswith("char_") or char["isNotObtainable"]:
            continue
        job = JOBS[char["profession"]]
        rows[key] = dict(id=key, n=char["name"], en=char["appellation"],
                         no=char["displayNumber"], job=job, skins=[])
        names["faces/" + key] = f"avatar/{key}.png"
    for sid, skin in skins.items():
        owner = skin["charId"]
        if owner not in rows:
            continue
        require(skin["skinId"] == sid, f"skinId 不一致 {sid}")
        op = rows[owner]
        form = skin.get("tmplId") or owner
        job = None
        if form != owner:
            require(form in forms, f"{sid} 缺职业数据，请提供 char_patch_table.json")
            job = JOBS[forms[form]["profession"]]
        display = skin["displaySkin"]
        art = skin["portraitId"]
        require(art.startswith(form + "_") and skin["illustId"] == "illust_" + art,
                f"未知立绘规则 {sid}")
        suffix = art[len(form)+1:]
        title = display.get("skinName")
        kind = "时装"
        if not title:
            title = {"1": "初始", "1+": "精英一", "2": "精英二"}.get(suffix, suffix)
            kind = "初始" if suffix == "1" else "精英" if title.startswith("精英") else "特殊"
        if job:
            title = f"{job} · {title}"
        for special in (False, True):
            if special:
                if not skin.get("spIllustId"):
                    continue
                require(skin["spIllustId"] == "sp_illust_" + art, f"未知特别版规则 {sid}")
            stem = art + ("_sp" if special else "")
            key = stem.replace("#", "-").replace("+", "plus")
            artists = display.get("drawerList") or []
            require(isinstance(artists, list), f"未知署名格式 {sid}")
            entry = dict(key=key, title=title + (" · 特别版" if special else ""),
                         line=display.get("skinGroupName") or "", type=kind, by="、".join(artists))
            if job:
                entry["job"] = job
            op["skins"].append(entry)
            names["art/" + key] = f"skin/{stem}b.png"
    catalog = {"format": "terra-palette-1", "operators": list(rows.values())}
    version = folder / "data_version.txt"
    if version.is_file():
        catalog["version"] = " · ".join(version.read_text(encoding="utf-8-sig").strip().splitlines())
    validate_catalog(catalog, metadata_only=True)
    return catalog, names


def local_source(source):
    require(source.is_dir(), f"找不到导入目录 {source}")
    manifests = [source / f for f in ("Terra-Palette-local.json", "catalog.json") if (source / f).is_file()]
    tables = [p for p in (source / EXCEL, source / "gamedata/excel", source)
              if any((p / f).exists() for f in TABLES)]
    require(len(manifests) + len(tables) <= 1, "来源含多份清单，请指定单一目录")
    if tables:
        return parse_tables(tables[0])
    if manifests:
        data = read(manifests[0])
        validate_catalog(data, metadata_only=True)
        return data, {}
    require(any((source / sub).is_dir() for sub in ("art", "faces", "local-assets", "skin", "avatar")),
            "未找到清单、数据表或图片目录")
    return None, {}


def find_image(source, key, native):
    options = [base / (key + ext) for base in (source, source / "local-assets")
               for ext in (".webp", ".png", ".jpg", ".jpeg")]
    if native:
        options.append(source / native)
    found = [p for p in options if p.is_file()]
    require(len(found) < 2, f"同一 ID 对应多张来源图 {key}")
    if found:
        require(found[0].resolve() == found[0].absolute(), f"拒绝图片链接 {key}")
        return found[0]


def fetch(url, dest):
    """Only fixed public GitHub metadata endpoints are used. No user files or credentials."""
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={"User-Agent": "Terra-Palette-check"}), timeout=15) as r:
                limit = 32 * 1024 * 1024
                length = r.headers.get("Content-Length")
                data = r.read(limit+1)
                if not data or len(data) > limit or (length and len(data) != int(length)):
                    raise OSError("元数据传输中断或超过限制")
                dest.write_bytes(data)
                return
        except (OSError, HTTPException) as exc:
            if attempt == 2:
                raise RuntimeError(f"在线检查失败，未修改色库。可改用本地目录。{exc}") from exc
            time.sleep(1 + attempt)


def heads(folder):
    result = {}
    for repo in (DATA, RESOURCE):
        file = folder / "head.json"
        fetch(f"https://api.github.com/repos/{repo}/commits?per_page=1", file)
        record = read(file)[0]
        sha = record["sha"]
        require(re.fullmatch("[0-9a-f]{40}", sha), "上游提交标识无效")
        result[repo] = {"sha": sha, "date": record["commit"]["committer"]["date"]}
    return result


def describe(revisions):
    return " / ".join(f"{repo.split('/')[-1]} {v['sha'][:12]} ({v['date']})"
                      for repo, v in revisions.items())


def online(folder, log=print):
    revisions = heads(folder)
    log("上游提交 " + describe(revisions))
    commit = revisions[DATA]["sha"]
    for name in (*TABLES, "data_version.txt"):
        fetch(f"https://raw.githubusercontent.com/{DATA}/{commit}/{EXCEL}/{name}", folder / name)
    data, names = parse_tables(folder)
    commit = revisions[RESOURCE]["sha"]
    fetch(f"https://raw.githubusercontent.com/{RESOURCE}/{commit}/version", folder / "version")
    fetch(f"https://api.github.com/repos/{RESOURCE}/git/trees/{commit}?recursive=1", folder / "tree")
    tree = read(folder / "tree")
    require(tree["truncated"] is False, "上游目录列表不完整")
    blobs = {x["path"]: x["sha"] for x in tree["tree"] if x["type"] == "blob"}
    mapped = {key: blobs[path] for key, path in names.items() if path in blobs}
    require(mapped, "上游图片目录结构已变更")
    version = (folder / "version").read_text(encoding="utf-8").strip()
    log(f"上游素材版本 {version} · 未在目录中找到 {len(names)-len(mapped)}")
    return data, mapped


def auto_check(root):
    """Opt-in startup hint. Count attempts, including timeouts, towards the 24-hour limit."""
    try:
        with locked(root):
            flag = safe(root, PRIVATE + "/auto")
            if not flag.exists():
                return
            last = flag.read_text(encoding="ascii")
            now = time.time()
            if last and now - float(last) < 86400:
                return
            atomic(flag, str(now).encode())
        with TemporaryDirectory(dir=root / PRIVATE) as tmp:
            current = heads(Path(tmp))
        cache = safe(root, PRIVATE + "/heads.json")
        previous = read(cache) if cache.exists() else None
        message = "首次检查" if not previous else "上游有变化" if previous != current else "上游提交未变"
        atomic(cache, encode(current))
        print(message, describe(current), " · 详情请运行 Update-Assets.cmd", flush=True)
    except Exception as exc:
        print("可选版本检查未完成", exc, flush=True)
