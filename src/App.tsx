import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, CalendarDays, Check, CheckCircle2, ChevronRight, CircleAlert, ClipboardCheck, Database, FileText, LayoutDashboard, MessageSquareText, Plus, Settings, ShieldCheck, Store, Trash2, Wallet } from "lucide-react";
import { countReports, createId, parseChat, type Candidate, type Unit } from "./parser";

const KEY = "rekapku-mvp-v1";
type Page = "Ringkasan" | "Import WhatsApp" | "Rekap harian" | "Unit usaha" | "Pengaturan";
type Data = { units: Unit[]; rows: Candidate[] };
const defaultUnits: Unit[] = [
  ["omi-putra","OMI PUTRA"],["omi-putri","OMI PUTRI"],["warung","WARUNG"],
  ["kantin-minum-putra","KANTIN MINUM PUTRA"],["kantin-minum-putri","KANTIN MINUM PUTRI"],
  ["kantin-wadai-putra","KANTIN WADAI PUTRA"],["kantin-wadai-putri","KANTIN WADAI PUTRI"],
  ["londry-putra","LONDRY PUTRA"],["londry-putri","LONDRY PUTRI"],
  ["kantin-mi","KANTIN MI"],["pangkalan-gas","PANGKALAN GAS"],["galeri","GALERI"]
].map(([id,name]) => ({ id, name, aliases: name === "LONDRY PUTRA" ? [name,"LAUNDRY PUTRA"] : name === "LONDRY PUTRI" ? [name,"LAUNDRY PUTRI"] : [name] }));
const nav = [
  { name:"Ringkasan" as Page, icon:LayoutDashboard },
  { name:"Import WhatsApp" as Page, icon:MessageSquareText },
  { name:"Rekap harian" as Page, icon:CalendarDays },
  { name:"Unit usaha" as Page, icon:Store },
  { name:"Pengaturan" as Page, icon:Settings }
];
function load(): Data {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "null");
    return { units: saved?.units?.length ? saved.units : defaultUnits, rows: Array.isArray(saved?.rows) ? saved.rows : [] };
  } catch { return { units:defaultUnits, rows:[] }; }
}
const money = (n:number) => new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(n);
function dateText(value:string|null) {
  if (!value) return "Tanggal belum dikenali";
  const [y,m,d] = value.split("-").map(Number);
  return new Intl.DateTimeFormat("id-ID",{day:"2-digit",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(Date.UTC(y,m-1,d)));
}
const validAmount = (r:Candidate) => !r.duplicate && !r.conflict && !r.special && r.amount !== null;
function sum(rows:Candidate[],type:Candidate["type"]) {
  return rows.filter(r=>r.type===type && validAmount(r)).reduce((n,r)=>n+(r.amount??0),0);
}
function status(r:Candidate) {
  if (r.conflict) return "Konflik";
  if (r.duplicate) return "Duplikat";
  if (r.special) return r.special;
  if (r.approved) return "Diperiksa";
  return r.issues.length ? "Perlu koreksi" : "Menunggu review";
}
export default function App() {
  const [data,setData] = useState<Data>(load);
  const [page,setPage] = useState<Page>("Ringkasan");
  const [chat,setChat] = useState("");
  const [message,setMessage] = useState("");
  const [kind,setKind] = useState<"success"|"warning"|"error">("success");
  const [unitName,setUnitName] = useState("");
  const [aliases,setAliases] = useState("");
  const [selectedDate,setSelectedDate] = useState("");
  useEffect(()=>{localStorage.setItem(KEY,JSON.stringify(data));},[data]);
  const reports = useMemo(()=>chat.trim()?countReports(chat):0,[chat]);
  const income = useMemo(()=>sum(data.rows,"income"),[data.rows]);
  const expense = useMemo(()=>sum(data.rows,"expense"),[data.rows]);
  const dates = useMemo(()=>[...new Set(data.rows.map(r=>r.date).filter((x):x is string=>Boolean(x)))].sort((a,b)=>b.localeCompare(a)),[data.rows]);
  const days = useMemo(()=>dates.map(date=>{
    const rows=data.rows.filter(r=>r.date===date);
    return {date,rows,income:sum(rows,"income"),expense:sum(rows,"expense"),units:new Set(rows.map(r=>r.unitId??r.unitName).filter(Boolean)).size};
  }),[dates,data.rows]);
  const chosenDay = days.find(d=>d.date===(selectedDate||dates[0])) ?? days[0];
  const unitTotals = data.units.map(u=>({...u,total:sum(data.rows.filter(r=>r.unitId===u.id),"income")})).sort((a,b)=>b.total-a.total);
  const maxUnit = Math.max(1,...unitTotals.map(u=>u.total));
  const pending = data.rows.filter(r=>!r.approved&&!r.duplicate&&!r.conflict).length;
  const filtered = data.rows;
  function notify(text:string,k:"success"|"warning"|"error"="success"){setMessage(text);setKind(k);}
  function processChat(){
    if(!chat.trim()){notify("Tempel laporan WhatsApp terlebih dahulu.","warning");return;}
    const parsed=parseChat(chat,data.units);
    if(!parsed.length){notify("Format laporan belum dikenali. Periksa judul, tanggal, dan daftar unit.","error");return;}
    const rows=parsed.map(r=>{
      const prev=data.rows.find(old=>old.date===r.date&&old.type===r.type&&(old.unitId&&r.unitId?old.unitId===r.unitId:old.unitName===r.unitName)&&!old.duplicate);
      if(!prev)return r;
      if(prev.amount===r.amount&&prev.special===r.special)return {...r,duplicate:true,issues:[...r.issues,"Duplikat dari impor sebelumnya."]};
      return {...r,conflict:true,issues:[...r.issues,"Nilai berbeda dari impor sebelumnya; periksa apakah ini revisi."]};
    });
    setData(d=>({...d,rows:[...d.rows,...rows]}));
    const duplicates=rows.filter(r=>r.duplicate).length, conflicts=rows.filter(r=>r.conflict).length;
    notify(`${reports} laporan dibaca · ${rows.length} baris unit · ${duplicates} duplikat · ${conflicts} konflik.`,duplicates||conflicts?"warning":"success");
  }
  function markReviewed(){
    const good=data.rows.filter(r=>!r.approved&&!r.duplicate&&!r.conflict&&r.date&&r.unitId&&(r.special||r.amount!==null)&&!r.issues.length);
    if(!good.length){notify("Belum ada kandidat valid yang siap ditandai diperiksa.","warning");return;}
    const ids=new Set(good.map(r=>r.id));
    setData(d=>({...d,rows:d.rows.map(r=>ids.has(r.id)?{...r,approved:true}:r)}));
    notify(`${good.length} kandidat ditandai diperiksa. Belum diposting ke buku kas.`);
  }
  function addUnit(e:FormEvent){
    e.preventDefault();const name=unitName.trim().toLocaleUpperCase("id-ID");
    if(!name)return;
    if(data.units.some(u=>u.name.toLowerCase()===name.toLowerCase())){notify("Nama unit sudah terdaftar.","warning");return;}
    setData(d=>({...d,units:[...d.units,{id:createId(),name,aliases:[name,...aliases.split(",").map(x=>x.trim()).filter(Boolean)]}]}));
    setUnitName("");setAliases("");notify("Unit usaha ditambahkan.");
  }
  const title=page==="Ringkasan"?"Ringkasan keuangan":page;
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark"><Wallet size={20}/></span><span><b>REKAPKU</b><small>FINANCE WORKSPACE</small></span></div>
      <div className="nav-caption">MENU UTAMA</div>
      <nav>{nav.map(item=>{const Icon=item.icon;return <button key={item.name} className={page===item.name?"nav-item active":"nav-item"} onClick={()=>setPage(item.name)}><Icon size={18}/>{item.name}{page===item.name&&<ChevronRight size={15} className="nav-arrow"/>}</button>})}</nav>
      <div className="sidebar-foot"><ShieldCheck size={17}/><span><b>Data tersimpan lokal</b><small>Diproses di perangkat ini</small></span></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><span>REKAPKU</span><ChevronRight size={14}/><b>{title}</b></div><label><i/> Lokal aktif <em>RK</em></label></header>
      <div className="content">
        {page==="Ringkasan"&&<>
          <div className="page-head"><div><small>OVERVIEW</small><h1>Ringkasan keuangan</h1><p>Pantau pemasukan dan aktivitas laporan seluruh unit usaha.</p></div><button className="primary" onClick={()=>setPage("Import WhatsApp")}><MessageSquareText size={17}/> Import laporan</button></div>
          <div className="kpis">
            <article><div>Total pemasukan teridentifikasi <span className="green"><ArrowUpRight size={17}/></span></div><b>{money(income)}</b><small>Nominal valid dari laporan impor</small></article>
            <article><div>Total pengeluaran teridentifikasi <span className="red"><ArrowDownRight size={17}/></span></div><b>{money(expense)}</b><small>Nominal valid dari laporan impor</small></article>
            <article><div>Laporan harian <span className="blue"><CalendarDays size={17}/></span></div><b>{dates.length}</b><small>Tanggal dengan data impor</small></article>
            <article><div>Menunggu pemeriksaan <span className="orange"><ClipboardCheck size={17}/></span></div><b>{pending}</b><small>Kandidat belum diperiksa</small></article>
          </div>
          <div className="dashboard-grid">
            <section className="panel"><div className="panel-head"><div><h2>Aktivitas harian</h2><p>Pemasukan berdasarkan tanggal laporan</p></div><button className="link-button" onClick={()=>setPage("Rekap harian")}>Lihat semua <ChevronRight size={14}/></button></div>
              {days.length?days.slice(0,6).map(d=><div className="daily-row" key={d.date}><span><b>{dateText(d.date)}</b><small>{d.units} unit terdeteksi</small></span><div className="bar"><i style={{width:`${Math.max(3,d.income/Math.max(1,...days.map(x=>x.income))*100)}%`}}/></div><strong>{money(d.income)}</strong></div>):<div className="empty"><FileText size={25}/><b>Belum ada laporan</b><small>Import chat WhatsApp untuk mulai membuat rekap.</small><button className="primary" onClick={()=>setPage("Import WhatsApp")}>Mulai import</button></div>}
            </section>
            <section className="panel"><div className="panel-head"><div><h2>Pemasukan per unit</h2><p>Akumulasi nominal dari laporan</p></div></div>
              {unitTotals.some(u=>u.total>0)?unitTotals.filter(u=>u.total>0).slice(0,8).map(u=><div className="unit-bar" key={u.id}><div><b>{u.name}</b><strong>{money(u.total)}</strong></div><span><i style={{width:`${u.total/maxUnit*100}%`}}/></span></div>):<div className="empty"><Store size={24}/><small>Belum ada nominal unit yang dapat ditampilkan.</small></div>}
            </section>
          </div>
          <div className="footnote"><Activity size={16}/> Angka merupakan nominal teridentifikasi, bukan saldo kas final. Duplikat dan konflik tidak ikut dijumlahkan.</div>
        </>}
        {page==="Import WhatsApp"&&<>
          <div className="page-head"><div><small>INPUT DATA</small><h1>Import WhatsApp</h1><p>Tempel satu atau beberapa laporan. Pemrosesan dilakukan langsung di browser.</p></div><span className="local-chip"><ShieldCheck size={15}/> Pemrosesan lokal</span></div>
          <div className="import-grid">
            <section className="panel import-panel"><div className="panel-head"><div><h2>Sumber laporan</h2><p>Salin pesan WhatsApp lalu tempel di area berikut.</p></div><span className="step-tag">01</span></div>
              <div className="tip"><b><CheckCircle2 size={15}/> Mendukung banyak chat sekaligus</b><small>Pisahkan dengan garis --- atau tempel beberapa laporan berurutan. Tanggal dan judul dideteksi otomatis.</small></div>
              <textarea value={chat} onChange={e=>setChat(e.target.value)} placeholder={"List UANG MASUK\nSelasa, 01 Desember 2026\n1. OMI PUTRA: 1.914.000\n...\n---\nList UANG MASUK\nRabu, 02 Desember 2026\n1. OMI PUTRA: 2.287.000"} spellCheck={false}/>
              <div className="textarea-foot"><span>{chat.length.toLocaleString("id-ID")} karakter · {reports} laporan terdeteksi</span><button className="link-button" onClick={()=>{setChat("");notify("Kotak tempel dibersihkan.");}}><Trash2 size={14}/> Bersihkan</button></div>
              <div className="action-row"><button className="primary" onClick={processChat} disabled={!chat.trim()}><MessageSquareText size={16}/> Proses laporan</button><small>Belum ada transaksi yang diposting otomatis.</small></div>
              {message&&<div className={`notice ${kind}`}>{kind==="success"?<CheckCircle2 size={16}/>:<CircleAlert size={16}/>} {message}</div>}
            </section>
            <aside className="panel import-help"><h2>Alur import</h2><p>Periksa sebelum digunakan</p>{["Tempel pesan|Salin chat laporan dari WhatsApp.","Deteksi laporan|Sistem membaca tanggal, unit, dan nominal.","Periksa hasil|Tinjau nominal kosong, duplikat, dan konflik."].map((s,i)=><div className="step" key={s}><i>{i+1}</i><span><b>{s.split("|")[0]}</b><small>{s.split("|")[1]}</small></span></div>)}<hr/><div className="unit-count"><span>Master unit tersedia</span><b>{data.units.length} unit</b></div><button className="secondary full" onClick={()=>setPage("Unit usaha")}>Lihat master unit <ChevronRight size={14}/></button></aside>
          </div>
          <section className="panel review"><div className="panel-head"><div><h2>Antrean pemeriksaan</h2><p>Hasil import sebelum ditandai diperiksa.</p></div><span className="count">{data.rows.length} baris</span></div>
            {data.rows.length?<><div className="table-wrap"><table><thead><tr><th>Tanggal</th><th>Unit usaha</th><th>Jenis</th><th>Nominal</th><th>Status</th><th>Sumber</th></tr></thead><tbody>{filtered.map(r=><tr key={r.id}><td>{dateText(r.date)}</td><td><b>{r.unitName??"Unit tidak dikenali"}</b></td><td>{r.type==="income"?"Uang masuk":"Uang keluar"}</td><td><b>{r.amount===null?"Belum diisi":money(r.amount)}</b></td><td><span className={`status ${r.conflict?"danger":r.duplicate?"warning":r.approved?"good":r.issues.length?"warning":"neutral"}`}>{status(r)}</span></td><td><details><summary>Lihat</summary><pre>{r.source}</pre>{r.details.length>0&&<small>{r.details.map(d=>d.label+": "+(d.amount===null?"kosong":money(d.amount))).join(" · ")}</small>}</details></td></tr>)}</tbody></table></div><div className="review-foot"><span>{data.rows.filter(r=>r.issues.length||r.conflict||r.duplicate).length} baris perlu perhatian.</span><button className="primary" onClick={markReviewed}><Check size={15}/> Tandai kandidat valid diperiksa</button></div></>:<div className="empty compact"><ClipboardCheck size={24}/><b>Belum ada hasil import</b><small>Setelah laporan diproses, setiap unit akan muncul di tabel ini.</small></div>}
          </section>
        </>}
        {page==="Rekap harian"&&<>
          <div className="page-head"><div><small>LAPORAN</small><h1>Rekap harian</h1><p>Total pemasukan dan pengeluaran berdasarkan tanggal laporan.</p></div><button className="primary" onClick={()=>setPage("Import WhatsApp")}><MessageSquareText size={16}/> Import laporan</button></div>
          {days.length?<div className="daily-layout"><section className="panel date-list"><h2>Daftar tanggal</h2>{days.map(d=><button key={d.date} className={chosenDay?.date===d.date?"date-option selected":"date-option"} onClick={()=>setSelectedDate(d.date)}><span><b>{dateText(d.date)}</b><small>{d.rows.length} baris · {d.units} unit</small></span><ChevronRight size={16}/></button>)}</section>{chosenDay&&<section className="panel day-detail"><div className="panel-head"><div><small>RINCIAN TANGGAL</small><h2>{dateText(chosenDay.date)}</h2></div></div><div className="totals"><div><small>Uang masuk</small><b>{money(chosenDay.income)}</b></div><div><small>Uang keluar</small><b>{money(chosenDay.expense)}</b></div></div><div className="table-wrap"><table><thead><tr><th>Unit usaha</th><th>Nominal</th><th>Status</th></tr></thead><tbody>{chosenDay.rows.map(r=><tr key={r.id}><td><b>{r.unitName??"Unit tidak dikenali"}</b>{r.details.length>0&&<small className="detail-text">{r.details.map(d=>d.label+": "+(d.amount===null?"kosong":money(d.amount))).join(" · ")}</small>}</td><td>{r.amount===null?"Belum dilaporkan":money(r.amount)}</td><td>{status(r)}</td></tr>)}</tbody></table></div></section>}</div>:<section className="panel empty"><CalendarDays size={25}/><b>Belum ada rekap harian</b><small>Import laporan WhatsApp untuk mulai.</small><button className="primary" onClick={()=>setPage("Import WhatsApp")}>Mulai import</button></section>}
          <div className="footnote"><Activity size={16}/> Nominal kosong tidak dianggap nol. Duplikat dan konflik tidak ikut dijumlahkan.</div>
        </>}
        {page==="Unit usaha"&&<>
          <div className="page-head"><div><small>MASTER DATA</small><h1>Unit usaha</h1><p>Nama dan alias untuk mengenali laporan WhatsApp.</p></div><span className="count">{data.units.length} unit terdaftar</span></div>
          <div className="unit-layout"><section className="panel unit-form"><h2>Tambah unit usaha</h2><p>Tambahkan alias untuk variasi penulisan nama di chat.</p><form onSubmit={addUnit}><label>Nama unit<input value={unitName} onChange={e=>setUnitName(e.target.value)} placeholder="Contoh: TOKO BARU" required/></label><label>Alias nama <small>Dipisahkan dengan koma</small><input value={aliases} onChange={e=>setAliases(e.target.value)} placeholder="Contoh: TOKO, TOKO CABANG"/></label><button className="primary"><Plus size={15}/> Tambah unit</button></form>{message&&<div className={`notice ${kind}`}>{message}</div>}</section><section className="panel unit-list"><div className="panel-head"><div><h2>Daftar unit terdaftar</h2><p>Master awal dari format laporan Anda.</p></div></div>{data.units.map(u=><div className="unit-item" key={u.id}><span><Store size={17}/></span><div><b>{u.name}</b><small>Alias: {u.aliases.join(", ")}</small></div><i>Aktif</i></div>)}</section></div>
        </>}
        {page==="Pengaturan"&&<>
          <div className="page-head"><div><small>PREFERENSI</small><h1>Pengaturan</h1><p>Informasi penyimpanan dan privasi aplikasi.</p></div></div>
          <section className="panel settings"><div className="setting-row"><span><Database size={19}/></span><div><b>Penyimpanan perangkat</b><small>Data tersimpan di browser ini dan tidak otomatis tersinkron ke perangkat lain.</small></div><i>Aktif</i></div><div className="setting-row"><span><ShieldCheck size={19}/></span><div><b>Pemrosesan WhatsApp</b><small>Parser berjalan di browser. Isi chat tidak dikirim ke AI atau server cloud.</small></div><i>Lokal</i></div><div className="setting-row"><span><FileText size={19}/></span><div><b>Status kesiapan</b><small>Autentikasi, backup terjadwal, audit transaksi, dan sinkronisasi produksi belum tersedia.</small></div><i>Pengembangan</i></div></section>
          <div className="footnote"><CircleAlert size={16}/> Jangan gunakan sebagai satu-satunya catatan keuangan resmi sebelum backup, autentikasi, audit trail, dan pemulihan data tersedia serta diuji.</div>
        </>}
      </div>
    </main>
  </div>;
}
