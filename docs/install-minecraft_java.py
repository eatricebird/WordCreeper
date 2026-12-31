r"""install-minecraft.py — 安装 Minecraft Java 版游戏文件（只下载安装，不启动）。

用法:
    python -I install-minecraft.py [--version 26.4.1] [--dir D:\minecraft]

- 不带 --version 时自动安装最新正式版（从版本清单读取）
- 默认安装到脚本所在目录旁的 minecraft 文件夹
- 仅依赖 Python 3.8+ 标准库，无需 pip install
- 国内网络适配: Mojang 原地址优先, 失败自动切换 BMCLAPI 镜像, 全程 SHA1 校验
- 可重复运行: 已校验通过的文件自动跳过（断点续传效果）
"""
import argparse
import hashlib
import json
import os
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

BMCL = "https://bmclapi2.bangbang93.com"
UA = {"User-Agent": "MinecraftInstaller/1.0"}
VER = None  # set in main()

# 原地址前缀 -> BMCLAPI 镜像前缀（libraries/assets 等被墙, meta 部分可用可不用）
SUBS = [
    ("https://piston-meta.mojang.com/", BMCL + "/mc/"),
    ("https://launchermeta.mojang.com/", BMCL + "/mc/"),
    ("https://libraries.minecraft.net/", BMCL + "/maven/"),
    ("https://resources.download.minecraft.net/", BMCL + "/assets/"),
]


def sha1_file(p):
    h = hashlib.sha1()
    with open(p, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def dl(url, dest, sha1=None, retries=2, timeout=30):
    """下载 url 到 dest; 失败则依次尝试镜像替换地址; 全部失败抛异常。"""
    dest = os.path.abspath(dest)
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if sha1 and os.path.exists(dest) and sha1_file(dest) == sha1:
        return "cached"
    candidates = [url]
    for old, new in SUBS:
        if url.startswith(old):
            candidates.append(new + url[len(old):])
    if url.startswith("https://piston-data.mojang.com/"):
        candidates.append(BMCL + "/version/" + VER + "/client")
    last_err = None
    for u in candidates:
        for _ in range(retries + 1):
            try:
                req = urllib.request.Request(u, headers=UA)
                with urllib.request.urlopen(req, timeout=timeout) as r, \
                        open(dest, "wb") as f:
                    while True:
                        chunk = r.read(1 << 20)
                        if not chunk:
                            break
                        f.write(chunk)
                if sha1:
                    got = sha1_file(dest)
                    if got != sha1:
                        os.remove(dest)
                        raise ValueError(f"sha1 mismatch {got}")
                return u
            except Exception as e:
                last_err = e
    raise RuntimeError(f"all candidates failed for {url}: {last_err}")


def lib_allowed(rules):
    """按 rules 过滤出适用于 Windows 的库。"""
    if not rules:
        return True
    action = "disallow"
    for r in rules:
        os_rule = r.get("os", {})
        name = os_rule.get("name")
        if name is None or name == "windows":
            action = r.get("action", "disallow")
    return action == "allow"


def fetch_batch(tasks, label, workers):
    fail = []
    done = [0]
    with ThreadPoolExecutor(max_workers=workers) as ex:
        futs = {ex.submit(dl, u, p, s): p for u, p, s in tasks}
        for f in as_completed(futs):
            done[0] += 1
            if done[0] % 25 == 0:
                print(f"{label} {done[0]}/{len(tasks)}", flush=True)
            try:
                f.result()
            except Exception as e:
                fail.append((futs[f], str(e)))
    for p, e in fail[:10]:
        print(f"{label.upper()} FAIL: {p}: {e}", flush=True)
    if fail:
        print(f"{label} FAILURES: {len(fail)}", flush=True)
        sys.exit(1)
    print(f"{label} OK ({len(tasks)} files)", flush=True)


def resolve_latest():
    """返回最新正式版版本号。"""
    for url in ("https://piston-meta.mojang.com/mc/game/version_manifest_v2.json",
                BMCL + "/mc/game/version_manifest_v2.json"):
        try:
            req = urllib.request.Request(url, headers=UA)
            with urllib.request.urlopen(req, timeout=30) as r:
                return json.load(r)["latest"]["release"]
        except Exception:
            continue
    print("FAILED: cannot fetch version manifest", flush=True)
    sys.exit(1)


def main():
    global VER
    ap = argparse.ArgumentParser(description="Install Minecraft Java Edition files (no launch).")
    ap.add_argument("--version", help="version id, e.g. 26.4.1 (default: latest release)")
    ap.add_argument("--dir", help="target .minecraft directory (default: <script dir>/minecraft)")
    args = ap.parse_args()

    VER = args.version or resolve_latest()
    mc = args.dir or os.path.join(os.path.dirname(os.path.abspath(__file__)), "minecraft")
    print(f"version: {VER}", flush=True)
    print(f"target : {mc}", flush=True)

    vjson_path = os.path.join(mc, "versions", VER, VER + ".json")
    if os.path.exists(vjson_path):
        data = json.load(open(vjson_path, encoding="utf-8"))
        print("version json: reuse existing", flush=True)
    else:
        dl(BMCL + "/version/" + VER + "/json", vjson_path)
        data = json.load(open(vjson_path, encoding="utf-8"))
        print("version json: fetched", flush=True)

    cinfo = data["downloads"]["client"]
    dl(cinfo["url"], os.path.join(mc, "versions", VER, VER + ".jar"), cinfo.get("sha1"))
    print(f"client jar OK ({cinfo['size']} bytes)", flush=True)

    libs = []
    for lib in data["libraries"]:
        if not lib_allowed(lib.get("rules", [])):
            continue
        if "downloads" in lib and "artifact" in lib["downloads"]:
            a = lib["downloads"]["artifact"]
            libs.append((a["url"], os.path.join(mc, "libraries", a["path"]), a.get("sha1")))
    fetch_batch(libs, "libraries", 12)

    ai = data["assetIndex"]
    idx_path = os.path.join(mc, "assets", "indexes", ai["id"] + ".json")
    dl(ai["url"], idx_path, ai.get("sha1"))
    idx = json.load(open(idx_path, encoding="utf-8"))
    tasks = {}
    for o in idx["objects"].values():
        h = o["hash"]
        if h not in tasks:
            url = f"https://resources.download.minecraft.net/{h[:2]}/{h}"
            tasks[h] = (url, os.path.join(mc, "assets", "objects", h[:2], h), h)
    fetch_batch(list(tasks.values()), "assets", 16)

    jv = data.get("javaVersion", {})
    print("DONE", flush=True)
    print(f"installed at: {mc}", flush=True)
    print(f"Java required: major {jv.get('majorVersion', '?')} "
          f"(component {jv.get('component', '?')}) - needed only to LAUNCH the game", flush=True)


main()
