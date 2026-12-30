# 译稿 · Parallel

中英文论文双栏编辑器，支持 Windows 与 macOS。左栏英文、右栏中文，两边都能直接修改。翻译和语法校改使用本机模型，无需在线翻译账号。

An offline bilingual manuscript editor for English and Simplified Chinese. Edit either pane, translate changed sentences locally, review grammar suggestions, and export to DOCX or PDF.

**[下载 Windows / macOS 版本](https://github.com/2020140949-eng/Parallel-Manuscript/releases/latest)**

![双语示例编辑界面](docs/editor.png)

## 开始使用

1. 在发布页下载 **Parallel-Windows-x64.zip** 或 **Parallel-macOS.zip**，完整解压。Mac 版包含 Apple 芯片和 Intel 运行库。
2. Windows 双击 **启动译稿.exe**，Mac 双击 **启动译稿.command** 并保留终端窗口。建议使用 Edge 或 Chrome。
3. 首次启动自动下载约 **2.5 GB** 的 Qwen3 本地模型，校验通过后自动打开编辑器。请保持联网并预留至少 3 GB 磁盘空间。左下角显示“本地就绪”后即可翻译。以后可离线使用。
4. 导入单语稿件，点击空白栏中的“补齐中文”或“补齐英文”。已有译文时，直接修改任意一栏即可。

Download and extract the ZIP for your platform. Open the Windows EXE or the macOS command file. On first launch, the app automatically downloads and verifies the local model (~2.5 GB). No account, API key or manual setup is required. Later launches work offline.

### 下载与缓存

启动器从 Hugging Face 或 ModelScope 下载模型，连接失败时自动尝试备用源。首次下载后校验 SHA-256，通过后才加载。下载请求不包含稿件。模型只需下载一次，同一系统用户升级程序后可复用缓存。

| 系统 | 默认模型缓存位置 | 暂停下载 |
| --- | --- | --- |
| Windows | `%LOCALAPPDATA%\ParallelManuscript\Models` | 点击“暂停并手动编辑” |
| macOS | `~/Library/Application Support/ParallelManuscript/Models` | 在终端按 Control + C |

中断后重新运行启动器即可续传。已有旧版模型时，可保留在本次启动的 `engine` 目录中。若网络长期受限，也可以在其他设备上[下载同一模型](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/Qwen3-4B-Instruct-2507-Q4_K_M.gguf)，保留文件名放进 `engine` 文件夹。

程序未经代码签名或 Apple 公证，系统可能提示确认来源。macOS 已检查脚本语法与模拟下载流程，尚未实机验证。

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

用 Python 3.10 或更高版本运行 `python build.py` 即可从 `src/` 重建离线页面。桌面启动器源码位于 `launchers/`。本地 llama.cpp 服务仅监听 `127.0.0.1:18647`。Windows 可从托盘菜单退出模型，macOS 在启动终端按 Control + C。

- Windows 使用 [llama.cpp b13810 Vulkan x64](https://github.com/ggml-org/llama.cpp/releases/download/b13810/llama-b13810-bin-win-vulkan-x64.zip) 的服务程序与依赖库，放在 `engine/windows/`。使用 .NET Framework 的 C# 编译器从仓库根目录构建启动器。
- macOS 使用 [b13810 arm64](https://github.com/ggml-org/llama.cpp/releases/download/b13810/llama-b13810-bin-macos-arm64.tar.gz) 和 [b7690 x64](https://github.com/ggml-org/llama.cpp/releases/download/b7690/llama-b7690-bin-macos-x64.tar.gz)，将对应的 llama-server 和动态库放到 `engine/mac-arm64/` 或 `engine/mac-x64/`，把启动脚本复制到项目根目录后运行。

```powershell
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /target:winexe /optimize+ /codepage:65001 /win32icon:launchers\parallel.ico /out:启动译稿.exe /reference:System.Windows.Forms.dll /reference:System.Drawing.dll launchers\launcher.cs
```

## 第三方组件

[llama.cpp](https://github.com/ggml-org/llama.cpp) · [Qwen3 4B Instruct 2507 GGUF](https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF) · PDF.js · JSZip · diff-match-patch · Lucide。第三方许可文本见 [engine/licenses](engine/licenses)。模型权重由启动器首次运行时下载。

模型文件 SHA-256 为 `3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597`。
