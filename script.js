// EchoMind — LocalStorage version with full-screen login
// Saves users and entries locally in browser. No backend required.

const STORAGE_USERS = "echomind_users_v1";
const STORAGE_CURRENT = "echomind_current_user_v1";
const STORAGE_ENTRIES = "echomind_entries_v1";

// Simple helpers
function qs(id){return document.getElementById(id)}
function saveJSON(key, val){localStorage.setItem(key, JSON.stringify(val))}
function loadJSON(key, fallback){try{const t = localStorage.getItem(key); return t?JSON.parse(t):fallback}catch(e){return fallback}}
function nowISO(){return new Date().toISOString()}

// Simple sentiment detector
function detectSentiment(text){
  const t = (text||"").toLowerCase();
  if (/(happy|good|great|love|awesome|joy|proud|excited|fantastic)/.test(t)) return "positive";
  if (/(sad|angry|tired|bad|upset|depress|worried|lonely)/.test(t)) return "negative";
  return "neutral";
}
function coachFor(s){
  if(s==="positive") return ["Nice! Celebrate the wins.","Keep that energy.","Small wins matter."][Math.floor(Math.random()*3)];
  if(s==="negative") return ["Be kind to yourself.","Try a small comfort activity.","Breathe and take a walk."][Math.floor(Math.random()*3)];
  return ["A calm day – steady progress.","Notice one small win.","Reflect and be kind to yourself."][Math.floor(Math.random()*3)];
}

// Routing: detect which page we are on
const path = location.pathname.split("/").pop();
const isLoginPage = path === "" || path === "index.html";
const isDashboard = path === "dashboard.html";

// LOGIN PAGE LOGIC
if(isLoginPage){
  const emailEl = qs("email"), passEl = qs("password"), submitBtn = qs("submitBtn");
  const switchBtn = qs("switchMode"), formTitle = qs("formTitle"), authMsg = qs("authMsg"), switchLabel = qs("switchLabel");

  let mode = "login"; // or signup

  function setMode(m){
    mode = m;
    formTitle.innerText = m==="login"?"Login":"Sign up";
    switchLabel.innerText = m==="login"?"Don't have an account?":"Already have an account?";
    switchBtn.innerText = m==="login"?"Sign up":"Sign in";
    authMsg.textContent = "";
  }

  switchBtn.addEventListener("click", ()=> setMode(mode==="login"?"signup":"login"));

  submitBtn.addEventListener("click", ()=>{
    const email = (emailEl.value||"").trim().toLowerCase();
    const pwd = (passEl.value||"").trim();
    if(!email||!pwd){ authMsg.textContent = "Provide email and password"; return; }
    const users = loadJSON(STORAGE_USERS, []);
    if(mode==="signup"){
      if(users.find(u=>u.email===email)){ authMsg.textContent = "User exists. Please login."; return; }
      users.push({email,password:pwd,created: nowISO()});
      saveJSON(STORAGE_USERS, users);
      authMsg.textContent = "Account created. Redirecting to login...";
      setTimeout(()=>{ setMode("login"); emailEl.value=""; passEl.value=""; },900);
      return;
    } else {
      const user = users.find(u=>u.email===email && u.password===pwd);
      if(!user){ authMsg.textContent = "Invalid credentials"; return; }
      // login success
      saveJSON(STORAGE_CURRENT, {email:user.email,loginAt:nowISO()});
      // go to dashboard
      location.href = "dashboard.html";
    }
  });

  // Quick redirect if already logged in
  const cur = loadJSON(STORAGE_CURRENT, null);
  if(cur){ location.href = "dashboard.html"; }
}

// DASHBOARD LOGIC
if(isDashboard){
  const entryText = qs("entryText"), analyzeBtn = qs("analyzeBtn"), liveResult = qs("liveResult");
  const feed = qs("feed"), latestMood = qs("latestMood"), latestText = qs("latestText");
  const moodChartEl = qs("moodChart"), weeklySummaryEl = qs("weeklySummary");
  const logoutBtn = qs("logoutBtn"), userEmailEl = qs("userEmail");

  let chart = null;
  const current = loadJSON(STORAGE_CURRENT, null);
  if(!current){ location.href = "index.html"; }
  userEmailEl.textContent = current.email;

  function allEntries(){ return loadJSON(STORAGE_ENTRIES, []) }
  function saveEntry(entry){ const arr = allEntries(); arr.push(entry); saveJSON(STORAGE_ENTRIES, arr) }

  function updateUI(){
    const entries = allEntries().filter(e=>e.email===current.email);
    feed.innerHTML = entries.slice().reverse().map(e=>{
      const d = new Date(e.createdAt);
      return `<div class="feed-item"><div>${escapeHtml(e.text)}</div><div class="meta">${d.toLocaleString()} • Mood: ${e.sentiment}</div></div>`;
    }).join("") || `<div class="muted small">No saved entries yet.</div>`;

    const last = entries[entries.length-1];
    if(last){ latestMood.textContent = last.sentiment; latestText.textContent = new Date(last.createdAt).toLocaleString(); }
    else { latestMood.textContent = "—"; latestText.textContent = "No entries yet"; }

    const series = entries.slice(-7);
    const labels = series.map(s=>new Date(s.createdAt).toLocaleDateString());
    const data = series.map(s=> s.sentiment==="positive"?1: s.sentiment==="negative"? -1: 0);

    if(window.Chart){
      if(chart) chart.destroy();
      chart = new Chart(moodChartEl, {
        type:"line",
        data:{ labels, datasets:[{ label:"Mood", data, tension:0.25, borderWidth:2 }]},
        options:{ scales:{ y:{ min:-1, max:1, ticks:{stepSize:1}}}, plugins:{legend:{display:false}} }
      });
    }

    const last7 = entries.slice(-7);
    const total = last7.length;
    const pos = last7.filter(x=>x.sentiment==="positive").length;
    const neg = last7.filter(x=>x.sentiment==="negative").length;
    const neu = total - pos - neg;
    if(total===0){ weeklySummaryEl.textContent = "Write some entries to see your weekly reflection."; }
    else {
      let s = `You logged ${total} entries — ${pos} positive, ${neu} neutral, ${neg} negative. `;
      if(pos>neg) s += "Mostly positive — great!";
      else if(neg>pos) s += "A bit rough — be kind to yourself.";
      else s += "Balanced week — steady reflections.";
      weeklySummaryEl.textContent = s;
    }
  }

  function escapeHtml(s){ return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

  analyzeBtn.addEventListener("click", ()=>{
    const text = (entryText.value||"").trim();
    liveResult.textContent = "";
    if(!text){ liveResult.textContent = "Please write something first."; return; }
    const sentiment = detectSentiment(text);
    const coach = coachFor(sentiment);
    liveResult.innerHTML = `Detected mood: <b>${sentiment}</b><br><i>${coach}</i>`;
    const entry = { id: Date.now().toString(), email: current.email, text, sentiment, createdAt: nowISO() };
    saveEntry(entry);
    entryText.value = "";
    updateUI();
  });

  logoutBtn.addEventListener("click", ()=>{
    localStorage.removeItem(STORAGE_CURRENT);
    location.href = "index.html";
  });

  updateUI();
}
