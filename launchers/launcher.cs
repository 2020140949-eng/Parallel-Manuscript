using System;
using System.Windows.Forms;
using System.IO;
using System.Threading;
using System.Diagnostics;
using System.Drawing;
using System.Security.Cryptography;
using System.Net;
using System.Text;
class ParallelEditor {
 static string root=AppDomain.CurrentDomain.BaseDirectory;
 static string engine=Path.Combine(root,"engine");
 static string binary=Path.Combine(engine,"windows","llama-server.exe");
 static string key=Guid.NewGuid().ToString("N")+Guid.NewGuid().ToString("N");
 static string model=Path.Combine(engine,"Qwen3-4B-Instruct-2507-Q4_K_M.gguf");
 static Process engineProcess;
 static string Browser(){
  foreach (string baseDir in new string[]{Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)}) {
   foreach(string path in new string[]{@"Microsoft\Edge\Application\msedge.exe",@"Google\Chrome\Application\chrome.exe"}){
    string browser=Path.Combine(baseDir,path);if(File.Exists(browser))return browser;
   }
  } return null;
 }
 static bool Serve(bool cpu){
  if(!File.Exists(model)||!File.Exists(binary))return false;
  string args="-m \""+model+"\" -a parallel-local --host 127.0.0.1 --port 18647 --api-key "+key+" -c 8192 -np 1 -t 8 -b 512 -ub 128 -cram 128 --no-webui --log-disable "+(cpu?"--device none -ngl 0":"-ngl 99 -sm none");
  ProcessStartInfo info=new ProcessStartInfo(binary,args);
  info.UseShellExecute=false;info.CreateNoWindow=true;info.WindowStyle=ProcessWindowStyle.Hidden;info.WorkingDirectory=Path.GetDirectoryName(binary);
  engineProcess=Process.Start(info);return !engineProcess.WaitForExit(45);
 }
 static void Shutdown(){
  try{if(engineProcess!=null&&!engineProcess.HasExited){engineProcess.Kill();engineProcess.WaitForExit(2500);}}catch{}
 }
 [STAThread] static void Main(){
  Application.EnableVisualStyles();
  bool first;using(Mutex app=new Mutex(true,@"Local\ParallelManuscriptEditor",out first)){
   if(!first){MessageBox.Show("译稿已在运行。请切换到已打开的译稿窗口，或从任务栏托盘退出后重新打开。","译稿");return;}
   try{
    bool ready=false;try{ready=Serve(false)||Serve(true);}catch{}
    if(!ready)MessageBox.Show("未能启动本地模型。请检查 engine 文件夹是否完整、本机 18647 端口是否被占用。仍可继续手动编辑或导出。","译稿");
    string web=new Uri(Path.Combine(root,"Parallel.html")).AbsoluteUri+"#"+key;
    string browser=Browser();
    Process ui=null;
    Action open=delegate(){
     if(browser!=null){
      string profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"ParallelManuscript","PublicBrowser");
      ui=Process.Start(browser,"--no-first-run --no-default-browser-check --disable-background-mode --disk-cache-size=16777216 --media-cache-size=4194304 --user-data-dir=\""+profile+"\" --app=\""+web+"\"");
     } else Process.Start(web);
    };
    NotifyIcon tray=new NotifyIcon();
    tray.Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);tray.Text="译稿 Parallel · 双语论文编辑器";
    ContextMenu menu=new ContextMenu();
    menu.MenuItems.Add("打开译稿",delegate{open();});
    menu.MenuItems.Add("退出本地模型",delegate{Application.Exit();});tray.ContextMenu=menu;tray.DoubleClick+=delegate{open();};tray.Visible=true;
    open();bool seen=false,retried=false;
    System.Windows.Forms.Timer timer=new System.Windows.Forms.Timer();timer.Interval=2500;
    timer.Tick+=delegate{
      if(ui!=null&&!ui.HasExited)seen=true;
      if(seen&&ui!=null&&ui.HasExited){Application.Exit();return;}
      if(!retried&&ready&&engineProcess.HasExited){retried=true;try{Serve(true);}catch{}}
    };timer.Start();Application.Run();tray.Visible=false;tray.Dispose();
   }catch(Exception ex){MessageBox.Show(ex.Message,"译稿未能启动");}
   finally{Shutdown();app.ReleaseMutex();}
  }
 }
}

