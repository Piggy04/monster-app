// "Il tuo anno": resoconto annuale di bevute e collezione (sezione temporanea)
(function () {
  const token = localStorage.getItem('token');
  if (!token) { window.location.href = 'index.html'; return; }
  const ANNO = new Date().getFullYear();
  const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  const GIORNI = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];

  const get = url => fetch(`${API_URL}${url}`, { headers: { Authorization: `Bearer ${token}` } })
    .then(r => (r.ok ? r.json() : null)).catch(() => null);

  function piuFrequente(lista) {
    const conti = new Map();
    lista.forEach(x => conti.set(x, (conti.get(x) || 0) + 1));
    let top = null, n = 0;
    conti.forEach((v, k) => { if (v > n) { top = k; n = v; } });
    return { top, n };
  }

  const num = n => Number(n || 0).toLocaleString('it-IT');

  function card(classe, etichetta, grande, sotto) {
    return `<article class="anno-card ${classe}">
      <p class="anno-etichetta">${etichetta}</p>
      <p class="anno-grande">${grande}</p>
      ${sotto ? `<p class="anno-sotto">${sotto}</p>` : ''}
    </article>`;
  }

  async function carica() {
    const username = localStorage.getItem('username') || '';
    document.getElementById('annoSaluto').textContent = username ? `${username}, ecco com'è andata quest'anno.` : '';

    const [bevuteTutte, collezione, stats] = await Promise.all([get('/bevute'), get('/collezione/completa'), get('/statistiche')]);
    const box = document.getElementById('annoContainer');
    if (!bevuteTutte && !collezione) {
      box.innerHTML = '<p class="no-results">Non riesco a caricare i dati adesso. Riprova tra poco.</p>';
      return;
    }

    const bevute = (bevuteTutte || []).filter(b => new Date(b.data).getFullYear() === ANNO);
    const carte = [];

    // ----- Bevute -----
    if (bevute.length) {
      const caff = bevute.reduce((s, b) => s + (Number(b.varianteId?.caffeina_mg) || 0), 0);
      const kcal = bevute.reduce((s, b) => s + (Number(b.varianteId?.calorie_kcal) || 0), 0);
      const nomi = bevute.map(b => {
        const v = b.varianteId;
        if (!v) return null;
        return [v.lattina_id?.nome, v.nome].filter(Boolean).join(' · ');
      }).filter(Boolean);
      const pref = piuFrequente(nomi);
      const mese = piuFrequente(bevute.map(b => new Date(b.data).getMonth()));
      const giorno = piuFrequente(bevute.map(b => new Date(b.data).getDay()));
      const giorniDiversi = new Set(bevute.map(b => new Date(b.data).toDateString())).size;
      const diverse = new Set(nomi).size;

      carte.push(card('anno-hero', 'Monster bevute nel ' + ANNO, num(bevute.length),
        `in ${num(giorniDiversi)} giorni diversi`));
      if (pref.top) carte.push(card('anno-accento', 'La tua preferita', escapeHtml(pref.top), `bevuta ${pref.n} ${pref.n === 1 ? 'volta' : 'volte'}`));
      carte.push(card('', 'Gusti diversi provati', num(diverse), diverse > 10 ? 'Palato curioso.' : 'Fedele ai tuoi gusti.'));
      if (caff) carte.push(card('anno-segnale', 'Caffeina totale', `${num(Math.round(caff))} mg`, `circa ${num(Math.round(caff / 80))} caffè espresso`));
      if (kcal) carte.push(card('', 'Calorie', `${num(Math.round(kcal))} kcal`, ''));
      carte.push(card('', 'Il tuo mese più carico', MESI[mese.top], `${mese.n} Monster`));
      carte.push(card('', 'Il giorno preferito', GIORNI[giorno.top], `${giorno.n} Monster in tutto l'anno`));
    } else {
      carte.push(card('anno-hero', 'Monster bevute nel ' + ANNO, '0', 'Registrale nella pagina Bevute e il prossimo resoconto sarà pieno.'));
    }

    // ----- Collezione -----
    if (collezione && collezione.length) {
      let ho = 0, tot = 0, piene = 0, catComplete = 0;
      let migliore = { nome: '', perc: -1 };
      collezione.forEach(c => {
        let cHo = 0, cTot = 0;
        c.lattine.forEach(l => l.varianti.forEach(v => {
          cTot++; if (v.posseduta) { cHo++; if (v.stato === 'piena') piene++; }
        }));
        ho += cHo; tot += cTot;
        if (cTot && cHo === cTot) catComplete++;
        const p = cTot ? cHo / cTot : 0;
        if (p > migliore.perc) migliore = { nome: c.nome, perc: p };
      });
      const perc = tot ? Math.round(ho / tot * 100) : 0;
      carte.push(card('anno-hero anno-collezione', 'La tua collezione', `${num(ho)}<span>/${num(tot)}</span>`,
        `<span class="anno-barra"><span style="width:${perc}%"></span></span>${perc}% delle varianti esistenti`));
      if (stats) carte.push(card('', 'Mostri diversi', num(stats.mostriPosseduti), `su ${num(stats.mostriTotali)} in archivio`));
      if (migliore.nome) carte.push(card('anno-accento', 'La categoria più tua', escapeHtml(migliore.nome), `${Math.round(migliore.perc * 100)}% completata`));
      carte.push(card('', 'Categorie complete', num(catComplete), catComplete ? 'Da vero collezionista.' : 'La prossima è vicina.'));
      if (ho) carte.push(card('', 'Ancora sigillate', num(piene), `lattine piene sullo scaffale`));
    }

    box.innerHTML = carte.join('');
    // Le card compaiono una dopo l'altra mentre scorri
    const oss = 'IntersectionObserver' in window ? new IntersectionObserver(voci => voci.forEach(v => {
      if (v.isIntersecting) { v.target.classList.add('vista'); oss.unobserve(v.target); }
    }), { threshold: 0.2 }) : null;
    box.querySelectorAll('.anno-card').forEach((c, i) => {
      c.style.setProperty('--ritardo', `${(i % 3) * 80}ms`);
      if (oss) oss.observe(c); else c.classList.add('vista');
    });
  }

  document.addEventListener('DOMContentLoaded', carica);
})();
