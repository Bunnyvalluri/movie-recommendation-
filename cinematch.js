/* ═══════════════════════════════════════════════════════════════════
   CINEMATCH — Collaborative Filtering Recommendation Engine
   ───────────────────────────────────────────────────────────────────
   The Netflix Concept:
   "You and I watch the same shows. I watch something new.
    Netflix figures: if I liked it, you probably will too.
    Now imagine this with 300 MILLION people."

   Algorithm: COLLABORATIVE FILTERING
   ├── Does NOT analyse movie content or keywords
   ├── Analyses YOU — your watch patterns & behaviour
   ├── Groups you with people of similar taste
   └── Recommends what similar people loved

   Implementation (Item-Item CF + Personal Taste Vector):
   1. Track implicit signals: views, trailer plays
   2. Track explicit signals: 👍 Like / 👎 Dislike
   3. TMDB /recommendations API = real CF from 100M+ users
      ("people who watched Movie A also watched Movie B")
   4. Aggregate those CF signals across your watched movies
   5. Re-rank with YOUR personal genre affinity vector
      (dot product of movie genres × your taste vector)
   6. Show "Because you watched X, you might love Y"
═══════════════════════════════════════════════════════════════════ */

window.CineMatch = (() => {
  'use strict';

  const KEY   = 'cinematch_v3';
  const SIG   = { view: 1, trailer: 2, like: 5, dislike: -4 };

  const GENRES = {
    28:'Action',12:'Adventure',16:'Animation',35:'Comedy',80:'Crime',
    99:'Documentary',18:'Drama',10751:'Family',14:'Fantasy',36:'History',
    27:'Horror',10402:'Music',9648:'Mystery',10749:'Romance',878:'Sci-Fi',
    53:'Thriller',10752:'War',37:'Western',10759:'Action & Adventure',
    10765:'Sci-Fi & Fantasy',10768:'War & Politics'
  };

  const ARCHETYPES = {
    'Action':    {icon:'💥',label:'Action Junkie'},
    'Horror':    {icon:'👻',label:'Horror Fanatic'},
    'Sci-Fi':    {icon:'🚀',label:'Sci-Fi Visionary'},
    'Comedy':    {icon:'😂',label:'Comedy Connoisseur'},
    'Romance':   {icon:'💕',label:'Romantic Soul'},
    'Drama':     {icon:'🎭',label:'Drama Devotee'},
    'Animation': {icon:'✨',label:'Animation Fan'},
    'Thriller':  {icon:'🔪',label:'Thrill Seeker'},
    'Crime':     {icon:'🕵️',label:'Crime Detective'},
    'Fantasy':   {icon:'🧙',label:'Fantasy Explorer'},
    'Adventure': {icon:'🌍',label:'Adventure Seeker'},
  };

  // ── Profile ───────────────────────────────────────────────────────
  function getP() {
    try { return JSON.parse(localStorage.getItem(KEY)) || emptyP(); } catch { return emptyP(); }
  }
  function emptyP() { return { interactions:{}, genreAffinity:{}, totalSignals:0 }; }
  function saveP(p) { localStorage.setItem(KEY, JSON.stringify(p)); }

  // ── Signal Tracking ───────────────────────────────────────────────
  let _debounce = null;

  function trackSignal(movie, signal) {
    if (!movie?.id) return;
    const w = SIG[signal] || 1;
    const p = getP();
    const id = String(movie.id);

    if (!p.interactions[id]) {
      p.interactions[id] = {
        id: movie.id,
        title: movie.title || movie.name || '?',
        poster: movie.poster_path || null,
        type: movie.media_type || 'movie',
        genreIds: movie.genre_ids || [],
        score: 0, signals: [], ts: Date.now()
      };
    }
    const rec = p.interactions[id];
    rec.score = Math.max(-8, rec.score + w);
    rec.signals.push(signal);
    rec.ts = Date.now();
    if (movie.genre_ids?.length) rec.genreIds = movie.genre_ids;

    // Update genre affinity vector (the user's taste fingerprint)
    (movie.genre_ids || []).forEach(gId => {
      p.genreAffinity[gId] = (p.genreAffinity[gId] || 0) + w;
    });
    p.totalSignals = (p.totalSignals || 0) + 1;
    saveP(p);

    // Refresh UI
    clearTimeout(_debounce);
    _debounce = setTimeout(renderForYou, 900);
  }

  // ── CF Algorithm ─────────────────────────────────────────────────
  async function computeRecs() {
    const p = getP();

    // Get user's positively-scored movies, strongest first (these are our CF seeds)
    const sources = Object.values(p.interactions)
      .filter(i => i.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);

    if (!sources.length) return null;

    const scores  = {};   // recId → aggregated CF score
    const data    = {};   // recId → movie object
    const reasons = {};   // recId → "Because you watched X"
    const seen    = new Set(Object.keys(p.interactions));

    // For each seed movie, fetch what TMDB users who watched it also watched
    // TMDB's /recommendations IS collaborative filtering on 100M+ real users
    await Promise.allSettled(sources.map(async src => {
      try {
        const t = src.type === 'tv' ? 'tv' : 'movie';
        const res = await api(`${t}/${src.id}/recommendations`);
        const recs = (res.results || []).slice(0, 20);

        recs.forEach((m, rank) => {
          const rid = String(m.id);
          if (seen.has(rid)) return;

          // CF Score = source_strength × position_decay × genre_similarity_boost
          // position_decay: earlier recs = stronger CF signal
          const decay = Math.pow(0.88, rank);
          // personalisation: dot product of movie's genres with user's taste vector
          const boost = dotProduct(m.genre_ids || [], p.genreAffinity);
          const cfScore = src.score * decay * (1 + boost * 0.45);

          scores[rid] = (scores[rid] || 0) + cfScore;
          if (!data[rid]) data[rid] = { ...m, media_type: t };
          if (!reasons[rid] || src.score > (reasons[rid]?.s || 0)) {
            reasons[rid] = { text: src.title, s: src.score };
          }
        });
      } catch {}
    }));

    const ranked = Object.entries(scores).sort(([,a],[,b])=>b-a).slice(0, 24);
    if (!ranked.length) return null;

    return ranked.map(([id]) => ({
      ...data[id], _cfScore: scores[id], _reason: reasons[id]?.text || null
    }));
  }

  // Dot product: movie's genre vector · user's affinity vector (personalisation layer)
  function dotProduct(genreIds, affinity) {
    if (!genreIds.length) return 0;
    const dot  = genreIds.reduce((s, g) => s + (affinity[g] || 0), 0);
    const norm = Math.max(...Object.values(affinity), 1);
    return Math.min(dot / norm, 2);
  }

  // ── Rendering ─────────────────────────────────────────────────────
  async function renderForYou() {
    const section  = document.getElementById('cinematchSection');
    if (!section) return;
    const p        = getP();
    const hasData  = Object.values(p.interactions).some(i => i.score > 0);
    const cards    = document.getElementById('cinematchCards');
    const onboard  = document.getElementById('cinematchOnboarding');
    const statsEl  = document.getElementById('cinematchStats');

    section.style.display = 'block';

    if (!hasData) {
      if (onboard) onboard.style.display = 'flex';
      if (cards)   cards.style.display   = 'none';
      return;
    }
    if (onboard) onboard.style.display = 'none';
    if (cards) {
      cards.style.display = 'flex';
      cards.innerHTML = Array(8).fill('<div class="skeleton-card"></div>').join('');
    }
    const n = Object.keys(p.interactions).length;
    if (statsEl) statsEl.textContent = `Learning from ${n} title${n!==1?'s':''} you've explored`;

    const recs = await computeRecs();
    if (!recs?.length) {
      if (cards) cards.innerHTML = '<p style="color:#555;padding:16px">Keep exploring movies — your picks are loading!</p>';
      return;
    }
    if (cards) cards.innerHTML = recs.map(cfCard).join('');
  }

  function cfCard(m) {
    let img = '';
    if (m.backdrop_path) img = `https://image.tmdb.org/t/p/w300${m.backdrop_path}`;
    else if (m.poster_path) img = `https://image.tmdb.org/t/p/w342${m.poster_path}`;

    const year    = (m.release_date||m.first_air_date||'').slice(0,4);
    const title   = m.title||m.name||'Unknown';
    const type    = m.media_type||'movie';
    const reason  = m._reason;
    return `
      <div class="movie-card cf-card" onclick="openMovie(${m.id},'${type}')">
        ${img
          ? `<img class="card-poster" src="${img}" alt="${title}" loading="lazy"/>`
          : `<div class="card-poster" style="background:#141414;display:flex;align-items:center;justify-content:center;font-size:3rem">🎬</div>`}
        <div class="card-overlay" onclick="event.stopPropagation();openMovie(${m.id},'${type}')">
          <button class="card-play-btn" onclick="event.stopPropagation();playTrailer(${m.id},'${type}')">
            <svg fill="currentColor" viewBox="0 0 24 24" width="16" height="16"><path d="M8 5v14l11-7z"/></svg>
          </button>
          <div class="card-title-ov">${title}</div>
          <div class="card-meta-ov"><span style="color:#46d369;font-weight:700">98% Match</span> &nbsp;${year}</div>
          ${reason ? `<div style="font-size:0.65rem;color:#ccc;margin-top:4px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">↳ ${reason}</div>` : ''}
        </div>
      </div>`;
  }

  // ── Taste DNA Modal ───────────────────────────────────────────────
  function showProfile() {
    const p = getP();
    const topGenres = Object.entries(p.genreAffinity)
      .filter(([,v]) => v > 0)
      .sort(([,a],[,b]) => b-a).slice(0,7)
      .map(([id,sc]) => ({name: GENRES[id]||`#${id}`, sc}));
    const topMovies = Object.values(p.interactions)
      .filter(i => i.score >= 3).sort((a,b)=>b.score-a.score).slice(0,6);
    const arch  = ARCHETYPES[topGenres[0]?.name] || {icon:'🎬',label:'Cinephile'};
    const maxSc = topGenres[0]?.sc || 1;

    const old = document.getElementById('tasteDNAModal');
    if (old) old.remove();

    const modal = document.createElement('div');
    modal.id = 'tasteDNAModal';
    modal.onclick = e => { if (e.target===modal) modal.remove(); };
    modal.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,0.88);display:flex;align-items:center;justify-content:center;backdrop-filter:blur(10px);padding:20px;animation:fadeIn 0.2s ease';

    const genreHTML = topGenres.map((g, i) => {
      const pct = Math.round((g.sc / maxSc) * 100);
      const hue = 270 - i*28;
      return `<div style="margin-bottom:13px">
        <div style="display:flex;justify-content:space-between;font-size:0.78rem;color:rgba(255,255,255,0.7);margin-bottom:5px">
          <span>${g.name}</span><span style="color:hsl(${hue},70%,65%)">${pct}%</span>
        </div>
        <div style="height:6px;background:rgba(255,255,255,0.06);border-radius:99px;overflow:hidden">
          <div class="dna-bar-fill" style="height:100%;width:${pct}%;background:linear-gradient(90deg,hsl(${hue},80%,55%),hsl(${hue-25},80%,65%));border-radius:99px;animation:growBar 0.8s ease ${i*0.1}s both"></div>
        </div></div>`;
    }).join('');

    const moviesHTML = topMovies.map(mv => {
      const po = mv.poster ? `https://image.tmdb.org/t/p/w92${mv.poster}` : '';
      return `<div onclick="openMovie(${mv.id},'${mv.type}');document.getElementById('tasteDNAModal').remove()" style="cursor:pointer;text-align:center;flex-shrink:0">
        ${po ? `<img src="${po}" style="width:50px;height:74px;border-radius:6px;object-fit:cover;border:2px solid rgba(168,85,247,0.4)"/>`
             : `<div style="width:50px;height:74px;background:#222;border-radius:6px;display:flex;align-items:center;justify-content:center;font-size:1.4rem">🎬</div>`}
        <div style="font-size:0.58rem;color:rgba(255,255,255,0.45);margin-top:4px;width:54px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${mv.title}</div>
      </div>`;
    }).join('');

    modal.innerHTML = `<div style="background:linear-gradient(145deg,#0d0d1a,#141428);border:1px solid rgba(168,85,247,0.25);border-radius:20px;padding:32px;max-width:480px;width:100%;box-shadow:0 40px 100px rgba(0,0,0,0.9)">
      <div style="display:flex;justify-content:space-between;align-items:start;margin-bottom:24px">
        <div>
          <div style="font-family:'Outfit',sans-serif;font-size:1.4rem;font-weight:800;color:#fff">🧬 Your Taste DNA</div>
          <div style="font-size:0.75rem;color:rgba(255,255,255,0.35);margin-top:3px">Collaborative Filtering Profile · ${p.totalSignals||0} signals processed</div>
        </div>
        <button onclick="document.getElementById('tasteDNAModal').remove()" style="background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.12);color:#fff;width:34px;height:34px;border-radius:50%;cursor:pointer;font-size:1rem;display:flex;align-items:center;justify-content:center">✕</button>
      </div>
      <div style="background:linear-gradient(135deg,rgba(168,85,247,0.15),rgba(124,58,237,0.08));border:1px solid rgba(168,85,247,0.25);border-radius:12px;padding:18px;margin-bottom:22px;display:flex;align-items:center;gap:14px">
        <div style="font-size:2.4rem;line-height:1">${arch.icon}</div>
        <div>
          <div style="font-size:1.05rem;font-weight:700;color:#c084fc">${arch.label}</div>
          <div style="font-size:0.75rem;color:rgba(255,255,255,0.4);margin-top:2px">Your CF-determined viewing persona</div>
        </div>
      </div>
      ${topGenres.length
        ? `<div style="font-size:0.72rem;font-weight:700;color:rgba(255,255,255,0.3);text-transform:uppercase;letter-spacing:1.5px;margin-bottom:14px">Genre Affinity Vector</div>${genreHTML}`
        : `<p style="color:rgba(255,255,255,0.3);text-align:center;padding:20px 0">Explore more movies to build your vector</p>`}
      ${topMovies.length
        ? `<div style="margin-top:20px"><div style="font-size:0.72rem;font-weight:700;color:rgba(255,255,255,0.3);text-transform:uppercase;letter-spacing:1.5px;margin-bottom:12px">Strong Signals</div><div style="display:flex;gap:10px;flex-wrap:wrap">${moviesHTML}</div></div>`
        : ''}
      <div style="margin-top:22px;padding-top:16px;border-top:1px solid rgba(255,255,255,0.07)">
        <button onclick="CineMatch.resetProfile();document.getElementById('tasteDNAModal').remove()" style="background:rgba(229,9,20,0.1);border:1px solid rgba(229,9,20,0.3);color:rgba(255,100,100,0.8);padding:8px 16px;border-radius:6px;cursor:pointer;font-size:0.8rem">🗑️ Reset My Profile</button>
      </div>
    </div>`;
    document.body.appendChild(modal);
  }

  function resetProfile() {
    localStorage.removeItem(KEY);
    renderForYou();
  }

  // ── Like / Dislike (called from modal) ───────────────────────────
  function handleLike(movie, signal) {
    const p = getP();
    const id = String(movie.id);
    const rec = p.interactions[id];
    // Prevent double-signaling the same explicit action
    if (rec?.signals.includes(signal)) {
      // Toggle off — undo action
      rec.score -= SIG[signal];
      rec.signals = rec.signals.filter(s => s !== signal);
      (movie.genre_ids||[]).forEach(g => { p.genreAffinity[g] = (p.genreAffinity[g]||0) - SIG[signal]; });
      saveP(p);
      clearTimeout(_debounce);
      _debounce = setTimeout(renderForYou, 900);
      return false; // was active, now toggled off
    }
    trackSignal(movie, signal);
    return true; // now active
  }

  return { trackSignal, handleLike, renderForYou, showProfile, resetProfile, getP };
})();

// Init: render when page loads (will show onboarding if no data)
window.addEventListener('DOMContentLoaded', () => setTimeout(() => window.CineMatch.renderForYou(), 2500));
