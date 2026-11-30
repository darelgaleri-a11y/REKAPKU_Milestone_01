import { useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Activity, AlertTriangle, BarChart3, CheckCircle2, ChevronDown, Clock3, Database, Info, RefreshCw, ShieldCheck, Sparkles, TrendingDown, TrendingUp } from "lucide-react";
import PageHeader from "../../components/PageHeader";
import StatusPill from "../../components/StatusPill";
import { db } from "../../lib/db";
import { CLOUD_AI_POLICY_VERSION, cloudSignIn, cloudSignOut, getCloudStatus, invokeCloudGateway, isCloudConfigured, minimizeMetrics, revokeCloudConsent, saveCloudConsent, type CloudStatus } from "../../lib/supabaseCloud";
import { cloudResponseSchema } from "./cloudSchema";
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
    <div className="ai-insight-top"><span className={`ai-insight-icon ${insight.severity}`}><Icon size={17}/></span><div className="ai-insight-heading"><StatusPill tone={insight.severity==="important"?"red":insight.severity==="watch"?"amber":"blue"}>{insight.severity==="important"?"Penting":insight.severity==="watch"?"Perlu diperiksa":"Informasi"}</StatusPill><h3>{insight.title}</h3></div><span className="ai-confidence">{Math.round(insight.confidence*100)}%<small>{insight.origin==="cloud"?"confidence · cloud":"confidence · lokal"}</small></span></div>
    <p>{insight.summary}</p>
    <div className="ai-recommendation"><b>Rekomendasi</b><span>{insight.recommendation}</span></div>
    <button className="ai-evidence-toggle" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded}>{expanded?"Sembunyikan bukti":"Lihat data pendukung"}<ChevronDown size={14}/></button>
    {expanded?<div className="ai-evidence"><b>{insight.origin==="cloud"?"Jejak validasi":"Bukti angka"}</b><dl>{Object.entries(insight.evidence).map(([key,value])=><div key={key}><dt>{key.replaceAll("_"," ")}</dt><dd>{typeof value==="number"&&/total|income|expense|delta|median/.test(key)?money(value):String(value??"N/A")}</dd></div>)}</dl><small>Batasan: {insight.limitations}</small></div>:null}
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
  const [cloudStatus,setCloudStatus]=useState<CloudStatus|null>(null);
  const [cloudEmail,setCloudEmail]=useState("");
  const [cloudPassword,setCloudPassword]=useState("");
  const [cloudBusy,setCloudBusy]=useState(false);
  const [cloudError,setCloudError]=useState("");
  const [cloudNotice,setCloudNotice]=useState("");
  const [consentConfirmed,setConsentConfirmed]=useState(false);
  const [cloudSummary,setCloudSummary]=useState("");
  const [cloudOnline,setCloudOnline]=useState(navigator.onLine);

  async function refreshCloudStatus(){
    try{setCloudStatus(await getCloudStatus());setCloudError("");}
    catch(e){setCloudError(e instanceof Error?e.message:"Status Cloud AI tidak dapat dibaca.");}
  }
  useEffect(()=>{
    void refreshCloudStatus();
    const update=()=>setCloudOnline(navigator.onLine);
    window.addEventListener("online",update);window.addEventListener("offline",update);
    return ()=>{window.removeEventListener("online",update);window.removeEventListener("offline",update);};
  },[]);

  async function loginCloud(){
    setCloudBusy(true);setCloudError("");setCloudNotice("");
    try{await cloudSignIn(cloudEmail,cloudPassword);setCloudPassword("");await refreshCloudStatus();setCloudNotice("Login Supabase berhasil.");}
    catch(e){setCloudError(e instanceof Error?e.message:"Login gagal.");}
    finally{setCloudBusy(false);}
  }
  async function logoutCloud(){
    setCloudBusy(true);setCloudError("");setCloudNotice("");
    try{await cloudSignOut();setCloudStatus(await getCloudStatus());setCloudNotice("Sesi cloud telah diakhiri.");}
    catch(e){setCloudError(e instanceof Error?e.message:"Logout gagal.");}
    finally{setCloudBusy(false);}
  }
  async function enableCloudConsent(){
    setCloudBusy(true);setCloudError("");setCloudNotice("");
    try{await saveCloudConsent();setConsentConfirmed(false);await refreshCloudStatus();setCloudNotice("Persetujuan Cloud AI organisasi aktif.");}
    catch(e){setCloudError(e instanceof Error?e.message:"Persetujuan gagal disimpan.");}
    finally{setCloudBusy(false);}
  }
  async function disableCloudConsent(){
    setCloudBusy(true);setCloudError("");setCloudNotice("");
    try{await revokeCloudConsent();await refreshCloudStatus();setCloudNotice("Persetujuan Cloud AI telah dicabut.");}
    catch(e){setCloudError(e instanceof Error?e.message:"Pencabutan gagal.");}
    finally{setCloudBusy(false);}
  }
  async function analyzeWithCloud(){
    if(!activeRun) return;
    setCloudBusy(true);setCloudError("");setCloudNotice("");setCloudSummary("");
    try{
      const raw=await invokeCloudGateway(minimizeMetrics(activeRun.metricsSnapshot));
      const parsed=cloudResponseSchema.safeParse(raw);
      if(!parsed.success) throw new Error("Respons AI ditolak karena tidak sesuai schema atau memuat klaim angka yang tidak tervalidasi.");
      const result=parsed.data;
      const createdAt=new Date().toISOString();
      const cloudInsights=result.insights.map((item)=>({
        id:crypto.randomUUID(),runId:activeRun.id,origin:"cloud" as const,cloudInsightId:item.id,
        type:item.type,title:item.title,summary:item.summary,severity:item.severity,
        confidence:activeRun.metricsSnapshot.dataQuality.confidence,
        evidence:{dataset_hash:activeRun.metricsSnapshot.datasetHash,evidence_source:"validated_local_metrics_snapshot"},
        recommendation:item.recommendation,limitations:item.limitations,feedback:null,createdAt
      }));
      await db.transaction("rw",db.analysisRuns,db.analysisInsights,async()=>{
        await db.analysisRuns.update(activeRun.id,{engineType:"cloud_llm",modelName:result.model_name,promptVersion:result.prompt_version,cloudRunId:result.cloud_run_id,cloudSummary:result.summary});
        await db.analysisInsights.bulkAdd(cloudInsights);
      });
      setActiveRun({...activeRun,engineType:"cloud_llm",modelName:result.model_name,promptVersion:result.prompt_version,cloudRunId:result.cloud_run_id,cloudSummary:result.summary});
      setCloudSummary(result.summary);setInsights(current=>[...current,...cloudInsights]);
      setCloudNotice("Penjelasan AI cloud berhasil divalidasi dan disimpan pada riwayat lokal serta server.");
      await refreshCloudStatus();
    }catch(e){setCloudError(e instanceof Error?e.message:"Analisis Cloud AI gagal.");}
    finally{setCloudBusy(false);}
  }

  async function analyze(){
    setLoading(true);setError("");setNotice("");
    try{const result=await runLocalAnalysis({startDate,endDate,unitId:unitId||undefined});setActiveRun(result.run);setInsights(result.insights);setCloudSummary("");setSelectedHistory(result.run.id);setNotice("Analisis lokal selesai. Tidak ada data transaksi yang dikirim ke layanan AI cloud.");}
    catch(e){setError(e instanceof Error?e.message:"Analisis gagal dijalankan.");}
    finally{setLoading(false);}
  }
  async function openHistory(run:StoredAnalysisRun){setSelectedHistory(run.id);setActiveRun(run);setInsights(await listRunInsights(run.id));setCloudSummary(run.cloudSummary??"");setError("");setNotice("Menampilkan hasil analisis tersimpan.");}
  async function feedback(id:string,value:"helpful"|"not_accurate"){
    try{
      const target=insights.find(item=>item.id===id);
      if(target?.origin==="cloud"&&target.cloudInsightId){
        const { submitCloudInsightFeedback } = await import("../../lib/supabaseCloud");
        await submitCloudInsightFeedback(target.cloudInsightId,value);
      }
      await submitInsightFeedback(id,value);setInsights(current=>current.map(item=>item.id===id?{...item,feedback:value}:item));
    }
    catch(e){setError(e instanceof Error?e.message:"Feedback gagal disimpan.");}
  }
  const metrics=activeRun?.metricsSnapshot;
  const maxDaily=Math.max(1,...(metrics?.daily.map(d=>d.income)??[]));
  const comparison=metrics?.comparison;

  return <>
    <PageHeader title="AI Analisa Pendapatan" description="Analisis lokal berbasis transaksi terkonfirmasi. Angka dihitung oleh analytics engine, bukan oleh model generatif." actions={<StatusPill tone="green">Local analytics · Offline</StatusPill>}/>
    <section className="panel cloud-ai-panel">
      <div className="panel-heading"><div><h2><Sparkles size={16}/> AI Cloud opsional</h2><p>Penjelasan kualitatif melalui Supabase Edge Function. Analisis lokal tetap berjalan tanpa cloud.</p></div><StatusPill tone={cloudStatus?.consentEnabled?"green":"amber"}>{cloudStatus?.consentEnabled?"Consent aktif":"Opt-in · nonaktif"}</StatusPill></div>
      {!isCloudConfigured()?<div className="cloud-config-warning"><b>Konfigurasi belum tersedia.</b><span>Tambahkan VITE_SUPABASE_URL dan VITE_SUPABASE_ANON_KEY pada file .env.local. Kunci provider AI hanya disimpan di Supabase Edge Function Secrets.</span></div>:null}
      {cloudStatus?.authenticated? <div className="cloud-session-row"><span><b>{cloudStatus.email??"Akun Supabase"}</b><small>Role: {cloudStatus.role??"tidak diketahui"} · sesi terautentikasi</small></span><button className="button secondary" onClick={logoutCloud} disabled={cloudBusy}>Keluar</button></div>:
        <div className="cloud-login-grid"><label className="field"><span>Email Supabase</span><input type="email" autoComplete="username" value={cloudEmail} onChange={e=>setCloudEmail(e.target.value)} placeholder="admin@organisasi.id"/></label><label className="field"><span>Password</span><input type="password" autoComplete="current-password" value={cloudPassword} onChange={e=>setCloudPassword(e.target.value)} placeholder="Password akun"/></label><div className="cloud-login-action"><button className="button secondary" onClick={loginCloud} disabled={!cloudStatus?.configured||cloudBusy||!cloudEmail.trim()||!cloudPassword}>Login Supabase</button></div></div>}
      {cloudStatus?.authenticated&&cloudStatus.canManageConsent&&!cloudStatus.consentEnabled?<div className="cloud-consent-box">
        <b>Persetujuan organisasi diperlukan</b>
        <p>Penyedia AI: OpenAI melalui backend REKAPKU. Jika diaktifkan, hanya agregat keuangan berikut yang dikirim: rentang tanggal, total pemasukan/pengeluaran, tren harian, kontribusi unit dengan label anonim, coverage, kualitas data, dan hash dataset. Pemrosesan tunduk pada ketentuan layanan API penyedia.</p>
        <p><b>Tidak dikirim:</b> chat WhatsApp mentah, nomor telepon, nama pengirim, catatan transaksi, lampiran, atau nama asli unit usaha.</p>
        <label className="cloud-consent-check"><input type="checkbox" checked={consentConfirmed} onChange={e=>setConsentConfirmed(e.target.checked)}/> Saya menyetujui pemrosesan agregat keuangan oleh penyedia AI eksternal sesuai kebijakan {CLOUD_AI_POLICY_VERSION}. Persetujuan dapat dicabut kapan saja.</label>
        <button className="button primary" onClick={enableCloudConsent} disabled={!consentConfirmed||cloudBusy}>Aktifkan Cloud AI untuk organisasi</button>
      </div>:null}
      {cloudStatus?.authenticated&&!cloudStatus.canManageConsent&&!cloudStatus.consentEnabled?<p className="cloud-muted">Persetujuan Cloud AI belum aktif. Minta owner/admin organisasi mengaktifkannya.</p>:null}
      {cloudStatus?.authenticated&&cloudStatus.consentEnabled?<div className="cloud-consent-active"><span><b>Persetujuan aktif</b><small>Versi {cloudStatus.policyVersion} · {cloudStatus.consentedAt?new Date(cloudStatus.consentedAt).toLocaleString("id-ID"):"waktu tidak tersedia"}</small></span>{cloudStatus.canManageConsent?<button className="button danger-outline" onClick={disableCloudConsent} disabled={cloudBusy}>Cabut persetujuan</button>:null}</div>:null}
      {cloudError?<div className="form-error" role="alert">{cloudError}</div>:null}{cloudNotice?<div className="form-notice" role="status">{cloudNotice}</div>:null}
      <small className="cloud-security-note">Cloud AI nonaktif secara default. Pengiriman memerlukan login, persetujuan owner/admin, koneksi internet, dan validasi gateway. Tidak ada fungsi untuk mengubah transaksi.</small>
    </section>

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
      {cloudSummary?<section className="panel cloud-summary-panel"><div className="panel-heading"><div><h2><Sparkles size={16}/> Penjelasan AI Cloud</h2><p>Penjelasan kualitatif · angka tetap bersumber dari analytics engine lokal.</p></div><StatusPill tone="green">Tervalidasi</StatusPill></div><p>{cloudSummary}</p>{activeRun?.modelName?<small>Model: {activeRun.modelName} · Prompt: {activeRun.promptVersion}</small>:null}</section>:null}
      <section className="ai-insights-section"><div className="ai-section-heading"><div><h2>Insight dan rekomendasi</h2><p>Angka dihitung lokal; penjelasan cloud bersifat kualitatif dan opsional.</p></div><div className="cloud-run-actions"><StatusPill tone="green">{insights.length} insight</StatusPill><button className="button secondary" onClick={analyzeWithCloud} disabled={!activeRun||!cloudOnline||!cloudStatus?.authenticated||!cloudStatus.consentEnabled||cloudBusy}>{cloudBusy?"Memproses...":"Jelaskan dengan AI Cloud"}</button></div></div>
        <div className="ai-insights-list">{insights.map(item=><InsightCard key={item.id} insight={item} onFeedback={feedback}/>)}</div>
      </section>
      {metrics.dataQuality.notes.length?<section className="panel ai-quality-panel"><h3><AlertTriangle size={16}/> Catatan kualitas data</h3>{metrics.dataQuality.notes.map((note,i)=><p key={i}>{note}</p>)}</section>:null}
    </>:<section className="panel ai-empty-state"><span className="ai-empty-icon"><Sparkles size={26}/></span><h2>Analisis pendapatan siap dijalankan</h2><p>Pilih periode, lalu jalankan analisis. Mesin lokal akan membandingkan periode, menghitung kontribusi unit, mencari kandidat anomali, dan memeriksa penanda kelengkapan laporan.</p><div><CheckCircle2 size={15}/> Offline-first <CheckCircle2 size={15}/> Tidak mengirim chat mentah <CheckCircle2 size={15}/> Tidak mengubah transaksi</div></section>}

    <section className="panel ai-history-panel"><div className="panel-heading"><div><h2>Riwayat analisis</h2><p>Sepuluh analisis terakhir tersimpan di perangkat ini.</p></div><Clock3 size={17}/></div>
      {history?.length?<div className="ai-history-list">{history.map(run=><button key={run.id} className={selectedHistory===run.id?"active":""} onClick={()=>openHistory(run)}><span><b>{dateLabel(run.periodStart)} – {dateLabel(run.periodEnd)}</b><small>{run.unitId?units.find(u=>u.id===run.unitId)?.name??"Unit diarsipkan":"Semua unit"} · {run.engineType}</small></span><strong>{money(run.metricsSnapshot.totals.income)}</strong></button>)}</div>:<p className="muted-copy">Belum ada riwayat analisis.</p>}
    </section>
  </>;
}
