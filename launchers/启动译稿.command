#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=$PWD
if [[ "$(uname -m)" == arm64 ]]; then arch=mac-arm64; else arch=mac-x64; fi
dir="$root/engine/$arch"
bin="$dir/llama-server"
weights="Qwen3-4B-Instruct-2507-Q4_K_M.gguf"
model="$root/engine/$weights"
if [[ ! -f "$model" ]]; then
 for f in "$root/$weights" "$root/../$weights" "$root/../Parallel/engine/$weights" "$root/../engine/$weights"; do
  if [[ -f "$f" ]]; then model="$f"; break; fi
 done
fi
if [[ ! -f "$model" ]]; then
 model=$(/usr/bin/osascript -e 'POSIX path of (choose file with prompt "请选择已下载的 Qwen3-4B 模型文件（.gguf）")') || exit 1
fi
if [[ "$(stat -f%z "$model")" != "2497281120" ]]; then echo '模型文件大小不符，请检查是否已完整复制。'; exit 1; fi
key="$(/usr/bin/uuidgen | tr -d '-')$(/usr/bin/uuidgen | tr -d '-')"
if [[ ! -f "$model" || ! -f "$bin" ]]; then echo '缺少本地模型或运行库，请完整解压软件包。'; exit 1; fi
chmod u+x "$bin"
echo '译稿正在加载本地模型。编辑期间请保留此窗口，退出时按 Control + C。'
cd "$dir"
"$bin" -m "$model" -a parallel-local --host 127.0.0.1 --port 18647 --api-key "$key" -c 8192 -np 1 -b 512 -ub 128 --no-webui --no-warmup --log-disable &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
trap 'exit 0' INT TERM HUP
sleep 0.2
if ! kill -0 "$pid" 2>/dev/null; then echo '本地模型未能启动，请关闭已有模型窗口，或检查系统与运行库兼容性。'; exit 1; fi
url=$(/usr/bin/osascript -l JavaScript -e 'function run(argv) {return "file://" + argv[0].split("/").map(encodeURIComponent).join("/");}' "$root/Parallel.html")
if [[ -d "/Applications/Google Chrome.app" ]]; then
 /usr/bin/open -a "Google Chrome" "$url#$key"
else
 /usr/bin/open "$url#$key"
fi
wait "$pid"

