import type { ReportData, ReportBucket, UnitReport } from "./reportRepository";

type CellValue = string | number | null;
type SheetSpec = { name: string; rows: CellValue[][]; currencyColumns?: number[]; widths?: number[]; autoFilter?: boolean };
const encoder = new TextEncoder();

function xmlEscape(value: string): string {
  return value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;");
}
function colName(index: number): string {
  let n=index+1, out="";
  while(n>0){const rem=(n-1)%26;out=String.fromCharCode(65+rem)+out;n=Math.floor((n-1)/26);}
  return out;
}
function sheetXml(spec: SheetSpec): string {
  const rows = spec.rows.length ? spec.rows : [["Tidak ada data"]];
  const maxCols = Math.max(1,...rows.map((r)=>r.length));
  const lastCell = `${colName(maxCols-1)}${rows.length}`;
  const colXml = spec.widths?.length
    ? `<cols>${spec.widths.map((width,index)=>`<col min="${index+1}" max="${index+1}" width="${width}" customWidth="1"/>`).join("")}</cols>`
    : "";
  const rowXml = rows.map((row,rowIndex)=>{
    const cells = row.map((value,colIndex)=>{
      if(value===null || value===undefined || value==="") return "";
      const ref=`${colName(colIndex)}${rowIndex+1}`;
      const isHeader=rowIndex===0;
      const isCurrency=spec.currencyColumns?.includes(colIndex) && typeof value==="number";
      const style=isHeader?1:(isCurrency?2:0);
      if(typeof value==="number" && Number.isFinite(value)){
        return `<c r="${ref}" s="${style}"><v>${value}</v></c>`;
      }
      return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(String(value))}</t></is></c>`;
    }).join("");
    return `<row r="${rowIndex+1}">${cells}</row>`;
  }).join("");
  const filter = spec.autoFilter && rows.length>1 ? `<autoFilter ref="A1:${lastCell}"/>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetFormatPr defaultRowHeight="18"/>${colXml}<sheetData>${rowXml}</sheetData>${filter}</worksheet>`;
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xedb88320^(c>>>1)):(c>>>1);table[n]=c>>>0;}
  return table;
})();
function crc32(bytes: Uint8Array): number {
  let crc=0xffffffff;
  for(const byte of bytes) crc=crcTable[(crc^byte)&0xff]^(crc>>>8);
  return (crc^0xffffffff)>>>0;
}
function u16(value:number): Uint8Array { const a=new Uint8Array(2);new DataView(a.buffer).setUint16(0,value,true);return a; }
function u32(value:number): Uint8Array { const a=new Uint8Array(4);new DataView(a.buffer).setUint32(0,value>>>0,true);return a; }
function concat(parts:Uint8Array[]):Uint8Array {
  const size=parts.reduce((n,p)=>n+p.length,0), out=new Uint8Array(size);let offset=0;
  for(const part of parts){out.set(part,offset);offset+=part.length;}return out;
}
function dosStamp(date=new Date()):{time:number;date:number}{
  return {time:(date.getHours()<<11)|(date.getMinutes()<<5)|Math.floor(date.getSeconds()/2),
    date:((Math.max(1980,date.getFullYear())-1980)<<9)|((date.getMonth()+1)<<5)|date.getDate()};
}
function zipStore(files:{name:string;content:string}[]):Uint8Array {
  const local:Uint8Array[]=[], central:Uint8Array[]=[];
  let offset=0;
  const stamp=dosStamp();
  for(const file of files){
    const name=encoder.encode(file.name), data=encoder.encode(file.content), crc=crc32(data);
    const header=concat([
      u32(0x04034b50),u16(20),u16(0x0800),u16(0),u16(stamp.time),u16(stamp.date),
      u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),name
    ]);
    local.push(header,data);
    const centralHeader=concat([
      u32(0x02014b50),u16(20),u16(20),u16(0x0800),u16(0),u16(stamp.time),u16(stamp.date),
      u32(crc),u32(data.length),u32(data.length),u16(name.length),u16(0),u16(0),
      u16(0),u16(0),u32(0),u32(offset),name
    ]);
    central.push(centralHeader);
    offset+=header.length+data.length;
  }
  const centralBytes=concat(central), localBytes=concat(local);
  const end=concat([u32(0x06054b50),u16(0),u16(0),u16(files.length),u16(files.length),
    u32(centralBytes.length),u32(localBytes.length),u16(0)]);
  return concat([localBytes,centralBytes,end]);
}

function makeSheets(data:ReportData):SheetSpec[] {
  const money = (v:number)=>v;
  const bucketRows=(rows:ReportBucket[])=>[
    ["Periode / Kelompok","Pemasukan (Rp)","Pengeluaran (Rp)","Selisih (Rp)","Jumlah transaksi"],
    ...rows.map(r=>[r.label,money(r.income),money(r.expense),money(r.net),r.count])
  ];
  return [
    {name:"Ringkasan",rows:[
      ["Indikator","Nilai"],
      ["Periode",`${data.filters.startDate} s.d. ${data.filters.endDate}`],
      ["Filter unit",data.filters.unitName||"Semua unit"],
      ["Total pemasukan (Rp)",data.totals.income],
      ["Total pengeluaran (Rp)",data.totals.expense],
      ["Selisih pemasukan-pengeluaran (Rp)",data.totals.net],
      ["Jumlah transaksi",data.totals.count],
      ["Hari aktif",data.totals.activeDays],
      ["Rata-rata pemasukan per hari aktif (Rp)",Math.round(data.totals.averageIncomePerActiveDay)],
      ["Dibuat pada",data.generatedAt],
      ["Catatan","Selisih bukan laba bersih. Hanya transaksi terkonfirmasi dan tidak diarsipkan yang dihitung."]
    ],currencyColumns:[1],widths:[48,76]},
    {name:"Harian",rows:bucketRows(data.daily),currencyColumns:[1,2,3],widths:[18,22,22,22,18],autoFilter:true},
    {name:"Bulanan",rows:bucketRows(data.monthly),currencyColumns:[1,2,3],widths:[18,22,22,22,18],autoFilter:true},
    {name:"Tahunan",rows:bucketRows(data.yearly),currencyColumns:[1,2,3],widths:[18,22,22,22,18],autoFilter:true},
    {name:"Per Unit",rows:[
      ["Unit usaha","Pemasukan (Rp)","Pengeluaran (Rp)","Selisih (Rp)","Transaksi","Kontribusi pemasukan (%)"],
      ...data.units.map((r:UnitReport)=>[r.label,r.income,r.expense,r.net,r.count,Number((r.contribution*100).toFixed(2))])
    ],currencyColumns:[1,2,3],widths:[32,22,22,22,14,28],autoFilter:true},
    {name:"Kategori",rows:bucketRows(data.categories),currencyColumns:[1,2,3],widths:[32,22,22,22,18],autoFilter:true},
    {name:"Transaksi",rows:[
      ["ID Transaksi","ID Item Impor","ID Pesan Sumber","Tanggal","Unit","Jenis","Kategori","Nominal (Rp)","Metode","Catatan","Sumber","Status"],
      ...data.transactions.map(t=>[t.id,t.importItemId||"",t.sourceMessageId||"",t.date,t.unitName,t.type==="income"?"Pemasukan":"Pengeluaran",t.category,t.amount,t.paymentMethod,t.description,t.source,t.status])
    ],currencyColumns:[7],widths:[38,38,38,16,28,18,24,22,18,42,16,16],autoFilter:true}
  ];
}

export function createXlsxBlob(data:ReportData):Blob {
  const sheets=makeSheets(data);
  const sheetOverrides=sheets.map((_,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("");
  const workbookSheets=sheets.map((s,i)=>`<sheet name="${xmlEscape(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join("");
  const sheetRels=sheets.map((_,i)=>`<Relationship Id="rId${i+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join("");
  const files=[
    {name:"[Content_Types].xml",content:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheetOverrides}</Types>`},
    {name:"_rels/.rels",content:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`},
    {name:"xl/workbook.xml",content:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets>${workbookSheets}</sheets></workbook>`},
    {name:"xl/_rels/workbook.xml.rels",content:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheetRels}<Relationship Id="rId${sheets.length+1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`},
    {name:"xl/styles.xml",content:`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0;[Red](#,##0)"/></numFmts><fonts count="2"><font><sz val="10"/><name val="Aptos"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="10"/><name val="Aptos"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF142B45"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`},
    ...sheets.map((sheet,index)=>({name:`xl/worksheets/sheet${index+1}.xml`,content:sheetXml(sheet)}))
  ];
  const bytes=zipStore(files);
  return new Blob([bytes.buffer as ArrayBuffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
}
