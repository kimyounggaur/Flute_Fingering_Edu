/** Print-only reference for the existing 3D flute fingering data. */
const SHEET_ID = "print3d-sheet";
const STYLE_ID = "print3d-style";
const OCT_LABELS = {1:"1옥타브 · 낮은 음",2:"2옥타브 · 가운데 음",3:"3옥타브 · 높은 음"};
const SHORT_KEYS = {
  thumbBb:"T♭",thumbB:"T",L1:"L1",L2:"L2",L3:"L3",gis:"G♯",bbSide:"B♭",tr1:"Tr1",tr2:"Tr2",
  R1:"R1",R2:"R2",R3:"R3",eb:"E♭",lowCis:"C♯",lowC:"C"
};
// Geometry retained from the previous app's print-only mini diagram. It is never shown in the learning UI.
const MINI_LAYOUT = [
  {k:"thumbBb", x:12, y:40, shape:"c", r:4.5},
  {k:"thumbB", x:27, y:40, shape:"c", r:6},
  {k:"L1", x:50, y:40, shape:"c", r:7},
  {k:"L2", x:68, y:40, shape:"c", r:7},
  {k:"L3", x:86, y:40, shape:"c", r:7},
  {k:"gis", x:97, y:57, shape:"e", rx:6, ry:4},
  {k:"bbSide", x:104, y:22, shape:"c", r:3.5},
  {k:"tr1", x:119, y:22, shape:"c", r:4},
  {k:"tr2", x:134, y:22, shape:"c", r:4},
  {k:"R1", x:112, y:40, shape:"c", r:7},
  {k:"R2", x:130, y:40, shape:"c", r:7},
  {k:"R3", x:148, y:40, shape:"c", r:7},
  {k:"eb", x:162, y:57, shape:"e", rx:6, ry:4},
  {k:"lowCis", x:176, y:40, shape:"c", r:5},
  {k:"lowC", x:191, y:40, shape:"c", r:5}
];
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g,ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch]);
const validImage = (source) => typeof source === "string" && source.length <= 2_000_000 && /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(source);
const entryId = ({note,altIndex}) => `${note.id}:${altIndex}`;
const entryKeys = ({note,altIndex}) => note.alt?.[altIndex]?.keys ?? note.keys;
const entryLabel = ({note,altIndex}) => note.alt?.[altIndex]?.name ?? "기본 운지";
const allEntries = notes => notes.map(note=>({note,altIndex:-1}));
function selectionEntry(notes, selection){
  const id = typeof selection === "string" ? selection : selection?.noteId ?? selection?.id ?? selection?.note?.id;
  const note = notes.find(n=>n.id===id) ?? notes[0];
  if(!note) return null;
  const alt = Number(selection?.altIndex ?? selection?.alt ?? -1);
  return {note,altIndex:Number.isInteger(alt) && note.alt?.[alt] ? alt : -1};
}
function miniDiagram(entry,keyIds){
  const set = new Set(entryKeys(entry));
  const shapes = MINI_LAYOUT.filter(m=>keyIds.includes(m.k)).map(m=>{
    const fill = set.has(m.k) ? "#20283a" : "#fff";
    const style = ` fill="${fill}" stroke="#20283a" stroke-width="1.2"`;
    return m.shape === "c" ? `<circle cx="${m.x}" cy="${m.y}" r="${m.r}"${style}/>` : `<ellipse cx="${m.x}" cy="${m.y}" rx="${m.rx}" ry="${m.ry}"${style}/>`;
  }).join("");
  return `<svg viewBox="0 0 200 66" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"><line x1="8" y1="40" x2="196" y2="40" stroke="#cbd5e1" stroke-width="2.5" stroke-linecap="round"/><line x1="38" y1="28" x2="38" y2="52" stroke="#cbd5e1" stroke-width="1"/>${shapes}</svg>`;
}
function printLegend(keyIds, ariaFinger){
  return `<div class="p3-legend"><p>3D 이미지의 색이 표시된 키 / 도식의 ● 누름 · ○ 뗌. 각 카드 아래 눌러야 할 키를 확인하세요.</p><div class="p3-legend-grid">${keyIds.map(k=>`<span><b>${escapeHtml(SHORT_KEYS[k]??k)}</b> ${escapeHtml(ariaFinger[k]??k)}</span>`).join("")}</div></div>`;
}
/** HTML generator shared by the print controller and the node checks.
 * instrument: 플루트가 아닐 때 {name, about} — 제목과 꼬리말에 쓴다. */
export function buildPrintMarkup({notes,keyIds,ariaFinger,selection=null,kind="all",snapshots=new Map(),instrument=null}){
  const selected = kind === "current" ? selectionEntry(notes,selection) : null;
  const entries = selected ? [selected] : allEntries(notes);
  const octaves = [...new Set(entries.map(e=>e.note.oct))];
  const legend = printLegend(keyIds,ariaFinger);
  return octaves.map((oct,page)=>{
    const octaveEntries = entries.filter(e=>e.note.oct===oct);
    const cards = octaveEntries.map(entry=>{
      const {note,altIndex}=entry;
      const keys=new Set(entryKeys(entry));
      const pressed=keyIds.filter(k=>keys.has(k));
      const pressedText=pressed.map(k=>escapeHtml(SHORT_KEYS[k]??k)).join(" · ")||"없음";
      const exactText=pressed.map(k=>ariaFinger[k]??k).join(", ")||"없음";
      const snapshot=snapshots.get(entryId(entry));
      const hasSnapshot=validImage(snapshot);
      const name=`${note.ko} ${note.name} · ${entryLabel(entry)}`;
      return `<article class="p3-card${selected?' p3-current-card':''}" data-note="${escapeHtml(note.id)}" data-alt-index="${altIndex}">
  <div class="p3-name"><strong>${escapeHtml(note.ko)} <small>${escapeHtml(note.name)}</small></strong><span>${escapeHtml(entryLabel(entry))}</span></div>
  <div class="p3-picture${hasSnapshot?' p3-rendered':' p3-fallback'}">${hasSnapshot?`<img src="${snapshot}" alt="${escapeHtml(name)} 3D 운지" decoding="sync">`:miniDiagram(entry,keyIds)}<span class="p3-picture-type">${hasSnapshot?'3D 캡처':'운지 도식'}</span></div>
  <div class="p3-keys" aria-label="누르는 키: ${escapeHtml(exactText)}"><b>누름</b> ${pressedText}</div>
  ${selected?`<p class="p3-exact">${escapeHtml(exactText)}</p>${note.tip?`<p class="p3-tip">${escapeHtml(note.tip)}</p>`:""}`:""}
</article>`;
    }).join("");
    const range=octaveEntries.length>1?`${octaveEntries[0].note.name}–${octaveEntries.at(-1).note.name}`:octaveEntries[0].note.name;
    const family = escapeHtml(instrument?.name ?? "플루트");
    const title = selected ? `${family} 3D 운지 · 현재 음` : `${family} ${instrument?"":"표준 "}운지표 · ${notes.length}음`;
    const basis = instrument ? `${family}(${escapeHtml(instrument.about)})` : "C풋 플루트 기준";
    return `<section class="p3-page${selected?' p3-current-page':''}" data-octave="${oct}"><div class="p3-title"><h1>${title}</h1><div>${escapeHtml(OCT_LABELS[oct]??`${oct}옥타브`)} · ${escapeHtml(range)}${selected?'':` · ${page+1}/${octaves.length}`}</div></div>${legend}<div class="p3-grid">${cards}</div><p class="p3-source">플루트 운지법 배우기 · ${basis} · 3D 손 자세는 학습용 근사 모델 · 운지 데이터: flutetunes.com / Woodwind Fingering Guide 교차 검증</p></section>`;
  }).join("");
}
const CSS = `
#${SHEET_ID}{display:none!important}
@media print {
 @page {size:A4 portrait;margin:10mm 11mm}
 html,body{height:auto!important;min-height:0!important;width:auto!important;overflow:visible!important;background:#fff!important;color:#20283a!important;margin:0!important;padding:0!important}
 body > :not(#${SHEET_ID}){display:none!important}
 #${SHEET_ID}{display:block!important;width:100%!important;color:#20283a;background:#fff;font-family:"Noto Sans KR","Malgun Gothic","Apple SD Gothic Neo",Arial,sans-serif;line-height:1.25;print-color-adjust:exact;-webkit-print-color-adjust:exact}
 #${SHEET_ID} *{box-sizing:border-box;letter-spacing:normal}
 .p3-page{break-after:page;page-break-after:always;break-inside:avoid-page;page-break-inside:avoid}
 .p3-page:last-child{break-after:auto;page-break-after:auto}
 .p3-title{border-bottom:1pt solid #20283a;padding-bottom:1.5mm;margin-bottom:1.6mm}
 .p3-title h1{font-size:15pt;line-height:1.15;margin:0 0 1mm;font-weight:800}
 .p3-title div{font-size:9pt;font-weight:700}
 .p3-legend{margin-bottom:2mm;border-bottom:.5pt solid #b9c3cf;padding-bottom:1.4mm;font-size:7pt;line-height:1.25}
 .p3-legend p{margin:0 0 1mm;font-size:7.5pt;font-weight:700}
 .p3-legend-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:.3mm 2mm}
 .p3-legend-grid span{min-width:0;overflow-wrap:anywhere}
 .p3-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.4mm 2mm}
 .p3-card{border:.6pt solid #b9c3cf;border-radius:1.5mm;padding:1.2mm 1.8mm;break-inside:avoid;page-break-inside:avoid;min-width:0;min-height:29mm}
 .p3-name{display:flex;justify-content:space-between;align-items:baseline;gap:1mm;font-size:9pt;white-space:normal;margin-bottom:.8mm}
 .p3-name small{font-size:8pt;font-weight:500;color:#45546a}
 .p3-name span{font-size:6.7pt;font-weight:500;text-align:right;color:#45546a}
 .p3-picture{position:relative;height:17mm;width:100%;display:flex;justify-content:center;align-items:center;overflow:hidden}
 .p3-picture img{display:block;width:100%;height:100%;object-fit:contain}
 .p3-picture svg{display:block;width:100%;height:100%}
 .p3-picture-type{position:absolute;right:0;bottom:0;font-size:5.8pt;background:#fff;color:#45546a;padding:0 .7mm;line-height:1.2}
 .p3-keys{font-size:7.4pt;line-height:1.32;margin-top:.6mm;overflow-wrap:anywhere}
 .p3-keys b{font-size:7pt;border:.4pt solid #20283a;border-radius:.8mm;padding:.1mm .7mm;margin-right:1mm}
 .p3-source{font-size:6.8pt;color:#45546a;margin-top:2mm;line-height:1.2}
 .p3-current-page .p3-grid{display:block}
 .p3-current-card{padding:4mm;margin-top:5mm}
 .p3-current-card .p3-name{font-size:17pt;border-bottom:.6pt solid #b9c3cf;padding-bottom:2mm}
 .p3-current-card .p3-name small{font-size:13pt}
 .p3-current-card .p3-name span{font-size:10pt}
 .p3-current-card .p3-picture{height:90mm;margin:3mm 0}
 .p3-current-card .p3-keys{font-size:11pt;margin:3mm 0}
 .p3-current-card .p3-keys b{font-size:10pt}
 .p3-exact,.p3-tip{font-size:10pt;line-height:1.5;margin:3mm 0 0}
 .p3-tip{border-top:.6pt solid #b9c3cf;padding-top:2mm}
}
`;
/**
 * @param {{notes:Array,keyIds:Array,ariaFinger:Object,keyGroup?:Object,instrument?:{name:string,about:string},capture?:Function,getSelection?:Function,beforePrepare?:Function,afterPrepare?:Function,onStatus?:Function}} props
 * The live viewer owns its state and its capture routine; this controller only renders printable references.
 */
export function createPrint3d({notes,keyIds,ariaFinger,instrument=null,capture,getSelection=()=>null,beforePrepare=()=>undefined,afterPrepare=()=>{},onStatus=()=>{}}){
  const style=document.createElement("style");style.id=STYLE_ID;style.textContent=CSS;document.head.appendChild(style);
  const sheet=document.createElement("div");sheet.id=SHEET_ID;document.body.appendChild(sheet);
  let preparing=false;
  const render = (kind="all",selection=null,snapshots=new Map()) => {
    sheet.setAttribute("aria-label",`${instrument?.name ?? "플루트"} 인쇄용 운지표`);
    sheet.innerHTML=buildPrintMarkup({notes,keyIds,ariaFinger,instrument,kind,selection,snapshots});
  };
  // Ctrl+P and browser menu always see content, including engines that fire beforeprint after changing layout.
  render();
  const reset = () => {if(!preparing) render();};
  window.addEventListener("afterprint",reset);
  async function prepare(kind){
    if(preparing) return false;
    preparing=true;
    let selection=null,prepared=0,status="";
    try{
      selection=kind==="current"?getSelection():null;
      const selected=kind==="current"?selectionEntry(notes,selection):null;
      const entries=selected?[selected]:allEntries(notes);
      const snapshots=new Map();
      // Always generate a complete text/diagram reference first. If WebGL fails part-way, only failed cards fall back.
      render(kind,selection);
      onStatus("인쇄용 운지표를 준비하고 있어요…");
      if(typeof capture==="function"){
        let token; let armed=false; let bytes=0;
        try{
          token=beforePrepare(); armed=true;
          // Returning false allows the caller to decline captures without interrupting the prepared print reference.
          if(token!==false){
            for(const entry of entries){
              try{
                const source=capture(entry.note.id,entry.altIndex);
                if(validImage(source)&&bytes+source.length<=10_000_000){snapshots.set(entryId(entry),source);bytes+=source.length;}
              }catch(error){/* hardware failure is handled by the fallback for this note */}
            }
          }
        }catch(error){/* caller may not yet have an initialized WebGL viewer */}
        finally{if(armed){try{afterPrepare(token);}catch(error){/* leave text/diagram reference available */}}}
      }
      prepared=snapshots.size;
      render(kind,selection,snapshots);
      // Decode captured images before invoking the native print dialog; otherwise blank rectangles may print.
      const images=[...sheet.querySelectorAll("img")];
      await Promise.all(images.map(image=>image.decode?.().catch(()=>{
        const entry=entries.find(e=>e.note.id===image.closest(".p3-card")?.dataset.note);
        if(entry){snapshots.delete(entryId(entry));prepared=snapshots.size;}
      })));
      if(prepared!==images.length)render(kind,selection,snapshots);
      status=prepared===entries.length?"3D 운지표 인쇄 준비 완료":prepared?`3D 캡처 ${prepared}개 준비 · 나머지는 운지 도식으로 인쇄합니다.`:"운지 도식과 키 설명으로 인쇄합니다.";
      onStatus(status);
      preparing=false;
      window.print();
      return true;
    }catch(error){
      // Printing unsupported or blocked: restore default native-print content and let the caller display status.
      render();onStatus("인쇄를 시작하지 못했어요. 브라우저의 인쇄 메뉴로 다시 시도해 주세요.");return false;
    }finally{preparing=false;}
  }
  return {
    printAll:()=>prepare("all"),printCurrent:()=>prepare("current"),
    /** 악기를 바꿨을 때: 그 악기의 운지표로 다시 만든다 */
    setData(next){({notes,keyIds,instrument=null}=next);render();},
    get preparing(){return preparing;},
    destroy(){window.removeEventListener("afterprint",reset);style.remove();sheet.remove();}
  };
}
