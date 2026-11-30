import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Activity, AlertTriangle, BarChart3, CheckCircle2, ChevronDown, Clock3, Database, Info, RefreshCw, ShieldCheck, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import StatusPill from "../../components/StatusPill";
import { db } from "../../lib/db";
import { listAnalysisHistory, listRunInsights, runLocalAnalysis, submitInsightFeedback } from "./analyticsRepository";
import type { StoredAnalysisInsight, StoredAnalysisRun } from "./analyticsTypes";

const money=(value:number)=>new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value);
const today=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;};
const monthStart=()=>`${today().slice(0,7)}-01`;
const dateLabel=(v:string)=>new Date(`${v}T00:00:00`).toLocaleDateString("id-ID",{day:"numeric",month:"short",year:"numeric"});

function InsightCard({insight,onFeedback}:{insight:StoredAnalysisInsight;onFeedback:(id:string,value:"helpful"|"not_accurate")=>void}) {
  const [expanded,setExpanded]=useState(false);
  const Icon=insight.type==="anomaly"?AlertTriangle:insight.type==="comparison"?Activity:insight.type==="contribution"?BarChart3:Info;
  return <article className="panel ai-insight-card">
    <div className="ai-insight-top"><span className={`ai-insight-icon ${insight.severity}`}><Icon size={17}/></span><div className="ai-insight-heading"><StatusPill tone={insight.severity==="important"?"red":insight.severity==="watch"?"amber":"blue"}>{insight.severity==="important"?"Penting":insight.severity==="watch"?"Perlu diperiksa":"Informasi"}</StatusPill><h3>{insight.title}</h3></div><span className="ai-confidence">{Math.round(insight.confidence*100)}%<small>confidence</small></span></div>
    <p>{insight.summary}</p>
    <div className="ai-recommendation"><b>Rekomendasi</b><span>{insight.recommendation}</span></div>
    <button className="ai-evidence-toggle" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded}>{expanded?"Sembunyikan bukti":"Lihat data pendukung"}<ChevronDown size={14}/></button>
    {expanded?<div className="ai-evidence"><b>Bukti angka</b><dl>{Object.entries(insight.evidence).map(([key,value])=><div key={key}><dt>{key.replaceAll("_"," ")}</dt><dd>{typeof value==="number"&&/total|income|expense|delta|median/.test(key)?money(value):String(value??"N/A")}</dd></div>)}</dl><small>Batasan: {insight.limitations}</small></div>:null}
    <div className="ai-feedback"><span>Apakah insight ini membantu?</span><button className={insight.feedback==="helpful"?"selected":""} onClick={()=>onFeedback(insight.id,"helpful")}>Bermanfaat</button><button className={insight.feedback==="not_accurate"?"selected":""} onClick={()=>onFeedback(insight.id,"not_accurate")}>Tidak tepat</button></div>
  </article>;
}

export default function AIAnalysisPage(){
  const units=useLiveQuery(()=>db.businessUnits.toArray(),[],[]);
  const history=useLiveQuery(()=>listAnalysisHistory(),[],[]);
  const [startDate,setStartDate]=useState(monthStart());
  const [endDate,setEndDate]=useState(today());
  const [unitId,setUnitId]=useState("");
  const [activeRun,setActiveRun]=useState<StoredAnalysisRun|null>(null);
  const [insights,setInsights]=useState<StoredAnalysisInsight[]>([]);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [selectedHistory,setSelectedHistory]=useState("");
  const activeUnits=useMemo(()=>units.filter(u=>u.isActive),[units]);

  async function analyze(){
    setLoading(true);setError("");setNotice("");
    try{const result=await runLocalAnalysis({startDate,endDate,unitId:unitId||undefined});setActiveRun(result.run);setInsights(result.insights);setSelectedHistory(result.run.id);setNotice("Analisis lokal selesai. Tidak ada data transaksi yang dikirim ke layanan AI cloud.");}
    catch(e){setError(e instanceof Error?e.message:"Analisis gagal dijalankan.");}
    finally{setLoading(false);}
  }
  async function openHistory(run:StoredAnalysisRun){setSelectedHistory(run.id);setActiveRun(run);setInsights(await listRunInsights(run.id));setError("");setNotice("Menampilkan hasil analisis tersimpan.");}
  async function feedback(id:string,value:"helpful"|"not_accurate"){
    try{await submitInsightFeedback(id,value);setInsights(current=>current.map(item=>item.id===id?{...item,feedback:value}:item));}
    catch(e){setError(e instanceof Error?e.message:"Feedback gagal disimpan.");}
  }
  const metrics=activeRun?.metricsSnapshot;
  const maxDaily=Math.max(1,...(metrics?.daily.map(d=>d.income)??[]));
  const comparison=metrics?.comparison;

  return <>
    <PageHeader title="AI Analisa Pendapatan" description="Analisis lokal berbasis transaksi terkonfirmasi. Angka dihitung oleh analytics engine, bukan oleh model generatif." actions={<StatusPill tone="green">Local analytics · Offline</StatusPill>}/>
    <section className="panel ai-filter-panel">
      <div className="panel-heading"><div><h2><Sparkles size={16}/> Parameter analisis</h2><p>Pilih periode dan unit yang ingin dianalisis.</p></div><StatusPill tone="blue">Data transaksi terverifikasi</StatusPill></div>
      <div className="ai-filter-grid">
        <label className="field"><span>Tanggal mulai</span><input type="date" value={startDate} max={endDate} onChange={e=>setStartDate(e.target.value)}/></label>
        <label className="field"><span>Tanggal akhir</span><input type="date" value={endDate} min={startDate} max={today()} onChange={e=>setEndDate(e.target.value)}/></label>
        <label className="field"><span>Unit usaha</span><select value={unitId} onChange={e=>setUnitId(e.target.value)}><option value="">Semua unit</option>{activeUnits.map(unit=><option key={unit.id} value={unit.id}>{unit.name}</option>)}</select></label>
        <div className="ai-run-wrap"><button className="button primary" onClick={analyze} disabled={loading||!startDate||!endDate||endDate<startDate}><RefreshCw size={15} className={loading?"spin":""}/>{loading?"Menganalisis...":"Jalankan Analisa"}</button></div>
      </div>
      {error?<div className="form-error" role="alert">{error}</div>:null}{notice?<div className="form-notice" role="status">{notice}</div>:null}
    </section>

    {metrics?<>
      <div className="ai-result-meta"><span><Database size={14}/> Snapshot {metrics.datasetHash}</span><span><Clock3 size={14}/> {new Date(activeRun!.createdAt).toLocaleString("id-ID")}</span><StatusPill tone={activeRun!.status==="completed"?"green":"amber"}>{activeRun!.status==="completed"?"Analisis selesai":"Data terbatas"}</StatusPill></div>
      <div className="transaction-kpis ai-kpis">
        <article className="kpi-card"><span>Total pemasukan</span><b>{money(metrics.totals.income)}</b><small>{metrics.totals.transactionCount} transaksi terkonfirmasi</small></article>
        <article className="kpi-card"><span>Total pengeluaran</span><b>{money(metrics.totals.expense)}</b><small>Transaksi terkonfirmasi</small></article>
        <article className="kpi-card"><span>Selisih pemasukan</span><b>{money(metrics.totals.difference)}</b><small>Bukan laba bersih</small></article>
        <article className="kpi-card"><span>Kualitas data</span><b>{metrics.dataQuality.score}/100</b><small>{metrics.totals.activeDays} hari aktif</small></article>
      </div>
      <div className="ai-analysis-grid">
        <section className="panel"><div className="panel-heading"><div><h2>Perbandingan periode</h2><p>{dateLabel(metrics.filters.startDate)} sampai {dateLabel(metrics.filters.endDate)}</p></div>{comparison?.growthPct!==null&&comparison?.growthPct!==undefined?(comparison.growthPct>=0?<TrendingUp color="#0f9d8a"/>:<TrendingDown color="#d94b4b"/>):<Info/>}</div>
          <div className="ai-comparison-values"><div><small>Periode ini</small><b>{money(comparison!.currentIncome)}</b></div><div><small>Periode sebelumnya</small><b>{money(comparison!.previousIncome)}</b></div></div>
          <div className="ai-growth-row"><strong>{comparison!.growthPct===null?"N/A":`${comparison!.growthPct>=0?"+":""}${comparison!.growthPct.toFixed(1).replace(".",",")}%`}</strong><span>Perubahan {money(comparison!.delta)}</span></div>
          <small className="muted-copy">Pembanding: {dateLabel(comparison!.startDate)} sampai {dateLabel(comparison!.endDate)}. Jika nilai sebelumnya nol, persentase tidak dihitung.</small>
        </section>
        <section className="panel"><div className="panel-heading"><div><h2>Kelengkapan laporan</h2><p>Berdasarkan penanda laporan yang eksplisit</p></div><ShieldCheck/></div>
          {metrics.coverage.percentage===null?<div className="ai-no-coverage">Belum ada penanda laporan untuk menghitung coverage.</div>:<><div className="ai-coverage-number">{metrics.coverage.percentage.toFixed(1).replace(".",",")}%</div><div className="ai-progress"><span style={{width:`${metrics.coverage.percentage}%`}}/></div><div className="ai-coverage-stats"><span>Dilaporkan <b>{metrics.coverage.reportedPairs}</b></span><span>Belum lapor <b>{metrics.coverage.missingPairs}</b></span><span>Libur/tutup <b>{metrics.coverage.holidayPairs+metrics.coverage.closedPairs}</b></span></div></>}
        </section>
      </div>
      <section className="panel ai-trend-panel"><div className="panel-heading"><div><h2>Tren pendapatan harian</h2><p>Hanya transaksi terkonfirmasi. Hari tanpa transaksi tidak dianggap hari tutup.</p></div><StatusPill tone="blue">{metrics.daily.length} titik data</StatusPill></div>
        {metrics.daily.length?<div className="ai-daily-chart">{metrics.daily.slice(-31).map(day=><div className="ai-daily-bar" key={day.key} title={`${day.label}: ${money(day.income)}`}><span style={{height:`${Math.max(day.income?3:0,day.income/maxDaily*100)}%`}}/><small>{day.key.slice(8)}</small></div>)}</div>:<div className="ai-no-coverage">Belum ada data tren pada periode ini.</div>}
      </section>
      <section className="ai-insights-section"><div className="ai-section-heading"><div><h2>Insight dan rekomendasi</h2><p>Disusun dari aturan lokal yang dapat diuji ulang.</p></div><StatusPill tone="green">{insights.length} insight</StatusPill></div>
        <div className="ai-insights-list">{insights.map(item=><InsightCard key={item.id} insight={item} onFeedback={feedback}/>)}</div>
      </section>
      {metrics.dataQuality.notes.length?<section className="panel ai-quality-panel"><h3><AlertTriangle size={16}/> Catatan kualitas data</h3>{metrics.dataQuality.notes.map((note,i)=><p key={i}>{note}</p>)}</section>:null}
    </>:<section className="panel ai-empty-state"><span className="ai-empty-icon"><Sparkles size={26}/></span><h2>Analisis pendapatan siap dijalankan</h2><p>Pilih periode, lalu jalankan analisis. Mesin lokal akan membandingkan periode, menghitung kontribusi unit, mencari kandidat anomali, dan memeriksa penanda kelengkapan laporan.</p><div><CheckCircle2 size={15}/> Offline-first <CheckCircle2 size={15}/> Tidak mengirim chat mentah <CheckCircle2 size={15}/> Tidak mengubah transaksi</div></section>}

    <section className="panel ai-history-panel"><div className="panel-heading"><div><h2>Riwayat analisis</h2><p>Sepuluh analisis terakhir tersimpan di perangkat ini.</p></div><Clock3 size={17}/></div>
      {history?.length?<div className="ai-history-list">{history.map(run=><button key={run.id} className={selectedHistory===run.id?"active":""} onClick={()=>openHistory(run)}><span><b>{dateLabel(run.periodStart)} – {dateLabel(run.periodEnd)}</b><small>{run.unitId?units.find(u=>u.id===run.unitId)?.name??"Unit diarsipkan":"Semua unit"} · {run.engineType}</small></span><strong>{money(run.metricsSnapshot.totals.income)}</strong></button>)}</div>:<p className="muted-copy">Belum ada riwayat analisis.</p>}
    </section>
  </>;
}
