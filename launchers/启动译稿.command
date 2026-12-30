#!/bin/bash
set -eu
cd "$(dirname "$0")"
root=$PWD
if [[ "$(uname -m)" == arm64 ]]; then
 arch=mac-arm64
 threads=()
else
 arch=mac-x64
 threads=(-t 2 -tb 4)
fi
dir="$root/engine/$arch"
bin="$dir/llama-server"
weights="Qwen3-4B-Instruct-2507-Q4_K_M.gguf"
size=2497281120
digest=3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597
cache="$HOME/Library/Application Support/ParallelManuscript/Models"
cached="$cache/$weights"
part="$cached.part"
receipt="$cached.verified"
lock="$cache/download.lock"
model=""
umask 077

stamp() { printf '%s|%s|%s' "$digest" "$1" "$(stat -f '%i:%m:%z' "$1")"; }
valid() {
 [[ -f "$1" ]] && [[ "$(stat -f '%z' "$1")" == "$size" ]] || return 1
 echo '正在校验模型完整性…'
 local result
 result=$(/usr/bin/shasum -a 256 < "$1") || return 1
 [[ "$result" == "$digest "* ]]
}
unlock() {
 if [[ -f "$lock/pid" && "$(<"$lock/pid")" == "$$" ]]; then
  rm -f "$lock/pid"
  rmdir "$lock" 2>/dev/null || true
 fi
}
prepare() {
 local f mark="" owner="" attempt base offset free
 mkdir -p "$cache" || return 1
 if [[ -f "$receipt" ]]; then mark=$(<"$receipt"); fi
 for f in "$cached" "$root/engine/$weights" "$root/$weights" "$root/../$weights" "$root/../Parallel/engine/$weights" "$root/../engine/$weights"; do
  [[ -f "$f" ]] || continue
  if [[ "$mark" == "$(stamp "$f")" ]] || valid "$f"; then
   model="$f"; stamp "$model" > "$receipt" || true
   return 0
  fi
 done
 if ! mkdir "$lock" 2>/dev/null; then
  if [[ -f "$lock/pid" ]]; then owner=$(<"$lock/pid"); fi
  if [[ "$owner" =~ ^[0-9]+$ ]] && ! kill -0 "$owner" 2>/dev/null; then
   rm -f "$lock/pid"; rmdir "$lock" 2>/dev/null || return 1
   mkdir "$lock" 2>/dev/null || return 1
  else
   echo '另一个窗口正在下载模型。'
   return 1
  fi
 fi
 echo "$$" > "$lock/pid" || return 1
 trap unlock EXIT
 trap 'echo "下载进度已保留，下次启动将自动续传。"; exit 130' INT TERM HUP
 echo '首次使用将下载约 2.5 GB 的本地翻译模型，按 Control + C 暂停。'
 for attempt in 1 2 3 4; do
  if (( attempt % 2 == 1 )); then
   base='https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main'
  else
   base='https://modelscope.cn/models/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/master'
  fi
  offset=0
  if [[ -f "$part" ]]; then offset=$(stat -f '%z' "$part") || return 1; fi
  if (( offset < size )); then
   free=$(df -k "$cache" | awk 'END {print $4}')
   if [[ "$free" =~ ^[0-9]+$ ]] && (( free*1024 < size-offset+16777216 )); then
    echo '磁盘剩余空间不足，请先清理空间。'; return 1
   fi
   echo "已下载 $((offset*100/size))% · 第 $attempt 次连接"
   /usr/bin/curl --disable --fail --location --proto '=https' --proto-redir '=https' \
    --connect-timeout 25 --speed-limit 1024 --speed-time 45 --progress-bar \
    --continue-at - --output "$part" "$base/$weights?download=true&offset=$offset" || true
  fi
  if valid "$part"; then
   if [[ -e "$cached" ]]; then mv "$cached" "$cached.invalid-$$" || return 1; fi
   mv "$part" "$cached" || return 1
   model="$cached"; stamp "$model" > "$receipt" || true
   unlock; trap - EXIT INT TERM HUP
   return 0
  fi
  if [[ -f "$part" ]] && (( $(stat -f '%z' "$part") >= size )); then
   echo '模型校验失败，将从另一个源重新下载。'
   rm -f "$part" || return 1
  fi
 done
 return 1
}
if [[ ! -f "$bin" || ! -f "$root/Parallel.html" ]]; then echo '请完整解压软件包。'; exit 1; fi
if ! prepare; then
 echo '未完成模型准备，暂时打开手动编辑。下次启动会自动重试。'
 /usr/bin/open "$root/Parallel.html"
 exit 0
fi
key="$(/usr/bin/uuidgen | tr -d '-')$(/usr/bin/uuidgen | tr -d '-')"
if [[ ! -f "$model" || ! -f "$bin" ]]; then echo '缺少本地模型或运行库，请完整解压软件包。'; exit 1; fi
chmod u+x "$bin"
if /usr/sbin/lsof -nP -iTCP:18647 -sTCP:LISTEN >/dev/null 2>&1; then
 echo '本地模型端口正在使用，请退出原有译稿后重试。'
 exit 1
fi
echo '译稿正在加载本地模型。编辑期间请保留此窗口，退出时按 Control + C。'
cd "$dir"
"$bin" -m "$model" -a parallel-local --host 127.0.0.1 --port 18647 --api-key "$key" -c 4096 -np 1 ${threads[@]+"${threads[@]}"} -b 256 -ub 128 --path "$root/engine/fast-local" --no-warmup --log-disable &
pid=$!
session="$root/local-session.js"
cleanup() {
 kill "$pid" 2>/dev/null || true
 if [[ -f "$session" ]] && grep -qF "$key" "$session"; then
  rm -f "$session"
 fi
}
trap cleanup EXIT
trap 'exit 0' INT TERM HUP
sleep 0.2
if ! kill -0 "$pid" 2>/dev/null; then echo '本地模型未能启动，请关闭已有模型窗口，或检查系统与运行库兼容性。'; exit 1; fi
tmp=$(/usr/bin/mktemp "$root/.session-XXXXXX")
printf 'window.parallelLocalSession="%s";\n' "$key" > "$tmp"
/bin/mv -f "$tmp" "$session"
url=$(/usr/bin/osascript -l JavaScript -e 'function run(argv) {return "file://" + argv[0].split("/").map(encodeURIComponent).join("/");}' "$root/Parallel.html")
if [[ -d "/Applications/Google Chrome.app" ]]; then
 /usr/bin/open -a "Google Chrome" "$url"
else
 /usr/bin/open "$url"
fi
wait "$pid"
