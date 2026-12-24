(() => {
  const idioma = () => (document.documentElement.dataset.idioma === 'en' ? 'en' : 'pt');

  function copiarFallback(texto) {
    const area = document.createElement('textarea');
    area.value = texto;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } finally {
      area.remove();
    }
    if (!ok) throw new Error('copy failed');
  }

  async function copiarTexto(texto) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(texto);
        return;
      } catch (erro) {
        // usa o fallback abaixo quando o navegador bloqueia a área de transferência
      }
    }
    copiarFallback(texto);
  }

  document.addEventListener('click', async (evento) => {
    const botao = evento.target.closest('.code-copy');
    if (!botao) return;
    const bloco = botao.closest('.code-block');
    const codigo = bloco && bloco.querySelector('code');
    if (!codigo) return;
    try {
      await copiarTexto(codigo.innerText);
      botao.textContent = idioma() === 'en' ? (botao.dataset.copiadoEn || 'copied') : (botao.dataset.copiadoPt || 'copiado');
      botao.classList.add('copiado');
      clearTimeout(botao._timer);
      botao._timer = setTimeout(() => {
        botao.classList.remove('copiado');
        botao.textContent = idioma() === 'en' ? (botao.dataset.en || 'copy') : (botao.dataset.pt || 'copiar');
      }, 1600);
    } catch (erro) {
      botao.textContent = idioma() === 'en' ? 'failed' : 'falhou';
    }
  });

  const linksIndice = [...document.querySelectorAll('.post-indice a, .post-indice-mobile a')];
  const alvos = [];
  for (const link of linksIndice) {
    const id = decodeURIComponent(link.hash.slice(1));
    const el = document.getElementById(id);
    if (el && !alvos.includes(el)) alvos.push(el);
  }

  const barra = document.querySelector('.leitura-barra');
  const preenchido = barra && barra.querySelector('[data-barra-preenchida]');
  const pct = barra && barra.querySelector('[data-barra-pct]');

  let agendado = false;
  function atualizar() {
    agendado = false;
    if (alvos.length) {
      const limite = window.scrollY + 140;
      let atual = null;
      for (const alvo of alvos) {
        if (alvo.getBoundingClientRect().top + window.scrollY <= limite) atual = alvo;
      }
      for (const link of linksIndice) {
        const ativo = !!atual && link.hash === '#' + atual.id;
        link.classList.toggle('ativo', ativo);
        if (ativo) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    }
    if (barra) {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      const progresso = total > 0 ? Math.min(1, Math.max(0, window.scrollY / total)) : 1;
      if (preenchido) preenchido.style.width = `${(progresso * 100).toFixed(1)}%`;
      if (pct) pct.textContent = `${Math.round(progresso * 100)}%`;
    }
  }
  function agendar() {
    if (agendado) return;
    agendado = true;
    requestAnimationFrame(atualizar);
  }
  addEventListener('scroll', agendar, { passive: true });
  addEventListener('resize', agendar);
  atualizar();
})();
