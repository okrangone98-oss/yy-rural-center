window.PDModule = (function(){
  let PD = [];
  let currentYear = "2026";
  let currentProject = "전체";
  const openKeys = new Set();

  function init(){
    const cfg = window.SHEET_CONFIG?.pd || {};
    if(!cfg["2026"] || cfg["2026"].startsWith("PASTE_")) currentYear = "2025";

    buildYearTabs();
    bindAccordion();
    load(currentYear);
  }

  function esc(value){
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function buildYearTabs(){
    const yearWrap = document.getElementById("pd-year-tabs");
    if(!yearWrap) return;

    yearWrap.innerHTML = "";
    ["2026","2025"].forEach(y=>{
      const btn = document.createElement("button");
      btn.type="button";
      btn.className="filter-btn" + (y===currentYear ? " active" : "");
      btn.dataset.year=y;
      btn.textContent = (y==="2026") ? "2026 활동 PD" : "2025 활동 PD";
      yearWrap.appendChild(btn);
    });

    yearWrap.addEventListener("click",(e)=>{
      const btn=e.target.closest(".filter-btn");
      if(!btn) return;
      currentYear=btn.dataset.year;
      yearWrap.querySelectorAll(".filter-btn").forEach(b=>{
        b.classList.toggle("active", b===btn);
      });
      currentProject="전체";
      load(currentYear);
    });
  }

  async function load(year){
    const url = window.SHEET_CONFIG?.pd?.[year];
    if(!url || url.startsWith("PASTE_")){
      renderError(`'${year}' PD 시트 URL이 설정되지 않았습니다.`);
      return;
    }

    try{
      const rows = await window.CSVUtils.fetchCSV(url);
      if(!rows.length) return;

      const headers = rows[0].map(h => window.CSVUtils.safeText(h).trim());
      const dataRows = rows.slice(1);
      const norm = headers.map(window.CSVUtils.normalizeHeader);

      const colIndex = {
        name: norm.findIndex(h=>h.includes("성명")||h.includes("name")),
        role: norm.findIndex(h=>h.includes("역할")||h.includes("role")),
        project: norm.findIndex(h=>h.includes("담당사업")||h.includes("프로젝트")||h.includes("project")),
        area: norm.findIndex(h=>h.includes("활동지역")||h.includes("지역")||h.includes("area")),
        desc: norm.findIndex(h=>h.includes("주요경력")||h.includes("요약")||h.includes("소개")||h.includes("desc")),
        photo: norm.findIndex(h=>h.includes("프로필사진")||h.includes("사진")||h.includes("photo")),
        status: norm.findIndex(h=>h.includes("상태")||h.includes("status")),
      };

      PD = dataRows
        .filter(r=>r[colIndex.name] && window.CSVUtils.safeText(r[colIndex.name]).trim()!=="")
        .filter(r=>{
          if(colIndex.status<0) return true;
          const st=window.CSVUtils.safeText(r[colIndex.status]).trim();
          return st==="" || st==="활성" || st.toLowerCase()==="active";
        })
        .map(r=>({
          name: window.CSVUtils.safeText(r[colIndex.name]).trim(),
          role: window.CSVUtils.safeText(r[colIndex.role]).trim(),
          project: window.CSVUtils.safeText(r[colIndex.project]).trim() || "기타",
          area: window.CSVUtils.safeText(r[colIndex.area]).trim(),
          desc: window.CSVUtils.safeText(r[colIndex.desc]).trim(),
          photo: window.CSVUtils.safeText(r[colIndex.photo]).trim(),
        }));

      buildProjectTabs();
      renderCards();
      updateSubtitle();
    }catch(e){
      console.error("PD 로딩 오류:", e);
      renderError("PD 정보를 불러오지 못했습니다.");
    }
  }

  function updateSubtitle(){
    const el=document.getElementById("pd-year-subtitle");
    if(!el) return;
    if(currentYear==="2026"){
      el.textContent="2026년 사업을 함께 운영하는 PD·현장 코디네이터입니다. 담당사업 기준으로 확인할 수 있습니다.";
    }else{
      el.textContent="2025년 활동 PD 아카이브(기록)입니다. 현행 담당과 다를 수 있습니다.";
    }
  }

  function buildProjectTabs(){
    const wrap=document.getElementById("pd-project-tabs");
    if(!wrap) return;
    wrap.innerHTML="";

    const set=new Set(PD.map(p=>p.project||"기타"));

    const all=document.createElement("button");
    all.type="button";
    all.className="filter-btn" + (currentProject==="전체" ? " active" : "");
    all.dataset.project="전체";
    all.textContent="전체";
    wrap.appendChild(all);

    Array.from(set).forEach(pr=>{
      const btn=document.createElement("button");
      btn.type="button";
      btn.className="filter-btn";
      btn.dataset.project=pr;
      btn.textContent=pr;
      wrap.appendChild(btn);
    });

    wrap.onclick=(e)=>{
      const btn=e.target.closest(".filter-btn");
      if(!btn) return;
      currentProject=btn.dataset.project||"전체";
      wrap.querySelectorAll(".filter-btn").forEach(b=>{
        b.classList.toggle("active", b===btn);
      });
      renderCards();
    };
  }

  function itemKey(p){
    return (p.name || "") + "|" + (p.project || "");
  }

  function updateCount(count){
    const badge=document.getElementById("pd-count");
    if(!badge) return;
    badge.textContent = count + "명";
    badge.hidden = count <= 0;
  }

  function renderCards(){
    const listEl=document.getElementById("pd-list");
    if(!listEl) return;

    const filtered = (currentProject==="전체") ? PD : PD.filter(p=>p.project===currentProject);

    updateCount(filtered.length);

    if(!filtered.length){
      listEl.innerHTML="<p class='pd-empty'>등록된 PD가 없습니다.</p>";
      return;
    }

    listEl.innerHTML="";
    filtered.forEach((p, i)=>{
      const key=itemKey(p);
      const isOpen=openKeys.has(key);
      const headId=`pd-head-${i}`;
      const panelId=`pd-panel-${i}`;

      const item=document.createElement("article");
      item.className="pd-acc" + (isOpen ? " is-open" : "");
      item.dataset.key=key;

      const thumbHtml = p.photo
        ? `<img src="${esc(p.photo)}" alt="" loading="lazy" />`
        : `<span class="pd-acc-initial">${esc((p.name||"?").slice(0,1))}</span>`;

      const roleLine = [p.project, p.role].filter(Boolean).join(" · ");
      const descHtml = p.desc
        ? esc(p.desc).replace(/\n+/g, "<br>")
        : "소개 글이 아직 등록되지 않았습니다.";

      const facts = [];
      if(p.project) facts.push(`<div><dt>담당사업</dt><dd>${esc(p.project)}</dd></div>`);
      if(p.area) facts.push(`<div><dt>활동지역</dt><dd>${esc(p.area)}</dd></div>`);
      if(p.role) facts.push(`<div><dt>역할</dt><dd>${esc(p.role)}</dd></div>`);

      item.innerHTML = `
        <h4 class="pd-acc-title">
          <button type="button" class="pd-acc-head" id="${headId}" aria-expanded="${isOpen ? "true" : "false"}" aria-controls="${panelId}">
            <span class="pd-acc-thumb" aria-hidden="true">${thumbHtml}</span>
            <span class="pd-acc-summary">
              <span class="pd-acc-name">${esc(p.name)}</span>
              <span class="pd-acc-role">${esc(roleLine)}</span>
            </span>
            ${p.area ? `<span class="pd-acc-area">${esc(p.area)}</span>` : ""}
            <span class="pd-acc-chevron" aria-hidden="true">▾</span>
          </button>
        </h4>
        <div class="pd-acc-panel" id="${panelId}" role="region" aria-labelledby="${headId}">
          <div class="pd-acc-panel-in">
            <div class="pd-acc-body">
              <p class="pd-acc-desc${p.desc ? "" : " is-empty"}">${descHtml}</p>
              <dl class="pd-acc-facts">${facts.join("")}</dl>
            </div>
          </div>
        </div>
      `;
      listEl.appendChild(item);
    });
  }

  function bindAccordion(){
    const listEl=document.getElementById("pd-list");
    if(!listEl || listEl.dataset.accordionBound==="1") return;
    listEl.dataset.accordionBound="1";

    listEl.addEventListener("click",(e)=>{
      const head=e.target.closest(".pd-acc-head");
      if(!head || !listEl.contains(head)) return;

      const item=head.closest(".pd-acc");
      if(!item) return;

      const willOpen=!item.classList.contains("is-open");
      item.classList.toggle("is-open", willOpen);
      head.setAttribute("aria-expanded", willOpen ? "true" : "false");

      const key=item.dataset.key || "";
      if(willOpen) openKeys.add(key);
      else openKeys.delete(key);
    });
  }

  function renderError(msg){
    const listEl=document.getElementById("pd-list");
    updateCount(0);
    if(listEl) listEl.innerHTML = `<p class="pd-empty">${esc(msg)}</p>`;
  }

  return { init };
})();
