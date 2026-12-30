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
 static string model;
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
  string args="-m \""+model+"\" -a parallel-local --host 127.0.0.1 --port 18647 --api-key "+key+" -c 8192 -np 1 -t 8 -b 512 -ub 128 -cram 128 --path \""+Path.Combine(engine,"fast-local")+"\" --no-warmup --log-disable "+(cpu?"--device none -ngl 0":"-ngl 99 -sm none");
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
    if(!File.Exists(binary)||!File.Exists(Path.Combine(root,"Parallel.html"))){
     MessageBox.Show("程序文件不完整，请将整个 ZIP 解压后再打开。","译稿");return;
    }
    model=ModelDownload.Prepare(engine);
    bool ready=false;if(model!=null)try{ready=Serve(false)||Serve(true);}catch{}
    if(model!=null&&!ready)MessageBox.Show("未能启动本地模型。请检查 engine 文件夹是否完整、本机 18647 端口是否被占用。仍可继续手动编辑或导出。","译稿");
    string web=new Uri(Path.Combine(root,"Parallel.html")).AbsoluteUri+(ready?"#"+key:"");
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


// One shared, version-independent cache per user. Never pass an unverified
// partial file to llama-server, even after a cancelled or interrupted launch.
class ModelDownload {
 internal const string Name="Qwen3-4B-Instruct-2507-Q4_K_M.gguf";
 internal const long Size=2497281120L;
 internal const string Digest="3605803b982cb64aead44f6c1b2ae36e3acdb41d8e46c8a94c6533bc4c67e597";
 static readonly string[] Sources={
  "https://huggingface.co/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/main/",
  "https://modelscope.cn/models/unsloth/Qwen3-4B-Instruct-2507-GGUF/resolve/master/"
 };
 readonly string folder,installed,cached,part,receipt;
 internal volatile bool Cancel;
 volatile HttpWebRequest current;
 internal string Result,Error;
 internal Action<string,long> Progress=delegate{};
 internal ModelDownload(string engine,string cache){
  folder=cache;
  installed=Path.Combine(engine,Name);
  cached=Path.Combine(cache,Name);
  part=cached+".part";
  receipt=cached+".verified";
 }
 internal void Abort(){
  Cancel=true;
  HttpWebRequest pending=current;
  if(pending!=null)ThreadPool.QueueUserWorkItem(delegate{try{pending.Abort();}catch{}});
 }
 void Check(){if(Cancel)throw new OperationCanceledException();}
 static long Length(string path){return File.Exists(path)?new FileInfo(path).Length:0;}
 static string Stamp(string path){return Digest+"|"+path+"|"+File.GetLastWriteTimeUtc(path).Ticks;}
 internal string Known(){
  try{
   if(File.Exists(receipt)){
    string mark=File.ReadAllText(receipt);
    foreach(string f in new[]{cached,installed})
     if(Length(f)==Size&&mark==Stamp(f))return f;
   }
  }catch(IOException){}catch(UnauthorizedAccessException){}
  return null;
 }
 void Accept(string path){
  Result=path;
  try{File.WriteAllText(receipt,Stamp(path));}catch(IOException){}catch(UnauthorizedAccessException){}
 }
 bool Verify(string path){
  if(Length(path)!=Size)return false;
  Progress("正在校验模型完整性…",0);
  byte[] buf=new byte[1024*1024];
  using(var input=File.OpenRead(path))
  using(var h=SHA256.Create()){
   int count;
   while((count=input.Read(buf,0,buf.Length))>0){
    Check();h.TransformBlock(buf,0,count,buf,0);Progress("正在校验模型完整性…",input.Position);
   }
   h.TransformFinalBlock(buf,0,0);
   return BitConverter.ToString(h.Hash).Replace("-","").ToLowerInvariant()==Digest;
  }
 }
 internal void Fetch(string source){
  long offset=Length(part);
  string status="正在下载模型 · "+new Uri(source).Host;
  Progress(status,offset);
  var req=(HttpWebRequest)WebRequest.Create(source+Name+"?download=true&offset="+offset);
  current=req;Check();
  req.Timeout=25000;req.ReadWriteTimeout=45000;
  req.UserAgent="Parallel-Manuscript/0.4";req.AddRange(offset);
  try{
   using(var response=(HttpWebResponse)req.GetResponse()){
    if(response.ResponseUri.Scheme!="https")throw new InvalidDataException();
    if(response.StatusCode==HttpStatusCode.PartialContent){
     string range=response.Headers["Content-Range"]??"";
     if(!range.StartsWith("bytes "+offset+"-")||!range.EndsWith("/"+Size))throw new InvalidDataException();
    }else if(response.StatusCode==HttpStatusCode.OK&&response.ContentLength==Size){
     offset=0;
    }else throw new InvalidDataException();
    if(response.ContentLength==0||response.ContentLength>Size-offset)throw new InvalidDataException();
    using(var input=response.GetResponseStream())
    using(var output=new FileStream(part,FileMode.OpenOrCreate,FileAccess.Write,FileShare.Read)){
     output.SetLength(offset);output.Position=offset;
     var buffer=new byte[128*1024];int count;
     while((count=input.Read(buffer,0,buffer.Length))>0){
      Check();
      if(output.Position+count>Size)throw new InvalidDataException();
      output.Write(buffer,0,count);Progress(status,output.Position);
     }
     if(output.Position!=Size)throw new EndOfStreamException();
    }
   }
  }finally{current=null;}
 }
 internal void Run(){
  try{
   string good=Known();if(good!=null){Result=good;return;}
   Directory.CreateDirectory(folder);
   foreach(string f in new[]{cached,installed})if(Verify(f)){Accept(f);return;}
   ServicePointManager.SecurityProtocol|=SecurityProtocolType.Tls12;
   if(Length(part)>Size)File.Delete(part);
   for(int i=0;i<4;i++){
    Check();
    if(Length(part)<Size){
     try{
      var disk=new DriveInfo(Path.GetPathRoot(folder));
      if(disk.IsReady&&disk.AvailableFreeSpace<Size-Length(part)+16777216L){
       Error="模型需要约 2.5 GB，请先清理磁盘空间。";return;
      }
      Fetch(Sources[i%Sources.Length]);
     }catch(WebException e){if(e.Response!=null)e.Response.Close();}
     catch(IOException){}
     catch(InvalidDataException){}
    }
    Check();
    if(Verify(part)){
     if(File.Exists(cached))File.Move(cached,cached+".invalid-"+Guid.NewGuid().ToString("N"));
     File.Move(part,cached);Accept(cached);return;
    }
    if(Length(part)>=Size)File.Delete(part);
    Error="未能完成下载或完整性校验。请检查网络和磁盘空间，重试会保留可续传的进度。";
    if(i<3){Progress("正在切换下载源…",Length(part));Thread.Sleep(700);}
   }
  }catch(OperationCanceledException){}
  catch(Exception e){if(!Cancel)Error="模型准备失败。"+e.Message;}
 }
 internal static string Prepare(string engine){
  string cache=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"ParallelManuscript","Models");
  for(;;){
   var dl=new ModelDownload(engine,cache);
   string known=dl.Known();if(known!=null)return known;
   using(var win=new Form()){
    win.Text="译稿 Parallel";win.StartPosition=FormStartPosition.CenterScreen;
    win.FormBorderStyle=FormBorderStyle.FixedDialog;win.MaximizeBox=false;
    win.BackColor=Color.White;win.ClientSize=new Size(465,192);
    win.Font=new Font("Microsoft YaHei UI",9);
    var title=new Label{Text="准备本地翻译模型",AutoSize=true,Left=22,Top=18,Font=new Font(win.Font.FontFamily,13,FontStyle.Bold)};
    var detail=new Label{Text="首次使用约需下载 2.5 GB，以后可离线使用。",AutoSize=true,Left=23,Top=55};
    var bar=new ProgressBar{Left=24,Top=87,Width=416,Height=12,Maximum=1000};
    var info=new Label{Left=22,Top=108,Width=420,Height=25};
    var skip=new Button{Left=304,Top=142,Width=136,Height=32,Text="暂停并手动编辑"};
    win.Controls.AddRange(new Control[]{title,detail,bar,info,skip});
    long last=-1000;
    dl.Progress=delegate(string message,long bytes){
     long now=DateTime.UtcNow.Ticks/10000;
     if(now-last<120&&bytes!=Size)return;last=now;
     win.BeginInvoke((Action)delegate{
      bar.Value=(int)(bytes*1000/Size);
      info.Text=message+"    "+(bytes*100.0/Size).ToString("0.0")+"%";
     });
    };
    var worker=new Thread(new ThreadStart(delegate{dl.Run();}));
    worker.IsBackground=true;
    skip.Click+=delegate{win.Close();};
    win.FormClosing+=delegate(object sender,FormClosingEventArgs args){
     if(worker.IsAlive){args.Cancel=true;skip.Enabled=false;info.Text="正在保存进度…";dl.Abort();}
    };
    using(var tick=new System.Windows.Forms.Timer()){
     tick.Interval=125;
     tick.Tick+=delegate{if(!worker.IsAlive){tick.Stop();win.Close();}};
     win.Shown+=delegate{worker.Start();tick.Start();};
     win.ShowDialog();
    }
   }
   if(dl.Cancel||dl.Result!=null)return dl.Result;
   if(MessageBox.Show(dl.Error+"\n\n点击“取消”可先手动编辑。","译稿",MessageBoxButtons.RetryCancel,MessageBoxIcon.Information)!=DialogResult.Retry)return null;
  }
 }
}

