# 译稿 · Parallel

中英文论文双栏编辑器，支持 Windows 与 macOS。左栏英文、右栏中文，两边都能直接修改。翻译和语法校改使用本机模型，无需在线翻译账号。

An offline bilingual manuscript editor for English and Simplified Chinese. Edit either pane, translate changed sentences locally, review grammar suggestions, and export to DOCX or PDF.

**[下载 Windows / macOS 版本](https://github.com/2020140949-eng/Parallel-Manuscript/releases/latest)**

## v0.5.0 快速同步

- ZIP 内含英中、中英轻量翻译模型。左下角显示 **快速就绪** 后，普通短句优先使用快速翻译。初次启动仍会自动下载 Qwen3，已缓存的模型可复用。
- 默认停笔 0.12 秒开始处理，底栏显示本次同步用时。停止编辑约 1.8 秒后，后台再检查语法。连续修改时优先处理最近一次输入。
- 点击左下角的 **快速就绪 → 同步测速**，会在独立页面用四个示例测试，分别显示加载时间和输入到译文更新的耗时。测速不读取自动保存的稿件。
- 命中术语表、检测到部分公式或引文、内容较长或快速结果未通过检查时，会改用大模型，耗时更长。在「同步与术语」可关闭快速翻译。选中段落按 Ctrl / ⌘ + Enter 可手动重译。
- 升级前保存 .parallel 项目并退出旧版。请把新版完整解压到可写目录，不要覆盖尚在运行的程序。不要分享使用过的程序目录，尤其是运行时生成的 local-session.js。

![双语示例编辑界面](docs/editor.png)

## 开始使用

1. 在发布页下载 **Parallel-Windows-x64.zip** 或 **Parallel-macOS.zip**，完整解压。Mac 版包含 Apple 芯片和 Intel 运行库。
2. Windows 双击 **启动译稿.exe**，Mac 双击 **启动译稿.command** 并保留终端窗口。建议使用 Edge 或 Chrome。
3. 首次启动自动下载约 **2.5 GB** 的 Qwen3 本地模型，校验通过后自动打开编辑器。请保持联网并预留至少 3 GB 磁盘空间。“本地就绪”表示 Qwen3 已连接，轻量模型加载后会切换为“快速就绪”。以后可离线使用。
4. 导入单语稿件，点击空白栏中的“补齐中文”或“补齐英文”。已有译文时，直接修改任意一栏即可。

Download and extract the ZIP for your platform. Open the Windows EXE or the macOS command file. On first launch, the app automatically downloads and verifies the local model (~2.5 GB). No account, API key or manual setup is required. Later launches work offline.

### 下载与缓存

启动器从 Hugging Face 或 ModelScope 下载模型，连接失败时自动尝试备用源。首次下载后校验 SHA-256，通过后才加载。下载请求不包含稿件。模型只需下载一次，同一系统用户升级程序后可复用缓存。

| 系统 | 默认模型缓存位置 | 暂停下载 |
| --- | --- | --- |
| Windows | `%LOCALAPPDATA%\ParallelManuscript\Models` | 点击“暂停并手动编辑” |
| macOS | `~/Library/Application Support/ParallelManuscript/Models` | 在终端按 Control + C |

中断后重新运行启动器即可续传。已有旧版模型时，可保留在本次启动的 `engine` 目录中。若网络长期受限，也可以在其他设备上[下载同一模型](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/Qwen3-4B-Instruct-2507-Q4_K_M.gguf)，保留文件名放进 `engine` 文件夹。

程序未经代码签名或 Apple 公证，系统可能提示确认来源。快速翻译已经在 Intel Mac 和 Windows x64 上实测。macOS 发布包的启动脚本经过语法检查，Apple 芯片尚未实机验证。Intel 包面向 macOS 13.3 及以上，使用 Ivy Bridge 指令集。

**只想手动编辑？** 解压后直接用浏览器打开 `Parallel.html` 即可。无需模型。下载仓库源码也可这样使用，保留旁边的 `engine/pdf.js` 以导入 PDF。

## 修改和核对

- 浅绿色标记预计更新的范围，虚线标记生成中的文字。改动会优先按句处理。两边断句不同，可能一起更新相邻几句。能唯一对应的简单数值可直接替换。
- 生成时间取决于硬件和句子长度。继续输入会取消过期结果。点击底栏查看待确认的译文、冲突或语法建议。请人工核对术语、引文、数据及公式。
- 两栏可联动滚动。按实际换行显示行号，最终交稿的行号以排版后的文档为准。
- 支持 DOCX、文字型 PDF 和 UTF-8 TXT。导出原语言 Word 可选择保留原稿结构。部分对象只读，复杂排版需要复核。PDF 导入会重排文字，扫描件须先 OCR。导出 PDF 时选择“另存为 PDF”，关闭浏览器页眉和页脚。
- 应用在本机浏览器中自动保存最近一份稿件。请定期保存 `.parallel` 项目，切换设备或浏览器前尤其重要。项目可能包含完整原稿和插图，请勿将私人项目提交到公开仓库。

| 操作 | Windows | macOS |
| --- | --- | --- |
| 保存双语项目 | Ctrl + S | ⌘ + S |
| 手动同步本段 | Ctrl + Enter | ⌘ + Enter |
| 查找 / 跳行 | Ctrl + F / G | ⌘ + F / G |
| 撤销 | Ctrl + Z | ⌘ + Z |

## 开发

用 Python 3.10 或更高版本运行 `python build.py` 即可从 `src/` 重建离线页面及 quick.js。运行 `python build.py --assets` 可按 `src/assets.json` 的固定地址和 SHA-256 校验值获取轻量模型及 WASM，保存到 `engine/fast-local/`。桌面启动器源码位于 `launchers/`。本地 llama.cpp 服务仅监听 `127.0.0.1:18647`。Windows 可从托盘菜单退出模型，macOS 在启动终端按 Control + C。

- Windows 使用 [llama.cpp b13810 Vulkan x64](https://github.com/ggml-org/llama.cpp/releases/download/b13810/llama-b13810-bin-win-vulkan-x64.zip) 的服务程序与依赖库，放在 `engine/windows/`。使用 .NET Framework 的 C# 编译器从仓库根目录构建启动器。
- Apple 芯片使用 [b13810 arm64](https://github.com/ggml-org/llama.cpp/releases/download/b13810/llama-b13810-bin-macos-arm64.tar.gz) 的 llama-server 和动态库，目录为 `engine/mac-arm64/`。Intel 使用 [llama.cpp b7690](https://github.com/ggml-org/llama.cpp/tree/b7690) 的静态 CPU 构建，目录为 `engine/mac-x64/`，关闭 AVX2、FMA、BMI2、Metal 和 Accelerate，开启 AVX、F16C、SSE4.2。此构建在 server-http.cpp 的预检响应中明确允许 Authorization、Content-Type 和 Accept 请求头。把 .command 文件复制到项目根目录后运行。
- Windows 使用 URL 片段交接临时会话。Mac 启动脚本会生成用户私有的 local-session.js，退出后清理。请勿将此文件打包。只将清单指定的公共模型放入 fast-local 目录。

```powershell
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /target:winexe /optimize+ /codepage:65001 /win32icon:launchers\parallel.ico /out:启动译稿.exe /reference:System.Windows.Forms.dll /reference:System.Drawing.dll launchers\launcher.cs
```

## 第三方组件

[llama.cpp](https://github.com/ggml-org/llama.cpp) · [Qwen3 4B Instruct 2507 GGUF](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF) · PDF.js · JSZip · diff-match-patch · Lucide。第三方许可文本见 [engine/licenses](engine/licenses)。大模型由启动器首次运行时下载。快速引擎和轻量模型来自 [Mozilla Translations](https://github.com/mozilla/translations) 与 [Firefox Bergamot](https://github.com/mozilla-firefox/firefox/tree/main/toolkit/components/translations/bergamot-translator)，按 [MPL 2.0](engine/licenses/MPL-2.0.txt) 分发。下载和源码信息见 [组件说明](engine/licenses/Translations.txt)。

模型文件 SHA-256 为 `3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597`。
