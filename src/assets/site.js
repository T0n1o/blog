(() => {
  const campoBusca = document.getElementById('busca');
  const botoesFiltro = [...document.querySelectorAll('.filtro')];
  const itensPost = [...document.querySelectorAll('.post')];
  const contagem = document.getElementById('contagem');
  const vazio = document.getElementById('vazio');
  let filtroAtual = 'todos';
  const normalizar = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

  function filtrarArtigos() {
    if (!campoBusca) return;
    const termo = normalizar(campoBusca.value.trim());
    let visiveis = 0;
    for (const item of itensPost) {
      const mesmaCategoria = filtroAtual === 'todos' || item.dataset.categoria === filtroAtual;
      const combina = !termo || item.dataset.busca.includes(termo);
      item.hidden = !(mesmaCategoria && combina);
      if (!item.hidden) visiveis++;
    }
    if (contagem) contagem.textContent = `${String(visiveis).padStart(2, '0')} ${visiveis === 1 ? 'POST' : 'POSTS'}`;
    if (vazio) vazio.hidden = visiveis > 0;
  }

  if (campoBusca) {
    for (const item of itensPost) item.dataset.busca = normalizar(item.textContent);
    for (const botao of botoesFiltro) {
      botao.addEventListener('click', () => {
        filtroAtual = botao.dataset.filtro;
        for (const outro of botoesFiltro) {
          const ativo = outro === botao;
          outro.classList.toggle('ativo', ativo);
          outro.setAttribute('aria-pressed', String(ativo));
        }
        filtrarArtigos();
      });
    }
    campoBusca.addEventListener('input', filtrarArtigos);
    campoBusca.addEventListener('search', filtrarArtigos);
    const formBusca = document.getElementById('form-busca');
    if (formBusca) formBusca.addEventListener('submit', (evento) => evento.preventDefault());
    addEventListener('keydown', (evento) => {
      const alvo = document.activeElement;
      const digitando = alvo && (/^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName) || alvo.isContentEditable);
      if (evento.key === '/' && !digitando && !evento.ctrlKey && !evento.metaKey && !evento.altKey) {
        evento.preventDefault();
        campoBusca.focus();
      } else if (evento.key === 'Escape' && alvo === campoBusca) {
        campoBusca.value = '';
        filtrarArtigos();
        campoBusca.blur();
      }
    });
    filtrarArtigos();
  }

  const botoesIdioma = [...document.querySelectorAll('.idioma-btn')];
  const textosIdioma = [...document.querySelectorAll('[data-pt][data-en]')];
  function aplicarIdioma(idioma) {
    document.documentElement.lang = idioma === 'en' ? 'en' : 'pt-BR';
    document.documentElement.dataset.idioma = idioma;
    for (const el of textosIdioma) el.textContent = el.dataset[idioma];
    if (campoBusca) {
      campoBusca.placeholder = idioma === 'en' ? 'search articles...' : 'buscar artigos...';
      campoBusca.setAttribute('aria-label', idioma === 'en' ? 'Search articles' : 'Pesquisar artigos');
      for (const item of itensPost) item.dataset.busca = normalizar(item.textContent);
      filtrarArtigos();
    }
    for (const botao of botoesIdioma) {
      const ativo = botao.dataset.idioma === idioma;
      botao.classList.toggle('ativo', ativo);
      botao.setAttribute('aria-pressed', String(ativo));
    }
  }
  for (const botao of botoesIdioma) {
    botao.addEventListener('click', () => {
      if (botao.dataset.idioma !== document.documentElement.dataset.idioma) aplicarIdioma(botao.dataset.idioma);
    });
  }
})();
