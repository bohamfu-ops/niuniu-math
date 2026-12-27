/* 妞妞數學 作答自動儲存 + 交卷成績同步
   - 作答即時存進平板瀏覽器 (localStorage)，關掉平板/頁面再打開還在
   - 同時同步到雲端 JSON (npoint)，換裝置也能還原，dashboard 會自動讀取成績 */
(function(){
"use strict";
var CLOUD_URL="https://api.npoint.io/fff90b930790671b25aa"; /* api.npoint.io/<token>，空字串=只存本機 */
var FILE=(location.pathname.split("/").pop()||"");
var MAP={"exam-01-circle-solid.html":"exam-01","exam-02-volume-ratio.html":"exam-02",
"exam-03-ratio-speed.html":"exam-03","exam-04-comprehensive.html":"exam-04",
"exam-05-remedial.html":"exam-05","exam-06-applied-stats.html":"exam-06","exam-07-mixed-mock.html":"exam-07"};
var examId=MAP[FILE];
if(!examId)return;
var LKEY="niuniu-progress-v2:"+examId;
function nowISO(){return new Date().toISOString();}
function fmtTime(iso){try{var d=new Date(iso);return d.toLocaleString("zh-TW",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"});}catch(e){return "";}}
function loadLocal(){try{return JSON.parse(localStorage.getItem(LKEY)||"null");}catch(e){return null;}}
function saveLocal(rec){try{localStorage.setItem(LKEY,JSON.stringify(rec));}catch(e){}}

/* 沒有作答欄的舊考卷，自動幫每題加作答欄 */
document.querySelectorAll(".q").forEach(function(q,i){
  if(!q.querySelector("textarea,input")){
    var ta=document.createElement("textarea");
    ta.setAttribute("data-q",String(i+1));
    ta.placeholder="在這裡寫算式和答案（會自動儲存，關掉平板再打開還在）";
    ta.style.cssText="width:100%;box-sizing:border-box;min-height:64px;margin:8px 0;padding:10px;border:1px solid #c9d4e0;border-radius:8px;font-size:16px;font-family:inherit";
    var det=q.querySelector("details");
    if(det)q.insertBefore(ta,det);else q.appendChild(ta);
  }
});
function fields(){
  return Array.prototype.slice.call(document.querySelectorAll("textarea,input[type=text],input[type=number],input[type=radio],input[type=checkbox]"))
    .filter(function(el){return !el.closest("#niuniuBar");});
}
function keyOf(el,i){
  if(el.dataset&&el.dataset.q)return "q"+el.dataset.q;
  if(el.name)return el.name+(el.type==="radio"||el.type==="checkbox"?":"+el.value:"");
  if(el.id)return el.id;
  return "f"+i;
}
function collect(){
  var a={};
  fields().forEach(function(el,i){
    var k=keyOf(el,i);
    if(el.type==="radio"||el.type==="checkbox"){if(el.checked)a[k]=true;}
    else if(el.value)a[k]=el.value;
  });
  return a;
}
function apply(answers){
  if(!answers)return;
  fields().forEach(function(el,i){
    var k=keyOf(el,i);
    if(!(k in answers))return;
    if(el.type==="radio"||el.type==="checkbox")el.checked=!!answers[k];
    else el.value=answers[k];
  });
}
var rec=loadLocal()||{examId:examId,answers:{},score:null,wrong:"",submittedAt:null,updatedAt:null};

/* 底部工具列 */
var bar=document.createElement("div");
bar.id="niuniuBar";
bar.style.cssText="position:fixed;left:0;right:0;bottom:0;z-index:999;background:#12263f;color:#fff;padding:10px 14px;display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;font-family:inherit;box-shadow:0 -2px 12px rgba(0,0,0,.25)";
bar.innerHTML='<span id="niuniuStatus" style="font-size:14px"></span>'+
 '<span style="display:flex;gap:8px;flex-wrap:wrap">'+
 '<button id="niuniuSubmit" style="background:#c9a227;color:#12263f;border:0;border-radius:8px;padding:10px 18px;font-size:16px;font-weight:700;cursor:pointer">交卷並儲存成績</button>'+
 '<a href="dashboard.html" style="background:#fff;color:#12263f;border-radius:8px;padding:10px 14px;font-size:15px;text-decoration:none">看成績儀表板</a></span>';
document.body.appendChild(bar);
document.body.style.paddingBottom="76px";
var statusEl=document.getElementById("niuniuStatus");
function setStatus(msg){statusEl.textContent=msg;}
function refreshStatus(extra){
  if(rec.submittedAt&&rec.score!=null)
    setStatus("✅ 已交卷："+rec.score+" 分（"+fmtTime(rec.submittedAt)+"）"+(extra?" · "+extra:""));
  else if(rec.updatedAt)
    setStatus("✏️ 作答已自動儲存（"+fmtTime(rec.updatedAt)+"），關掉平板也還在"+(extra?" · "+extra:""));
  else setStatus("✏️ 開始作答後會自動儲存，關掉平板也還在");
}
function cloudGet(){
  if(!CLOUD_URL)return Promise.resolve(null);
  return fetch(CLOUD_URL+"?v="+Date.now()).then(function(r){return r.ok?r.json():null;}).catch(function(){return null;});
}
function cloudPush(){
  if(!CLOUD_URL)return Promise.resolve(false);
  return cloudGet().then(function(doc){
    doc=doc&&typeof doc==="object"?doc:{app:"niuniu-math",exams:{}};
    doc.exams=doc.exams||{};
    var old=doc.exams[examId];
    if(!old||!old.updatedAt||(rec.updatedAt&&rec.updatedAt>=old.updatedAt))doc.exams[examId]=rec;
    doc.updatedAt=nowISO();
    return fetch(CLOUD_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(doc)})
      .then(function(r){return r.ok;}).catch(function(){return false;});
  });
}
var saveTimer=null,cloudTimer=null;
function persist(syncCloud){
  rec.answers=collect();rec.updatedAt=nowISO();saveLocal(rec);refreshStatus();
  if(syncCloud&&CLOUD_URL){
    clearTimeout(cloudTimer);
    cloudTimer=setTimeout(function(){
      cloudPush().then(function(ok){refreshStatus(ok?"雲端已同步 ☁️":"雲端同步失敗，已存平板");});
    },1500);
  }
}
document.addEventListener("input",function(e){
  if(e.target.closest&&e.target.closest("#niuniuBar"))return;
  clearTimeout(saveTimer);saveTimer=setTimeout(function(){persist(true);},400);
});
document.addEventListener("change",function(){persist(true);});
window.addEventListener("beforeunload",function(){rec.answers=collect();rec.updatedAt=nowISO();saveLocal(rec);});
document.addEventListener("visibilitychange",function(){if(document.hidden)persist(true);});

/* 還原：本機先，雲端較新則用雲端 */
apply(rec.answers);refreshStatus();
cloudGet().then(function(doc){
  var c=doc&&doc.exams&&doc.exams[examId];
  if(c&&c.updatedAt&&(!rec.updatedAt||c.updatedAt>rec.updatedAt)){
    rec=c;saveLocal(rec);apply(rec.answers);refreshStatus("已從雲端還原 ☁️");
  }else if(CLOUD_URL&&(rec.updatedAt)){
    cloudPush().then(function(ok){if(ok)refreshStatus("雲端已同步 ☁️");});
  }
});

document.getElementById("niuniuSubmit").addEventListener("click",function(){
  var answered=Object.keys(collect()).length;
  if(!answered&&!confirm("還沒有任何作答紀錄，確定要交卷嗎？"))return;
  var s=prompt("交卷前先對答案（點開每題詳解），把你的分數填在這裡（0～100）：",rec.score!=null?String(rec.score):"");
  if(s===null)return;
  var score=Number(s);
  if(isNaN(score)||score<0||score>100){alert("分數要填 0～100 的數字喔");return;}
  var wrong=prompt("錯的題號（例如：一、3、三、2；全對就留空）：",rec.wrong||"");
  if(wrong===null)wrong=rec.wrong||"";
  rec.score=score;rec.wrong=wrong;rec.submittedAt=nowISO();
  persist(false);refreshStatus("儲存中…");
  cloudPush().then(function(ok){
    refreshStatus(ok?"成績已同步到雲端 ☁️":"成績已存在平板");
    alert("交卷完成！"+score+" 分已儲存"+(ok?"並同步到雲端":"在這台平板")+"，dashboard 重新整理就會看到。");
  });
});
})();
