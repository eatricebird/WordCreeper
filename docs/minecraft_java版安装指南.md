# Minecraft Java 版安装方法（国内网络环境）

> 记录日期：2026-12-31。换新主机后按此文档操作即可，无需重新探索。
> 原则：**下载和安装游戏文件免费**，只有启动游戏/联机才需要正版账号。

## 本目录内容

| 文件 | 说明 |
|------|------|
| `install-minecraft.py` | 游戏安装脚本（纯 Python 标准库，无需 pip install） |
| `安装指南.md` | 本文档 |
| `HMCL/` | HMCL 启动器（免安装 exe） |
| `versions/`、`libraries/`、`assets/` | 已安装的 26.4.1 游戏文件（即标准 .minecraft 结构） |

## 一、网络环境事实（国内）

| 域名 | 状态 | 处理 |
|------|------|------|
| `piston-meta.mojang.com`（版本清单/元数据） | ✅ 可直连 | 直接用 |
| `pypi`、`api.github.com`（查版本号，小流量） | ✅ 可直连 | 直接用 |
| `github.com` releases（下载文件） | ❌ 连接超时 | 加镜像前缀 `https://gh-proxy.com/https://github.com/...` |
| `libraries.minecraft.net`（依赖库） | ❌ SSL 重置 | BMCLAPI：`https://bmclapi2.bangbang93.com/maven/<原路径>` |
| `resources.download.minecraft.net`（资源文件） | ❌ 同上 | BMCLAPI：`https://bmclapi2.bangbang93.com/assets/<h2>/<hash>` |

- BMCLAPI 是 PCL2/HMCL 官方内置下载源之一，公益镜像，文件带 SHA1 校验，安全性无忧
- 脚本内置策略：**原地址优先 → 镜像兜底 → SHA1 校验 → 已校验文件跳过**（可断点重跑）
- gh-proxy 这类 GitHub 镜像域名经常轮换，失效时换：`ghproxy.net`、`ghfast.top`（测法：`curl -sIL -o /dev/null -w "%{http_code}" <url>` 返回 200 即可用）

## 二、换新主机后的完整步骤

### 0. 前置条件
- Python 3.8+（脚本只用标准库，不要 pip install 任何东西）
- 建议运行加 `-I` 隔离模式

### 1. 安装游戏本体（约 600MB，几分钟）

```bash
# 安装最新正式版到脚本旁边的 minecraft/ 目录
python -I install-minecraft.py

# 或指定版本和目录
python -I install-minecraft.py --version 26.4.1 --dir D:\minecraft
```

脚本自动完成：版本 JSON → 客户端 jar → 75 个依赖库 → 5000+ 资源文件，全部 SHA1 校验。结束时打印所需 Java 版本。

### 2. 下载 HMCL 启动器（约 12MB）

```bash
# 查最新版本号的 exe 下载地址
curl -s https://api.github.com/repos/HMCL-dev/HMCL/releases/latest \
  | grep -o 'https://[^"]*\.exe'

# 加镜像前缀下载（把 <url> 换成上一步的结果）
curl -L -o HMCL/HMCL-latest.exe "https://gh-proxy.com/<url>"
```

记录时最新版为 **3.17.3**，直链示例：
`https://gh-proxy.com/https://github.com/HMCL-dev/HMCL/releases/download/v3.17.3/HMCL-3.17.3.exe`

### 3.（将来想玩时）安装 Java

- HMCL 启动器运行需要 Java 8+
- 游戏本体按版本要求 Java：26.4.1 需要 **Java 25**（Mojang 组件名 `java-runtime-epsilon`），更早版本对应关系可在版本 JSON 的 `javaVersion.majorVersion` 里查
- 推荐装 Eclipse Temurin（Adoptium）JDK/JRE 对应大版本，或用 winget：`winget install EclipseAdoptium.Temurin.25.JDK`

### 4. 用 HMCL 启动（将来）
打开 HMCL → 设置游戏目录为上述安装目录 → 版本列表出现目标版本 → 登录微软正版账号即可进游戏。

## 三、备选方案

- **网易《我的世界》中国版**（mc.163.com）：Java 版完全免费下载、免费玩，但和国际版数据不互通、模组受网易审核限制
- **只想试玩**：官方启动器内置免费 Demo（100 分钟游戏内时间）

## 四、踩坑记录（已解决，复现时对照）

1. `libraries.minecraft.net` 中途 SSL EOF → 脚本自动换 BMCLAPI `/maven/` 路径
2. GitHub release 下载 0 字节卡死 → 加 gh-proxy 前缀
3. `python -I` 会屏蔽 `pip install --user` 的包 → 所以本脚本特意只用标准库
4. 首次安装中断后重跑：脚本按 SHA1 跳过已完成文件，直接续传
