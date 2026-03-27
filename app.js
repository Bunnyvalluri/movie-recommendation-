/* ═══════════════════════════════════════════════════════════
   CINEWORLD  –  app.js  (Real-Time TMDB API Integration)
   No numpy, pandas, or ML libraries – pure live API calls
═══════════════════════════════════════════════════════════ */

const IMG_BASE   = 'https://image.tmdb.org/t/p/';
const API_BASE   = 'https://api.themoviedb.org/3';
let   API_KEY    = 'a267dba0e5471e56eb27ecd88f2300bc'; // TMDB API Key
let   YT_API_KEY = localStorage.getItem('yt_key') || 'AIzaSyDj9B2gRtSNMZ6ROU5TH2gDjnNA4GSKjCE'; // Updated with provided key
let   selectedGenreIds = []; 
let   currentLang    = '';
let   heroMovies     = [];
let   heroIndex      = 0;
let   heroTimer      = null;
let   gridEndpoint   = '';
let   gridPage       = 1;
let   searchTimer    = null;

// ── Supported languages list ─────────────────────────────────
const LANGUAGES = [
  {code:'en',name:'English'},{code:'hi',name:'Hindi'},{code:'te',name:'Telugu'},
  {code:'ta',name:'Tamil'},{code:'ml',name:'Malayalam'},{code:'kn',name:'Kannada'},
  {code:'ko',name:'Korean'},{code:'ja',name:'Japanese'},{code:'zh',name:'Chinese'},
  {code:'fr',name:'French'},{code:'es',name:'Spanish'},{code:'de',name:'German'},
  {code:'it',name:'Italian'},{code:'pt',name:'Portuguese'},{code:'ru',name:'Russian'},
  {code:'ar',name:'Arabic'},{code:'tr',name:'Turkish'},{code:'th',name:'Thai'},
  {code:'id',name:'Indonesian'},{code:'nl',name:'Dutch'},{code:'pl',name:'Polish'},
  {code:'sv',name:'Swedish'},{code:'no',name:'Norwegian'},{code:'da',name:'Danish'},
  {code:'fi',name:'Finnish'},{code:'cs',name:'Czech'},{code:'hu',name:'Hungarian'},
  {code:'ro',name:'Romanian'},{code:'el',name:'Greek'},{code:'he',name:'Hebrew'},
  {code:'fa',name:'Persian'},{code:'bn',name:'Bengali'},{code:'pa',name:'Punjabi'},
  {code:'mr',name:'Marathi'},{code:'gu',name:'Gujarati'},{code:'ur',name:'Urdu'},
  {code:'uk',name:'Ukrainian'},{code:'vi',name:'Vietnamese'},{code:'ms',name:'Malay'},
  {code:'si',name:'Sinhala'},{code:'ne',name:'Nepali'},{code:'am',name:'Amharic'},
];

// ── API helper ───────────────────────────────────────────────
async function api(endpoint) {
  const sep = endpoint.includes('?') ? '&' : '?';
  const url = `${API_BASE}/${endpoint}${sep}api_key=${API_KEY}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`API error: ${res.status}`);
  return res.json();
}

function getToday() { return new Date().toISOString().split('T')[0]; }

// ── Setup / Launch ────────────────────────────────────────────
async function launchApp() {
  const key = document.getElementById('apiKeyInput').value.trim();
  if (!key) return;
  document.getElementById('setupError').style.display = 'none';
  showLoader();
  try {
    API_KEY = key;
    const test = await api('configuration');
    if (!test.images) throw new Error('Invalid key');
    
    const ytKeyInput = document.getElementById('ytApiKeyInput').value.trim();
    if (ytKeyInput) {
       YT_API_KEY = ytKeyInput;
       localStorage.setItem('yt_key', YT_API_KEY);
    }
    localStorage.setItem('cineworld_key', key);
    localStorage.setItem('yt_key', YT_API_KEY);
    
    const lp = document.getElementById('loginPage');
    if (lp) lp.style.display = 'none';
    document.getElementById('setupScreen').style.display = 'none';
    document.getElementById('profileScreen').style.display = 'flex';
    document.getElementById('mainApp').style.display = 'none';
    await initApp();
  } catch {
    API_KEY = '';
    document.getElementById('setupError').style.display = 'block';
  }
  hideLoader();
}

function logout() {
  localStorage.removeItem('cineworld_key');
  location.reload();
}

// ── Profile Logic ──────────────────────────────────────────────
function selectProfile(name) {
  document.getElementById('profileScreen').style.display = 'none';
  document.getElementById('mainApp').style.display = 'block';
  // Small aesthetic notification wrapper
  const msg = document.createElement('div');
  msg.style.cssText = 'position:fixed;top:20px;right:20px;background:rgba(229,9,20,0.9);color:#fff;padding:12px 24px;border-radius:4px;z-index:9999;font-weight:700;box-shadow:0 10px 30px rgba(0,0,0,0.5);opacity:0;transition:opacity 0.3s';
  msg.innerText = `Welcome back, ${name}`;
  document.body.appendChild(msg);
  setTimeout(()=>msg.style.opacity='1', 100);
  setTimeout(()=>{msg.style.opacity='0';setTimeout(()=>msg.remove(),300)}, 3000);
}

// ── Auto-launch on page load (key pre-set) ───────────────────
window.addEventListener('DOMContentLoaded', async () => {
  const savedKey = localStorage.getItem('cineworld_key');
  
  // Populate year dropdown
  const y = new Date().getFullYear();
  const sel = document.getElementById('gridYear');
  for (let yr = y + 2; yr >= 1945; yr--) {
    sel.innerHTML += `<option value="${yr}">${yr}</option>`;
  }

  if (savedKey) {
    API_KEY = savedKey;
    document.getElementById('setupScreen').style.display = 'none';
    document.getElementById('profileScreen').style.display = 'flex';
    document.getElementById('mainApp').style.display = 'none';
    showLoader();
    await fetchAllLanguages();
    await initApp();
    hideLoader();
  } else {
    document.getElementById('setupScreen').style.display = 'flex';
    document.getElementById('profileScreen').style.display = 'none';
    document.getElementById('mainApp').style.display = 'none';
  }
});

async function fetchAllLanguages() {
  try {
    const data = await api('configuration/languages');
    const langSel = document.getElementById('langFilter');
    // Keep common ones at top
    const priority = ['en','hi','te','ta','ml','kn','ko','ja'];
    const sorted = data.sort((a,b) => (priority.includes(b.iso_639_1)?1:0) - (priority.includes(a.iso_639_1)?1:0) || a.english_name.localeCompare(b.english_name));
    
    sorted.forEach(l => {
      langSel.innerHTML += `<option value="${l.iso_639_1}">${l.english_name}</option>`;
    });
  } catch(e) { console.error("Lang fetch failed", e); }
}

// ── Init App ─────────────────────────────────────────────────
async function initApp() {
  setupNavbar();
  setupSearch();
  loadGenres();
  // Load all rows in parallel
  await Promise.all([
    loadHeroBanner(),
    loadRow('trending/all/day',    'trendingCards',    true),
    loadRow('movie/now_playing',   'nowPlayingCards',  true),
    loadRow('discover/movie?with_watch_monetization_types=free&watch_region=IN', 'freeCards'),
    loadRow('movie/upcoming',      'upcomingCards',    true),
    loadRow('movie/top_rated',     'topRatedCards'),
    loadRow('trending/tv/day',     'tvTrendingCards',  true, 'tv'),
    loadRow('tv/popular',          'tvPopularCards',   false, 'tv'),
    loadLangRow('hi','bollywoodCards'),
    loadLangRow('te','tollywoodCards'),
    loadLangRow('ta','kollywoodCards'),
    loadLangRow('ml','mollywoodCards'),
    loadLangRow('kn','sandalwoodCards'),
    loadLangRow('ko','koreanCards'),
    loadLangRow('ja','japaneseCards'),
    loadLangRow('ko','kdramaCards', 'tv'),
    loadRow('discover/movie?with_genres=28',   'actionCards'),
    loadRow('discover/movie?with_genres=35',   'comedyCards'),
    loadRow('discover/movie?with_genres=878',  'scifiCards'),
    loadRow('discover/movie?with_genres=27',   'horrorCards'),
  ]);
  
  // Show base movie count
  // Initialize UI components
  updateSearchTags();
  const counter = document.getElementById('resultsCount');
  if (counter) {
    counter.textContent = '900k+ Movies';
    counter.style.display = 'block';
  }
}


// ── Search History & Tracking ──────────────────────────────────
function logSearch(q) {
  if (!q || q.length < 2) return;
  let history = JSON.parse(localStorage.getItem('cineworld_history') || '[]');
  // Remove duplicate and add to top
  history = [q, ...history.filter(h => h.toLowerCase() !== q.toLowerCase())].slice(0, 8);
  localStorage.setItem('cineworld_history', JSON.stringify(history));
  updateSearchTags();
}

function updateSearchTags() {
  const container = document.getElementById('recentSearchTags');
  if (!container) return;
  const history = JSON.parse(localStorage.getItem('cineworld_history') || '[]');
  if (history.length === 0) {
      document.getElementById('recentSearches').style.display = 'none';
      return;
  }
  document.getElementById('recentSearches').style.display = 'flex';
  container.innerHTML = history.map(h => `<span class="rs-tag" onclick="quickSearch('${h.replace(/'/g,"\\'")}')">${h}</span>`).join('');
}

function quickSearch(q) {
    const input = document.getElementById('globalSearch');
    input.value = q;
    liveSearch(q);
    input.focus();
}

// ── Dataset Collection (CSV) ──────────────────────────────────
async function downloadCSV() {
  const container = document.getElementById('movieGridView');
  const cards = container.querySelectorAll('.movie-card');
  if (!cards.length) return alert("Please open a 'See All' view first to collect data.");

  let csv = 'Title,Year,Rating,TMDB_ID\n';
  // We'll fetch the titles/data from the cards themselves or use a stored list
  // For simplicity, we'll extract from the DOM or re-fetch current grid page
  // A better way is to use the results from the last grid load
  const data = await api(`${gridEndpoint}${gridEndpoint.includes('?')?'&':'?'}page=${gridPage}`);
  (data.results || []).forEach(m => {
    const title = (m.title || m.name || '').replace(/,/g, '');
    const year  = (m.release_date || m.first_air_date || '').slice(0,4);
    csv += `${title},${year},${m.vote_average || 0},${m.id}\n`;
  });

  const blob = new Blob([csv], { type: 'text/csv' });
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.setAttribute('href', url);
  a.setAttribute('download', `cineworld_dataset_${new Date().getTime()}.csv`);
  a.click();
}

// ── Navbar scroll solid ───────────────────────────────────────
function setupNavbar() {
  window.addEventListener('scroll', () => {
    document.getElementById('navbar').classList.toggle('solid', scrollY > 60);
  }, { passive: true });
}

// ── Genres ────────────────────────────────────────────────────
async function loadGenres() {
  try {
    const data = await api('genre/movie/list');
    const inner = document.getElementById('genreInner');
    inner.innerHTML = '<button class="genre-pill active" onclick="filterGenre(\'\',this)">All</button>';
    data.genres.forEach(g => {
      inner.innerHTML += `<button class="genre-pill" onclick="filterGenre(${g.id},this)">${g.name}</button>`;
    });
  } catch {}
}

function filterGenre(id, btn) {
  const allBtn = document.querySelector('.genre-pill[onclick*="\'\'"]');
  
  if (id === '') {
    selectedGenreIds = [];
    document.querySelectorAll('.genre-pill').forEach(p => p.classList.remove('active'));
    if (btn) btn.classList.add('active');
  } else {
    if (selectedGenreIds.includes(id)) {
      selectedGenreIds = selectedGenreIds.filter(gid => gid !== id);
      btn.classList.remove('active');
    } else {
      selectedGenreIds.push(id);
      btn.classList.add('active');
    }
    
    if (selectedGenreIds.length === 0) {
      if (allBtn) allBtn.classList.add('active');
    } else {
      if (allBtn) allBtn.classList.remove('active');
    }
  }
  reloadAllRows();
}

function onLangChange() {
  currentLang = document.getElementById('langFilter').value;
  reloadAllRows();
}

function reloadAllRows() {
  const today = getToday();
  // 1. Sports & Fitness
  loadRow(`discover/movie?with_genres=99&with_keywords=6075&sort_by=popularity.desc`, 'sportsCards', false, 'movie');
  // 2. Only on Netflix (Network ID 213 is Netflix)
  loadRow(`discover/tv?with_networks=213&sort_by=popularity.desc`, 'onlyOnNetflixCards', false, 'tv', true);
  // 3. Continue Watching for You 
  loadRow(`trending/movie/day`, 'continueWatchingCards', true, 'movie');
  // 4. Stand-Up Comedy
  loadRow(`discover/movie?with_genres=35&sort_by=popularity.desc`, 'comedyCards', false, 'movie');
  // 5. Blockbuster Visually striking US Adventure Movies
  loadRow(`discover/movie?with_genres=12,28&with_origin_country=US&sort_by=popularity.desc`, 'adventureCards', false, 'movie');
  // 6. Crime Action & Adventure
  loadRow(`discover/movie?with_genres=80,28&sort_by=popularity.desc`, 'crimeCards', false, 'movie');
  // 7. Top 10 Movies in Netflix Today
  loadTop10Row(`trending/movie/day`, 'top10MoviesCards', 'movie');
  // 8. Japanese Family Time Series
  loadRow(`discover/tv?with_genres=10751,16&with_origin_country=JP&sort_by=popularity.desc`, 'japaneseFamilyCards', false, 'tv');
  // 9. US TV Shows
  loadRow(`discover/tv?with_origin_country=US&sort_by=popularity.desc`, 'usTvCards', false, 'tv');
  // 10. Top 10 Series in Netflix Today
  loadTop10Row(`trending/tv/day`, 'top10TvCards', 'tv');
  // 11. Critically Acclaimed TV Shows
  loadRow(`discover/tv?sort_by=vote_average.desc&vote_count.gte=1000`, 'acclaimedTvCards', false, 'tv');
  // 12. We Think You'll Love These
  loadRow(`discover/movie?sort_by=popularity.desc&primary_release_date.gte=2020-01-01`, 'weThinkCards', false, 'movie');
  // 13. Need for Speed
  loadRow(`discover/movie?with_keywords=233&sort_by=popularity.desc`, 'needForSpeedCards', false, 'movie');
  // 14. Thriller Movies
  loadRow(`discover/movie?with_genres=53&sort_by=popularity.desc`, 'thrillerCards', false, 'movie');
  // 15. Sci-Fi, Super Powered Sci-Fi, Fantasy & More
  loadRow(`discover/movie?with_genres=878,14&sort_by=popularity.desc`, 'scifiCards', false, 'movie');
  // 16. TV Sci-Fi & Fantasy
  loadRow(`discover/tv?with_genres=10765&sort_by=popularity.desc`, 'tvScifiCards', false, 'tv');
  // 17. Your Next Watch
  loadRow(`trending/movie/week`, 'nextWatchCards', false, 'movie');
  // 18. Anime Dubbed in English
  loadRow(`discover/tv?with_genres=16&with_original_language=ja&sort_by=popularity.desc`, 'animeCards', false, 'tv');
  // 19. Romantic Movies
  loadRow(`discover/movie?with_genres=10749&sort_by=popularity.desc`, 'romanticCards', false, 'movie');
}

// ── Load a movie row ──────────────────────────────────────────
async function loadRow(endpoint, containerId, showBadge = false, type = 'movie', isNetflix = false) {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = Array(8).fill('<div class="skeleton-card"></div>').join('');
  try {
    let url = endpoint;
    const params = [];
    if (selectedGenreIds.length) params.push(`with_genres=${selectedGenreIds.join(',')}`);
    if (currentLang) params.push(`with_original_language=${currentLang}`);
    if (params.length) url += (url.includes('?') ? '&' : '?') + params.join('&');
    
    const data = await api(url);
    container.innerHTML = '';
    (data.results || []).slice(0, 20).forEach(m => {
      // Force media_type if not present from the API
      if (!m.media_type) m.media_type = type;
      container.appendChild(createCard(m, showBadge, isNetflix));
    });
  } catch { container.innerHTML = '<p style="color:#666;padding:12px">Failed to load content.</p>'; }
}

async function loadTop10Row(endpoint, containerId, type = 'movie') {
  const container = document.getElementById(containerId);
  if (!container) return;
  container.innerHTML = Array(10).fill('<div class="skeleton-card" style="width:250px;height:220px;border-radius:4px;flex-shrink:0;"></div>').join('');
  try {
    const data = await api(endpoint);
    container.innerHTML = '';
    (data.results || []).slice(0, 10).forEach((m, i) => {
      if (!m.media_type) m.media_type = type;
      container.appendChild(createTop10Card(m, i + 1));
    });
  } catch {
    container.innerHTML = '<p style="color:#666;padding:12px">Failed to load Top 10.</p>';
  }
}

// ── Create movie card ─────────────────────────────────────────
function createCard(movie, showNewBadge = false, isNetflix = false) {
  const div = document.createElement('div');
  div.className = 'movie-card';
  let img = '';
  if (movie.backdrop_path) img = `${IMG_BASE}w300${movie.backdrop_path}`;
  else if (movie.poster_path) img = `${IMG_BASE}w342${movie.poster_path}`;

  const rating = movie.vote_average ? movie.vote_average.toFixed(1) : '?';
  const year   = (movie.release_date || movie.first_air_date || '').slice(0, 4);
  const title  = movie.title || movie.name || 'Unknown';
  const isNew  = showNewBadge && year == new Date().getFullYear();

  // The small N logo at top left for Netflix Originals
  const netflixBadgeHTML = isNetflix ? `<div style="position:absolute;top:6px;left:6px;background:transparent;border-radius:2px;z-index:2;line-height:1;"><img src="https://upload.wikimedia.org/wikipedia/commons/0/08/Netflix_2015_N_logo.svg" style="width:16px;height:24px;filter:drop-shadow(0 0 2px rgba(0,0,0,0.8));"></div>` : '';

  div.innerHTML = `
    ${netflixBadgeHTML}
    ${img ? `<img class="card-poster" src="${img}" alt="${title}" loading="lazy"/>` : `<div class="card-poster" style="background:#141414;display:flex;align-items:center;justify-content:center;font-size:3rem">🎬</div>`}
    ${isNew ? '<div class="card-new-badge">NEW</div>' : ''}
    <div class="card-overlay" onclick="event.stopPropagation();openMovie(${movie.id},'${movie.media_type||'movie'}')">

      <button class="card-play-btn" onclick="event.stopPropagation();playTrailer(${movie.id},'${movie.media_type||'movie'}')">
        <svg fill="currentColor" viewBox="0 0 24 24" width="16" height="16"><path d="M8 5v14l11-7z"/></svg>
      </button>
      <div class="card-title-ov">${title}</div>
      <div class="card-meta-ov"><span style="color:#46d369;font-weight:700">97% Match</span> &nbsp;${year}</div>
    </div>
  `;
  div.onclick = () => openMovie(movie.id, movie.media_type || 'movie');
  return div;
}

// ── Hero Banner ───────────────────────────────────────────────
async function loadHeroBanner() {
  try {
    const data = await api('trending/movie/day');
    heroMovies = (data.results || []).slice(0, 8);
    renderHero(0);
    startHeroTimer();
  } catch {}
}

function startHeroTimer() {
  if (heroTimer) clearInterval(heroTimer);
  heroTimer = setInterval(() => { 
    heroIndex = (heroIndex + 1) % heroMovies.length; 
    renderHero(heroIndex); 
  }, 8000);
}

function renderHero(index) {
  const m = heroMovies[index];
  if (!m) return;
  const banner = document.getElementById('heroBanner');
  const inner  = document.getElementById('heroContent');
  const backdrop = m.backdrop_path ? `${IMG_BASE}w1280${m.backdrop_path}` : '';
  
  // Set background with zero-delay transition
  banner.style.backgroundImage = backdrop ? `url(${backdrop})` : 'none';
  banner.style.backgroundSize = 'cover';
  banner.style.backgroundPosition = 'center';

  const rating = m.vote_average ? m.vote_average.toFixed(1) : '?';
  const year   = (m.release_date || '').slice(0, 4);

  inner.innerHTML = `
    <div style="width:100%;display:flex;justify-content:space-between;align-items:flex-end;">
      <div style="flex:1;">
        <div class="hero-tag" style="display:flex;align-items:center;gap:8px;font-weight:700;font-size:1.2rem;letter-spacing:1px;text-shadow:2px 2px 4px rgba(0,0,0,0.8);">
          <div style="background:#E50914;color:#fff;padding:2px 6px;border-radius:2px;font-size:0.8rem;line-height:1;">N</div>
          <span>SERIES</span>
        </div>
        <h2 class="hero-title" style="font-family:'Helvetica Neue', sans-serif;font-size:4.5rem;font-weight:900;margin:10px 0 15px;line-height:1;text-shadow:2px 2px 10px rgba(0,0,0,0.8);max-width:700px;text-transform:uppercase;">${m.title || m.name}</h2>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:15px;text-shadow:2px 2px 4px rgba(0,0,0,0.8);font-size:1.1rem;font-weight:700;">
          <span style="color:#46d369;">98% Match</span>
          <span>${year}</span>
          <span style="border:1px solid rgba(255,255,255,0.4);padding:0 4px;">U/A 16+</span>
          <span>10 Episodes</span>
        </div>
        <p class="hero-overview" style="font-size:1.1rem;max-width:600px;line-height:1.4;text-shadow:2px 2px 4px rgba(0,0,0,0.8);margin-bottom:25px;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden">${m.overview || ''}</p>
        <div class="hero-btns" style="display:flex;gap:15px;align-items:center;">
          <button class="btn-play" onclick="playTrailer(${m.id})" style="background:#fff;color:#000;font-weight:700;font-size:1.2rem;padding:12px 28px;border-radius:4px;border:none;display:flex;align-items:center;gap:10px;cursor:pointer;transition:background 0.2s;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg> Play
          </button>
          <button class="btn-info" onclick="openMovie(${m.id},'movie')" style="background:rgba(109,109,110,0.7);color:#fff;font-weight:700;font-size:1.2rem;padding:12px 28px;border-radius:4px;border:none;display:flex;align-items:center;gap:10px;cursor:pointer;transition:background 0.2s;">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg> More Info
          </button>
        </div>
      </div>
      
      <!-- Right Side Widgets (Volume + Maturity Rating) -->
      <div style="display:flex;align-items:center;gap:0;">
        <div style="width:40px;height:40px;border:1px solid rgba(255,255,255,0.4);border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;margin-right:20px;background:rgba(0,0,0,0.4);backdrop-filter:blur(4px);">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z"/></svg>
        </div>
        <div style="background:rgba(51,51,51,0.6);backdrop-filter:blur(4px);border-left:3px solid #dcdcdc;padding:8px 30px 8px 12px;font-size:1.1rem;font-weight:500;">
          U/A 16+
        </div>
      </div>
    </div>
  `;
}

async function playTrailer(id, type = 'movie') {
  const banner = document.getElementById('heroBanner');
  if (!banner) return;
  
  if (heroTimer) {
     clearInterval(heroTimer);
     heroTimer = null;
  }

  const btns = banner.querySelector('.hero-btns');
  const originalBtns = btns ? btns.innerHTML : '';
  if (btns) btns.innerHTML = `<div style="display:flex;align-items:center;padding:12px 24px;background:rgba(229,9,20,0.8);border-radius:12px;color:#fff;font-weight:700;gap:10px;box-shadow:0 10px 30px rgba(0,0,0,0.5)"><div class="spinner" style="width:20px;height:20px;border-width:2px;border-top-color:#fff"></div> Loading Trailer...</div>`;

  try {
    const details = await api(`${type}/${id}`);
    const activeYTKey = document.getElementById('ytApiKeyInput')?.value.trim() || YT_API_KEY;
    let vId = null;
    
    try {
      const vData = await api(`${type}/${id}/videos`);
      const v = (vData.results || []).find(x => x.site === 'YouTube' && x.type === 'Trailer') || (vData.results || []).find(x => x.site === 'YouTube');
      if (v) vId = v.key;
    } catch(e) {}

    if (!vId && activeYTKey) {
      const q = encodeURIComponent(`${details.title || details.name} official trailer hd`);
      const res = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&q=${q}&key=${activeYTKey}&maxResults=1&type=video`);
      const d = await res.json();
      if (d.items && d.items[0]) vId = d.items[0].id.videoId;
    }

    if (btns) btns.innerHTML = originalBtns;
    if (vId) {
      if (window.CineMatch && details) {
        CineMatch.trackSignal({ 
          id, media_type: type, 
          title: details.title || details.name,
          poster_path: details.poster_path,
          genre_ids: (details.genres||[]).map(g=>g.id) 
        }, 'trailer');
      }
      openInlineTrailer(vId);
    } else { throw new Error(); }
  } catch(e) { 
    if (btns) btns.innerHTML = originalBtns; 
    openMovie(id, type); 
    startHeroTimer();
  }
}

// ── Inline Trailer Player Overlay ────────────────────────────
// Uses official YouTube IFrame Player API so onError fires for Error 153/150/101
let _ytCurrentVideoId = null;
let _ytApiReady = false;
let _ytApiLoading = false;

function _loadYTApi(callback) {
  if (_ytApiReady) { callback(); return; }
  if (_ytApiLoading) { const old = window.onYouTubeIframeAPIReady; window.onYouTubeIframeAPIReady = function(){ _ytApiReady=true; if(old) old(); callback(); }; return; }
  _ytApiLoading = true;
  window.onYouTubeIframeAPIReady = function() { _ytApiReady = true; callback(); };
  const s = document.createElement('script');
  s.src = 'https://www.youtube.com/iframe_api';
  document.head.appendChild(s);
}

function openInlineTrailer(vId) {
  _ytCurrentVideoId = vId;
  const existing = document.getElementById('inlineTrailerOverlay');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'inlineTrailerOverlay';
  overlay.style.cssText = `
    position:fixed;inset:0;z-index:99999;
    background:rgba(0,0,0,0.92);
    display:flex;align-items:center;justify-content:center;
    animation:fadeIn 0.25s ease;
    backdrop-filter:blur(8px);
  `;

  const thumb = `https://img.youtube.com/vi/${vId}/maxresdefault.jpg`;

  overlay.innerHTML = `
    <div id="trailerPlayerWrap" style="position:relative;width:min(90vw,1100px);aspect-ratio:16/9;border-radius:16px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,0.9);border:1px solid rgba(255,255,255,0.08);background:#000">
      <div id="ytTrailerIframe" style="width:100%;height:100%"></div>
      <div id="trailerErrorFallback" style="display:none;position:absolute;inset:0;background:linear-gradient(135deg,#0a0a0f,#1a1a2e);flex-direction:column;align-items:center;justify-content:center;gap:24px;text-align:center;padding:40px">
        <img src="${thumb}" onerror="this.style.display='none'" style="width:160px;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,0.8);opacity:0.85"/>
        <div>
          <div style="font-size:1.5rem;font-weight:800;color:#fff;margin-bottom:8px;font-family:'Outfit',sans-serif">Trailer Unavailable</div>
          <div style="font-size:0.9rem;color:rgba(255,255,255,0.6);max-width:340px;line-height:1.6">The video owner has disabled embedding. You can still watch it directly on YouTube.</div>
        </div>
        <a href="https://www.youtube.com/watch?v=${vId}" target="_blank" rel="noopener noreferrer" style="
          display:inline-flex;align-items:center;gap:10px;
          background:#ff0000;color:#fff;font-weight:700;font-size:0.95rem;
          padding:14px 32px;border-radius:50px;text-decoration:none;
          box-shadow:0 6px 30px rgba(255,0,0,0.4);transition:transform 0.2s;
        " onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
          Watch on YouTube
        </a>
        <button onclick="closeInlineTrailer()" style="background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.15);color:rgba(255,255,255,0.6);padding:10px 24px;border-radius:99px;cursor:pointer;font-size:0.85rem">Go Back</button>
      </div>
    </div>
    <button onclick="closeInlineTrailer()" style="
      position:fixed;top:24px;right:28px;
      width:44px;height:44px;
      background:rgba(255,255,255,0.12);
      border:1px solid rgba(255,255,255,0.2);
      border-radius:50%;color:#fff;font-size:1.2rem;
      cursor:pointer;display:flex;align-items:center;justify-content:center;
      backdrop-filter:blur(10px);transition:background 0.2s;
    " onmouseover="this.style.background='rgba(229,9,20,0.8)'" onmouseout="this.style.background='rgba(255,255,255,0.12)'">
      X
    </button>
  `;

  overlay.addEventListener('click', e => { if (e.target === overlay) closeInlineTrailer(); });
  document.body.appendChild(overlay);
  document.body.style.overflow = 'hidden';

  _loadYTApi(() => {
    const container = document.getElementById('ytTrailerIframe');
    if (!container) return;
    try {
      new YT.Player('ytTrailerIframe', {
        videoId: vId,
        playerVars: { autoplay: 1, rel: 0, modestbranding: 1 },
        events: {
          onError: function() { _showTrailerFallback(); }
        }
      });
    } catch(err) { _showTrailerFallback(); }
  });
}

function _showTrailerFallback() {
  const playerEl = document.getElementById('ytTrailerIframe');
  const fallback  = document.getElementById('trailerErrorFallback');
  if (playerEl) playerEl.style.display = 'none';
  if (fallback)  fallback.style.display = 'flex';
}
window._showTrailerFallback = _showTrailerFallback;


function closeInlineTrailer() {
  const overlay = document.getElementById('inlineTrailerOverlay');
  if (overlay) overlay.remove();
  document.body.style.overflow = 'auto';
  startHeroTimer();
}

// Helper removed as direct YouTube mode is now active
function closeHeroTrailer() {
  const o = document.getElementById('heroVideoOverlay');
  if (o) o.remove();
  startHeroTimer();
}

// ── Open Movie Detail Modal ───────────────────────────────────
async function openMovie(id, type = 'movie', autoPlay = false) {
  const overlay = document.getElementById('modalOverlay');
  if (!overlay) return console.error('Modal overlay not found');
  
  if (type === 'tv') type = 'tv';
  else type = 'movie';

  overlay.classList.add('open');
  document.body.style.overflow = 'hidden'; // Prevent scroll
  document.getElementById('modalInner').innerHTML = `
    <div style="height:350px;display:flex;align-items:center;justify-content:center">
      <div class="spinner"></div>
    </div>`;
  try {
    const [details, credits, videos, providers, similar] = await Promise.all([
      api(`${type}/${id}${type==='movie'?'?append_to_response=release_dates':'?append_to_response=content_ratings'}`),
      api(`${type}/${id}/credits`),
      api(`${type}/${id}/videos`),
      api(`${type}/${id}/watch/providers`),
      api(`${type}/${id}/similar`),
    ]);
    
    // Sync the YouTube API key from both storage and the input field for maximum reliability
    const activeYTKey = document.getElementById('ytApiKeyInput')?.value.trim() || YT_API_KEY;
    
    // Always attempt YouTube Search using your API key as priority
    let ytVideoId = null;
    if (activeYTKey) {
      const query = `${details.title || details.name} ${type} teaser trailer`;
      try {
        const ytRes = await fetch(`https://www.googleapis.com/youtube/v3/search?part=snippet&q=${encodeURIComponent(query)}&key=${activeYTKey}&maxResults=1&type=video`);
        const ytData = await ytRes.json();
        
        // Detailed logging to verify API usage
        if (ytData.error) {
           console.error("YouTube API Error:", ytData.error);
        } else if (ytData.items && ytData.items[0]) {
           ytVideoId = ytData.items[0].id.videoId;
           console.log("Direct YouTube API Success! Found video:", ytVideoId);
        } else {
           console.warn("YouTube API returned no results for:", query);
        }
      } catch(e) { 
        console.error("Critical YouTube API connectivity error:", e); 
      }
    }

    renderModal(details, credits, videos, providers, similar, type, autoPlay, ytVideoId);
  } catch(e) {
    document.getElementById('modalInner').innerHTML = `
      <div style="padding:60px;text-align:center;color:var(--text3);display:flex;flex-direction:column;align-items:center;gap:20px">
        <div style="font-size:4rem;opacity:0.5">🎬</div>
        <div>
          <h3 style="color:#fff;margin-bottom:8px">Details Unavailable</h3>
          <p>We encountered an error loading this title's information. Please check your connection or API key.</p>
        </div>
        <button class="modal-btn mbt-watch" onclick="closeModalBtn()">Return to Discovery</button>
      </div>`;
  }
}

function renderModal(m, credits, videos, providers, similar, type, autoPlay, searchVideoId = null) {
  const backdropUrl = m.backdrop_path ? `${IMG_BASE}w1280${m.backdrop_path}` : '';
  const posterUrl   = m.poster_path   ? `${IMG_BASE}w342${m.poster_path}`   : '';
  const rating  = m.vote_average ? m.vote_average.toFixed(1) : 'N/A';
  const runtime = m.runtime ? `${Math.floor(m.runtime/60)}h ${m.runtime%60}m` : '';
  const year    = (m.release_date || m.first_air_date || '').slice(0, 4);
  const genres  = (m.genres || []).map(g => `<span class="modal-pill pill-genre">${g.name}</span>`).join('');

  // Trailer logic: PRIORitize YouTube API results for "Direct" playback using user's key
  const vidResults = videos.results || [];
  const tmdbVideo = vidResults.find(v => v.type === 'Trailer' && v.site === 'YouTube')
              || vidResults.find(v => v.type === 'Teaser' && v.site === 'YouTube')
              || vidResults.find(v => v.site === 'YouTube');
  
  // Use searchVideoId (YouTube API result) FIRST if available, fallback to TMDB
  const videoId = searchVideoId || (tmdbVideo ? tmdbVideo.key : null);

  let trailerHTML = '';
  if (videoId) {
    trailerHTML = `
      <div id="modalTrailerWrap" style="position:absolute;inset:0;width:100%;height:100%;background:#000;cursor:pointer" onclick="openInlineTrailer('${videoId}')">
         <img src="${backdropUrl}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.8;filter:brightness(0.7)"/>
         <div style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.1)">
            <div class="modal-banner-play-btn" style="width:70px;height:70px;background:rgba(229,9,20,0.9);border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:2.2rem;color:#fff;box-shadow:0 0 40px rgba(229,9,20,0.6);animation:pulseGlow 2s infinite;padding-left:6px">▶</div>
         </div>
      </div>`;
  } else if (backdropUrl) {
    trailerHTML = `<img src="${backdropUrl}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;"/>`;
  } else {
    // Replaced generic error symbol with Movie Title and Poster as requested
    trailerHTML = `
      <div style="position:absolute;inset:0;width:100%;height:100%;background:#111;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 100px #000">
        ${posterUrl ? `<img src="${posterUrl}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0.2;filter:blur(8px)"/>` : ''}
        <div style="position:relative;z-index:2;text-align:center;padding:20px;display:flex;flex-direction:column;align-items:center;gap:15px">
          ${posterUrl ? `<img src="${posterUrl}" style="width:110px;height:160px;object-fit:cover;border-radius:10px;box-shadow:0 15px 35px rgba(0,0,0,0.8);border:1px solid rgba(255,255,255,0.1)"/>` : '<div style="font-size:4rem">🎬</div>'}
          <div>
            <h3 style="margin:0;font-size:1.6rem;color:#fff;font-family:'Helvetica Neue', Arial, sans-serif;font-weight:800">${m.title || m.name}</h3>
            <div style="margin-top:5px;display:flex;align-items:center;justify-content:center;gap:10px;color:rgba(255,255,255,0.8);font-weight:700;font-size:0.9rem">
               <span>${year}</span> • <span>⭐ ${rating}</span>
            </div>
          </div>
        </div>
      </div>`;
  }

  // Cast analysis
  const cast = (credits.cast || []).slice(0, 15);
  const director = (credits.crew || []).find(c => c.job === 'Director');
  const males   = cast.filter(a => a.gender === 2).slice(0, 3);
  const females = cast.filter(a => a.gender === 1).slice(0, 3);

  function castCard(person, role) {
    const photo = person.profile_path ? `${IMG_BASE}w185${person.profile_path}` : '';
    const labels = { hero:'Hero', heroine:'Heroine', director:'Director', producer:'Producer', cast:'Cast' };
    const classes= { hero:'role-hero', heroine:'role-heroine', director:'role-director', producer:'role-director', cast:'role-cast' };
    return `<div class="cast-card" onclick="searchPerson('${(person.name||'').replace(/'/g,"\\'")}')">
      ${photo ? `<img class="cast-photo" src="${photo}" alt="${person.name}" loading="lazy"/>` : `<div class="cast-photo" style="display:flex;align-items:center;justify-content:center;font-size:2rem;background:#222">👤</div>`}
      <span class="cast-role-badge ${classes[role]}">${labels[role]}</span>
      <div class="cast-name">${person.name}</div>
      <div class="cast-char">${person.character||person.job||''}</div>
    </div>`;
  }

  let castHTML = '';
  if (director) castHTML += castCard(director, 'director');
  males.forEach(a   => { castHTML += castCard(a, 'hero'); });
  females.forEach(a => { castHTML += castCard(a, 'heroine'); });
  cast.filter(a => !males.includes(a) && !females.includes(a)).slice(0,6).forEach(a => { castHTML += castCard(a, 'cast'); });

  // Streaming providers: Aggregate from ALL global regions for maximum discovery
  const watchData = providers.results || {};
  const streamOptions = [];
  
  Object.values(watchData).forEach(region => {
    if (region.flatrate) region.flatrate.forEach(p => streamOptions.push({...p, type: 'Subscription'}));
    if (region.free) region.free.forEach(p => streamOptions.push({...p, type: 'Free'}));
    if (region.ads) region.ads.forEach(p => streamOptions.push({...p, type: 'With Ads'}));
    if (region.rent) region.rent.forEach(p => streamOptions.push({...p, type: 'Rent'}));
    if (region.buy) region.buy.forEach(p => streamOptions.push({...p, type: 'Buy'}));
  });

  // Remove duplicates
  const uniqueProviders = [];
  const seenIds = new Set();
  streamOptions.forEach(p => {
    if (!seenIds.has(p.provider_id)) {
      uniqueProviders.push(p);
      seenIds.add(p.provider_id);
    }
  });

  let streamHTML = '';
  if (uniqueProviders.length) {
    streamHTML = uniqueProviders.slice(0, 10).map(p => {
      const logo = p.logo_path ? `${IMG_BASE}w92${p.logo_path}` : '';
      let typeLabel = p.type;
      let typeClass = p.type === 'Free' ? 'wp-type free' : 'wp-type';
      return `<div class="wp-item">
        ${logo ? `<img class="wp-logo" src="${logo}" alt="${p.provider_name}"/>` : ''}
        <div><div class="wp-name">${p.provider_name}</div><div class="${typeClass}">${typeLabel}</div></div>
      </div>`;
    }).join('');
  } else {
    const isReleased = m.status === 'Released' || (m.release_date && new Date(m.release_date) < new Date());
    const query = encodeURIComponent(`${m.title || m.name} ${year} where to watch streaming digital`);
    
    streamHTML = `
      <div class="no-stream-container">
        <div class="no-stream-content">
          <div class="no-stream-icon">⚡️</div>
          <div class="no-stream-text">
            <h4>${isReleased ? 'Global Provider Data Unavailable' : 'Coming Soon to Streaming'}</h4>
            <p>${isReleased ? 'We couldn\'t find active streaming links in our current provider database.' : 'This title hasn\'t been released for digital streaming yet.'}</p>
          </div>
        </div>
        <div class="no-stream-actions">
          <button class="ns-btn google" onclick="window.open('https://www.google.com/search?q=${query}','_blank')">🌐 Search Google</button>
          <button class="ns-btn justwatch" onclick="window.open('https://www.justwatch.com/search?q=${encodeURIComponent(m.title || m.name)}','_blank')">🍿 Check JustWatch</button>
        </div>
      </div>`;
  }


  // Similar movies
  const simCards = (similar.results || []).slice(0, 10).map(s => {
    const sPost = s.poster_path ? `${IMG_BASE}w154${s.poster_path}` : '';
    return `<div class="movie-card" style="--card-w:120px;--card-h:180px" onclick="openMovie(${s.id},'${type}')">
      ${sPost ? `<img class="card-poster" src="${sPost}" loading="lazy"/>` : `<div class="card-poster" style="background:#222;display:flex;align-items:center;justify-content:center;font-size:2rem">🎬</div>`}
      <div class="card-body"><div class="card-name" title="${s.title||s.name}">${s.title||s.name}</div></div>
    </div>`;
  }).join('');

  // Budget / Revenue
  const budget  = m.budget  ? `$${(m.budget/1e6).toFixed(1)}M`  : 'N/A';
  const revenue = m.revenue ? `$${(m.revenue/1e6).toFixed(1)}M` : 'N/A';
  const lang    = LANGUAGES.find(l => l.code === m.original_language);
  const langName= lang ? lang.name : m.original_language;

  const castList = (cast.cast||[]).slice(0,6).map(c=>c.name).join(', ') || 'Unknown';
  const genreList = (m.genres||[]).map(g=>g.name).join(', ') || 'Unknown';

  document.getElementById('modalInner').innerHTML = `
    <div class="modal-hero-header" style="position:relative;width:100%;padding-top:56.25%;background:#000;border-radius:16px 16px 0 0;overflow:hidden">
      ${trailerHTML ? trailerHTML : (backdropUrl ? `<img src="${backdropUrl}" style="position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;"/>` : '')}
      <div style="position:absolute;bottom:0;left:0;right:0;height:40%;background:linear-gradient(to top, #181818 0%, transparent 100%);z-index:1;"></div>
      <div style="position:absolute;bottom:24px;left:40px;z-index:2;width:100%;">
        <h2 style="font-size:3rem;font-weight:900;text-shadow:2px 2px 10px rgba(0,0,0,0.8);max-width:80%;font-family:'Helvetica Neue', Arial, sans-serif;">${m.title || m.name}</h2>
          ${videoId && !trailerHTML ? `<button class="modal-btn" onclick="startModalTrailer('${videoId}')" style="background:#fff;color:#000;font-weight:700;font-size:1.1rem;padding:10px 24px;border-radius:4px;border:none;cursor:pointer;display:flex;align-items:center;gap:8px"><svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg> Play</button>` : `<button class="modal-btn" onclick="window.open('https://www.themoviedb.org/${type}/${m.id}','_blank')" style="background:#fff;color:#000;font-weight:700;font-size:1.1rem;padding:10px 24px;border-radius:4px;border:none;cursor:pointer;display:flex;align-items:center;gap:8px">ℹ Details</button>`}
          <button id="cm_list_${m.id}" onclick="toggleMyList(this, ${m.id}, '${m.title ? m.title.replace(/'/g,"\\'") : (m.name?m.name.replace(/'/g,"\\'"): '')}', '${m.backdrop_path||m.poster_path}', '${type}')" style="width:40px;height:40px;border-radius:50%;background:rgba(42,42,42,0.6);border:1px solid rgba(255,255,255,0.4);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:1.5rem" title="My List">${isInMyList(m.id) ? '✓' : '+'}</button>
          <button id="cm_like_${m.id}" onclick="cmToggleLike(${m.id},'${type}',${JSON.stringify((m.genres||[]).map(g=>g.id))},'like')" style="width:40px;height:40px;border-radius:50%;background:rgba(42,42,42,0.6);border:1px solid rgba(255,255,255,0.4);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:1.1rem" class="cm-like-btn">👍</button>
          <button id="cm_dis_${m.id}" onclick="cmToggleLike(${m.id},'${type}',${JSON.stringify((m.genres||[]).map(g=>g.id))},'dislike')" style="width:40px;height:40px;border-radius:50%;background:rgba(42,42,42,0.6);border:1px solid rgba(255,255,255,0.4);color:#fff;cursor:pointer;display:flex;align-items:center;justify-content:center;font-size:1.1rem" class="cm-dislike-btn">👎</button>
        </div>
      </div>
    </div>
    
    <div class="modal-body" style="padding:40px;background:#181818;border-radius:0 0 16px 16px">
      <div style="display:grid;grid-template-columns:70% 30%;gap:40px;margin-bottom:40px;">
        <div>
          <div style="display:flex;align-items:center;gap:12px;margin-bottom:20px;font-size:1rem;">
            <span style="color:#46d369;font-weight:700;font-size:1.1rem;">97% Match</span>
            <span style="color:#e5e5e5;font-weight:500;">${year}</span>
            <span style="border:1px solid rgba(255,255,255,0.4);padding:2px 6px;border-radius:2px;font-size:0.8rem;color:#e5e5e5;">16+</span>
            ${m.number_of_seasons ? `<span style="color:#e5e5e5;">${m.number_of_seasons} Seasons</span>` : `<span style="color:#e5e5e5;">${runtime || '1h 50m'}</span>`}
            <span style="border:1px solid rgba(255,255,255,0.4);padding:0 4px;border-radius:2px;font-size:0.7rem;color:#e5e5e5;">HD</span>
          </div>
          <p style="font-size:1.1rem;line-height:1.6;color:#e5e5e5;">${m.overview || 'No description available for this title.'}</p>
        </div>
        <div style="font-size:0.9rem;line-height:1.4;color:var(--text3);">
          <div style="margin-bottom:12px"><span style="color:#777;">Cast: </span><span style="color:#e5e5e5;">${castList}</span></div>
          <div style="margin-bottom:12px"><span style="color:#777;">Genres: </span><span style="color:#e5e5e5;">${genreList}</span></div>
          <div><span style="color:#777;">This show is: </span><span style="color:#e5e5e5;">Exciting, Suspenseful</span></div>
        </div>
      </div>

      <div class="modal-section-title" style="font-size:1.5rem;font-weight:700;margin-bottom:20px;font-family:'Helvetica Neue', sans-serif;">More Like This</div>
      <div class="similar-row" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(200px, 1fr));gap:20px;">
        ${(similar.results||[]).slice(0,12).map(s => {
          const sPost = s.backdrop_path ? `${IMG_BASE}w300${s.backdrop_path}` : (s.poster_path ? `${IMG_BASE}w154${s.poster_path}` : '');
          const sYear = (s.release_date || s.first_air_date || '').slice(0,4);
          return `
            <div class="similar-card" style="background:#2f2f2f;border-radius:4px;overflow:hidden;cursor:pointer;" onclick="openMovie(${s.id},'${type}')">
              ${sPost ? `<img src="${sPost}" style="width:100%;height:115px;object-fit:cover;display:block;" loading="lazy"/>` : `<div style="width:100%;height:115px;background:#141414;display:flex;align-items:center;justify-content:center;font-size:2rem;">🎬</div>`}
              <div style="padding:16px;">
                <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;">
                  <span style="color:#46d369;font-weight:700;font-size:0.8rem;">95% Match</span>
                  <span style="color:#fff;font-size:0.9rem;font-weight:700;border:2px solid rgba(255,255,255,0.4);border-radius:50%;width:30px;height:30px;display:flex;justify-content:center;align-items:center;">+</span>
                </div>
                <div style="font-size:0.8rem;color:#777;margin-bottom:8px;">${sYear}</div>
                <div style="color:#d2d2d2;font-size:0.9rem;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden;line-height:1.4;">${s.overview || 'Description unavailable.'}</div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
      
      ${streamHTML && !streamHTML.includes('no-stream-container') ? `<div class="modal-section-title" style="font-size:1.5rem;font-weight:700;margin:30px 0 20px;">Where to Watch</div><div class="watch-providers">${streamHTML}</div>` : ''}
    </div>`;

  // ── CineMatch: Track this as a 'view' signal (implicit interest)
  if (window.CineMatch) {
    const movieObj = {
      id: m.id,
      title: m.title || m.name,
      poster_path: m.poster_path,
      genre_ids: (m.genres||[]).map(g=>g.id),
      media_type: type
    };
    CineMatch.trackSignal(movieObj, 'view');
    // Restore like/dislike button state
    const p = CineMatch.getP();
    const rec = p.interactions[String(m.id)];
    if (rec?.signals.includes('like'))    { const b=document.getElementById('cm_like_'+m.id); if(b) b.classList.add('cm-active'); }
    if (rec?.signals.includes('dislike')) { const b=document.getElementById('cm_dis_'+m.id);  if(b) b.classList.add('cm-active'); }
  }
}

function startModalTrailer(vId) {
  openInlineTrailer(vId);
}

// ── CineMatch Modal Actions ───────────────────────────────────
function cmToggleLike(id, type, genres, signal) {
  if (!window.CineMatch) return;
  const btnL = document.getElementById('cm_like_' + id);
  const btnD = document.getElementById('cm_dis_' + id);
  const m = { id, media_type: type, genre_ids: genres };

  const active = CineMatch.handleLike(m, signal);
  
  // UI toggle logic
  if (signal === 'like') {
    if (active) { btnL.classList.add('cm-active'); if(btnD) btnD.classList.remove('cm-active'); }
    else btnL.classList.remove('cm-active');
  } else {
    if (active) { btnD.classList.add('cm-active'); if(btnL) btnL.classList.remove('cm-active'); }
    else btnD.classList.remove('cm-active');
  }
}

function closeModal(e) { if (e.target === e.currentTarget) closeModalBtn(); }
function closeModalBtn() {
  document.getElementById('modalOverlay').classList.remove('open');
  document.getElementById('modalInner').innerHTML = '';
  document.body.style.overflow = 'auto'; // Restore scroll
}

// ── Search ────────────────────────────────────────────────────
function setupSearch() {
  const input = document.getElementById('searchInput');
  const overlay = document.getElementById('searchOverlay');
  const querySpan = document.getElementById('searchOverlayQuery');

  input.addEventListener('input', function() {
    clearTimeout(searchTimer);
    const q = this.value.trim();
    if (!q) { overlay.style.display = 'none'; return; }
    
    // Position overlay correctly below navbar
    overlay.style.top = document.getElementById('navbar').offsetHeight + 'px';
    
    searchTimer = setTimeout(() => {
        querySpan.textContent = q;
        liveSearch(q);
        logSearch(q); // Save search locally
    }, 400);
  });
}

async function liveSearch(query) {
  const overlay = document.getElementById('searchOverlay');
  const resultsContainer = document.getElementById('searchOverlayResults');
  
  try {
    const data = await api(`search/multi?query=${encodeURIComponent(query)}&include_adult=false`);
    const results = (data.results || []).filter(r => r.media_type !== 'person').slice(0, 20);
    
    resultsContainer.innerHTML = results.map(m => {
      const poster = m.backdrop_path ? `${IMG_BASE}w300${m.backdrop_path}` : (m.poster_path ? `${IMG_BASE}w342${m.poster_path}` : '');
      const title  = m.title || m.name;
      const year   = (m.release_date || m.first_air_date || '').slice(0, 4);
      return `<div style="background:#181818;border-radius:4px;overflow:hidden;cursor:pointer;transition:transform 0.2s" onclick="openMovie(${m.id},'${m.media_type||'movie'}')" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
        ${poster ? `<img src="${poster}" style="width:100%;height:130px;object-fit:cover;display:block;" loading="lazy"/>` : `<div style="width:100%;height:130px;background:#222;display:flex;align-items:center;justify-content:center;font-size:2rem">🎬</div>`}
        <div style="padding:10px;">
          <div style="font-weight:700;color:#fff;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${title}</div>
          <div style="font-size:0.75rem;color:#777;margin-top:4px;">${year} • ${m.media_type === 'tv' ? 'TV' : 'Movie'}</div>
        </div>
      </div>`;
    }).join('');
    
    if (results.length === 0) resultsContainer.innerHTML = '<div style="color:#777;font-size:1.2rem;padding:20px 0;">No matching titles found.</div>';
    
    overlay.style.display = 'block';
  } catch {}
}

// ── My List Logic ───────────────────────────────────────────
function getMyList() {
  return JSON.parse(localStorage.getItem('cineworld_mylist') || '[]');
}

function isInMyList(id) {
  return getMyList().some(m => m.id === id);
}

function toggleMyList(btn, id, title, image_path, media_type) {
  let list = getMyList();
  const index = list.findIndex(m => m.id === id);
  if (index >= 0) {
    list.splice(index, 1);
    btn.textContent = '+';
  } else {
    list.push({ id, title, backdrop_path: image_path, media_type });
    btn.textContent = '✓';
  }
  localStorage.setItem('cineworld_mylist', JSON.stringify(list));
}

function renderMyList() {
  // Clear search overlay if open
  document.getElementById('searchInput').value = '';
  document.getElementById('searchOverlay').style.display = 'none';

  // Hide generic rows, show the grid area like loadSection
  document.getElementById('heroBanner').style.display = 'none';
  const moviesGrid = document.getElementById('moviesGrid');
  const view = document.getElementById('movieGridView');
  
  // Hide all standard rows
  document.querySelectorAll('.row-section').forEach(el => el.style.display = 'none');
  moviesGrid.style.display = 'block';
  document.getElementById('gridHeaderTitle').textContent = 'My List';
  document.getElementById('gridFilters').style.display = 'none';
  document.querySelector('.pagination').style.display = 'none';

  const list = getMyList();
  if (list.length === 0) {
    view.innerHTML = '<div style="padding:40px;text-align:center;color:#777;font-size:1.2rem;">Your list is empty. Add movies and TV shows you want to watch later!</div>';
    return;
  }

  view.innerHTML = list.map(m => {
    const poster = m.backdrop_path ? `${IMG_BASE}w300${m.backdrop_path}` : '';
    return `<div style="background:#181818;border-radius:4px;overflow:hidden;cursor:pointer;transition:transform 0.2s" onclick="openMovie(${m.id},'${m.media_type||'movie'}')" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
      ${poster ? `<img src="${poster}" style="width:100%;height:130px;object-fit:cover;display:block;" loading="lazy"/>` : `<div style="width:100%;height:130px;background:#222;display:flex;align-items:center;justify-content:center;font-size:2rem">🎬</div>`}
      <div style="padding:10px;">
        <div style="font-weight:700;color:#fff;font-size:0.9rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${m.title}</div>
      </div>
    </div>`;
  }).join('');
}

function searchPerson(name) {
  document.getElementById('globalSearch').value = name;
  liveSearch(name);
}

// ── See All Grid ──────────────────────────────────────────────
async function seeAll(endpoint) {
  gridEndpoint = endpoint;
  gridPage = 1;
  document.getElementById('gridSection').style.display = 'block';
  const title = endpoint.split('/').pop().replace(/_/g,' ').replace('?','').toUpperCase();
  document.getElementById('gridTitle').textContent = '🎬 ' + title;
  document.getElementById('gridSection').scrollIntoView({ behavior: 'smooth' });
  await loadGrid();
}

async function loadGrid() {
  const container = document.getElementById('movieGridView');
  container.innerHTML = Array(20).fill('<div class="skeleton-card"></div>').join('');
  try {
    const year  = document.getElementById('gridYear').value;
    const sort  = document.getElementById('gridSort').value;
    let ep = gridEndpoint;
    const extras = [];
    if (year) extras.push(`primary_release_year=${year}`);
    if (sort && !ep.includes('trending')) extras.push(`sort_by=${sort}`);
    if (selectedGenreIds.length) extras.push(`with_genres=${selectedGenreIds.join(',')}`);
    if (currentLang) extras.push(`with_original_language=${currentLang}`);
    extras.push(`page=${gridPage}`);
    if (extras.length) ep += (ep.includes('?') ? '&' : '?') + extras.join('&');

    const data = await api(ep);
    container.innerHTML = '';
    (data.results || []).forEach(m => container.appendChild(createCard(m, false)));

    // Update global counter
    const counter = document.getElementById('resultsCount');
    if (counter && data.total_results) {
      counter.textContent = data.total_results.toLocaleString() + ' in ' + document.getElementById('gridTitle').textContent.replace('🎬 ','');
      counter.style.background = 'rgba(168,85,247,0.1)';
      counter.style.borderColor = 'rgba(168,85,247,0.3)';
      counter.style.color = '#a855f7';
    }

    // Pagination
    renderPagination(data.page, data.total_pages);
  } catch { container.innerHTML = '<p style="color:#666;padding:20px">Failed to load.</p>'; }
}

function renderPagination(page, total) {
  const pg = document.getElementById('pagination');
  const max = Math.min(total, 500);
  let html = '';
  if (page > 1) html += `<button class="page-btn" onclick="goPage(${page-1})">← Prev</button>`;
  const start = Math.max(1, page - 3);
  const end   = Math.min(max, page + 3);
  for (let p = start; p <= end; p++) {
    html += `<button class="page-btn ${p===page?'active':''}" onclick="goPage(${p})">${p}</button>`;
  }
  if (page < max) html += `<button class="page-btn" onclick="goPage(${page+1})">Next →</button>`;
  pg.innerHTML = html;
}

function goPage(p) {
  gridPage = p;
  loadGrid();
  document.getElementById('gridSection').scrollIntoView({ behavior: 'smooth' });
}

function applyGridFilters() { 
  gridPage = 1; 
  loadGrid(); 
}

function closeGrid() {
  document.getElementById('gridSection').style.display = 'none';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function loadSection(type) {
  const today = new Date().toISOString().split('T')[0];
  const map = {
    trending:    'trending/movie/day',
    now_playing: 'discover/movie?sort_by=popularity.desc&release_date.lte='+today,
    upcoming:    'discover/movie?sort_by=popularity.desc&release_date.gte='+today,
    top_rated:   'discover/movie?sort_by=vote_average.desc&vote_count.gte=200',
    free:        'discover/movie?with_watch_monetization_types=free&watch_region=IN&sort_by=popularity.desc',
    tv_trending: 'trending/tv/day',
    tv_popular:  'tv/popular'
  };
  if (map[type]) {
    // If it's the Top Rated button, set the sorting dropdown to 'Rating' automatically
    if (type === 'top_rated') document.getElementById('gridSort').value = 'vote_average.desc';
    else document.getElementById('gridSort').value = 'popularity.desc';
    seeAll(map[type]);
  }
}

function scrollToTop() { window.scrollTo({ top: 0, behavior: 'smooth' }); }

// ── Loader ────────────────────────────────────────────────────
function showLoader() { document.getElementById('globalLoader').style.display = 'flex'; }
function hideLoader() { document.getElementById('globalLoader').style.display = 'none'; }

// Allow Enter key on setup screen
document.addEventListener('DOMContentLoaded', () => {
  const inp = document.getElementById('apiKeyInput');
  if (inp) inp.addEventListener('keydown', e => { if (e.key === 'Enter') launchApp(); });
});
