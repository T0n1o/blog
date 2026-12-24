#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const MarkdownIt = require('./lib/markdown-it.min.js');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const POSTS_DIR = path.join(SRC, 'posts');

const CATEGORIAS = ['writeups', 'projetos'];
const CATEGORIAS_EN = { writeups: 'writeups', projetos: 'projects' };
const ROTULOS_PT = { todos: 'todos', writeups: 'writeups', projetos: 'projetos' };
const ROTULOS_EN = { todos: 'all', writeups: 'writeups', projetos: 'projects' };

const md = new MarkdownIt({ html: false, linkify: true, breaks: false, typographer: false });

const esc = (valor) => String(valor ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;');

const slugify = (texto) => String(texto)
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

function limparValor(valor) {
  const v = valor.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) return v.slice(1, -1);
  return v;
}

function lerFrontmatter(conteudo, arquivo) {
  const m = conteudo.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) throw new Error(`${arquivo}: frontmatter ausente ou inválido.`);
  const dados = {};
  let listaAtual = null;
  for (const linha of m[1].split(/\r?\n/)) {
    if (!linha.trim() || /^\s*#/.test(linha)) continue;
    const item = linha.match(/^\s*-\s+(.*)$/);
    if (item && listaAtual) {
      dados[listaAtual].push(limparValor(item[1]));
      continue;
    }
    const par = linha.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
    if (!par) throw new Error(`${arquivo}: linha inválida no frontmatter: ${linha}`);
    const chave = par[1];
    const valor = par[2].trim();
    listaAtual = null;
    if (!valor) {
      dados[chave] = [];
      listaAtual = chave;
    } else if (/^\[.*\]$/.test(valor)) {
      dados[chave] = valor.slice(1, -1).split(',').map((v) => limparValor(v)).filter(Boolean);
    } else {
      dados[chave] = limparValor(valor);
    }
  }
  return { dados, corpo: m[2] };
}

md.renderer.rules.fence = (tokens, idx) => {
  const token = tokens[idx];
  const lang = (token.info || '').trim().split(/\s+/)[0] || 'texto';
  const langSeguro = esc(lang);
  const codigo = esc(token.content.replace(/\n$/, ''));
  return `<div class="code-block" data-lang="${langSeguro}"><div class="code-bar"><span class="code-lang">${langSeguro}</span><button type="button" class="code-copy" data-pt="copiar" data-en="copy" data-copiado-pt="copiado" data-copiado-en="copied">copiar</button></div><pre tabindex="0"><code class="language-${langSeguro}">${codigo}</code></pre></div>\n`;
};

const abrirLinkPadrao = md.renderer.rules.link_open || ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  const href = tokens[idx].attrGet('href') || '';
  if (/^https?:\/\//i.test(href)) {
    tokens[idx].attrSet('target', '_blank');
    tokens[idx].attrSet('rel', 'noopener noreferrer');
  }
  return abrirLinkPadrao(tokens, idx, options, env, self);
};

function textoDeHtml(html) {
  return html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function renderizarMarkdown(corpo) {
  let html = md.render(corpo);
  html = html.replace(/<table>([\s\S]*?)<\/table>/g, '<div class="table-wrap" tabindex="0"><table>$1</table></div>');
  const indice = [];
  const usados = new Set();
  html = html.replace(/<h([23])>([\s\S]*?)<\/h\1>/g, (bruto, nivel, interno) => {
    const texto = textoDeHtml(interno).trim();
    let id = slugify(texto) || `secao-${indice.length + 1}`;
    const base = id;
    let n = 2;
    while (usados.has(id)) id = `${base}-${n++}`;
    usados.add(id);
    indice.push({ nivel: Number(nivel), id, texto });
    return `<h${nivel} id="${id}"><a class="heading-anchor" href="#${id}">${interno}</a></h${nivel}>`;
  });
  return { html, indice };
}

function preencher(template, variaveis) {
  return template.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (bruto, chave) => {
    if (!(chave in variaveis)) throw new Error(`Placeholder sem valor: ${bruto}`);
    return variaveis[chave];
  });
}

function hashTexto(texto) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function geradorAleatorio(semente) {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gerarCapa(slug) {
  const L = 52, A = 16;
  const grade = Array.from({ length: A }, () => Array(L).fill(' '));
  const classes = Array.from({ length: A }, () => Array(L).fill(''));
  const rnd = geradorAleatorio(hashTexto(slug));
  const estrelas = ['.', ':', '+', '*', "'", '`'];
  for (let y = 0; y < 10; y++) {
    for (let x = 0; x < L; x++) {
      if (rnd() < 0.045) {
        grade[y][x] = estrelas[Math.floor(rnd() * estrelas.length)];
        classes[y][x] = 'e';
      }
    }
  }
  const mx = 36 + Math.floor(rnd() * 6);
  const my = 4 + Math.floor(rnd() * 2);
  const raio = 2.35;
  for (let y = 0; y < A; y++) {
    for (let x = 0; x < L; x++) {
      const d = Math.hypot(x - mx, y - my);
      if (d <= raio) {
        grade[y][x] = d < 1.2 ? '@' : '#';
        classes[y][x] = 'l';
      } else if (d <= raio + 1.1 && rnd() < 0.35) {
        grade[y][x] = '.';
        classes[y][x] = 'e';
      }
    }
  }
  const casas = [];
  let x = 0;
  while (x < L) {
    const w = 3 + Math.floor(rnd() * 5);
    const alt = 2 + Math.floor(rnd() * 5);
    const topo = A - alt;
    for (let yy = topo; yy < A; yy++) {
      for (let xx = x; xx < Math.min(L, x + w); xx++) {
        grade[yy][xx] = '#';
        classes[yy][xx] = 'c';
      }
    }
    for (let yy = topo + 1; yy < A - 1; yy += 2) {
      for (let xx = x + 1; xx < Math.min(L, x + w) - 1; xx += 2) {
        if (rnd() < 0.35) {
          grade[yy][xx] = '-';
          classes[yy][xx] = 'e';
        }
      }
    }
    casas.push({ x: x + Math.floor(w / 2), y: topo });
    x += w + (rnd() < 0.35 ? 1 : 0);
  }
  const casa = casas[Math.floor(rnd() * casas.length)];
  if (casa && casa.y > 0) {
    grade[casa.y - 1][casa.x] = '*';
    classes[casa.y - 1][casa.x] = 'r';
    if (casa.y - 2 >= 0) {
      grade[casa.y - 2][casa.x] = '|';
      classes[casa.y - 2][casa.x] = 'c';
    }
  }
  let html = '';
  for (let y = 0; y < A; y++) {
    let linha = '';
    let atual = null;
    let buffer = '';
    const fechar = () => {
      if (!buffer) return;
      linha += atual ? `<span class="arte-${atual}">${esc(buffer)}</span>` : esc(buffer);
      buffer = '';
    };
    for (let x = 0; x < L; x++) {
      const c = classes[y][x];
      if (c !== atual) {
        fechar();
        atual = c;
      }
      buffer += grade[y][x];
    }
    fechar();
    html += linha + '\n';
  }
  return `<pre class="post-capa" aria-hidden="true">${html}</pre>`;
}

function gerarIndiceLista(indice) {
  return `<ol>${indice.map((h) => `<li data-depth="${h.nivel}"><a href="#${h.id}">${esc(h.texto)}</a></li>`).join('')}</ol>`;
}

function gerarTags(tags) {
  if (!tags.length) return '';
  return `<ul class="post-tags" aria-label="tags">${tags.map((tag) => `<li><span class="tag"><span class="tag-hash">#</span>${esc(tag)}</span></li>`).join('')}</ul>`;
}

function gerarFiltros(posts) {
  const conta = (cat) => (cat === 'todos' ? posts.length : posts.filter((p) => p.categoria === cat).length);
  const itens = ['todos', ...CATEGORIAS];
  return itens.map((cat, i) => `<button type="button" class="filtro${i === 0 ? ' ativo' : ''}" data-filtro="${cat}" aria-pressed="${i === 0}"><span class="rotulo" data-pt="${ROTULOS_PT[cat]}" data-en="${ROTULOS_EN[cat]}">${ROTULOS_PT[cat]}</span> <span class="conta">${String(conta(cat)).padStart(2, '0')}</span></button>`).join('\n        ');
}

function gerarCardPost(post) {
  const catEn = CATEGORIAS_EN[post.categoria] || post.categoria;
  const tempoPt = `${post.tempo} min de leitura`;
  const tempoEn = `${post.tempo} min read`;
  const tituloAttrs = post.titulo_en ? ` data-pt="${esc(post.titulo)}" data-en="${esc(post.titulo_en)}"` : '';
  const resumoAttrs = post.resumo_en ? ` data-pt="${esc(post.resumo)}" data-en="${esc(post.resumo_en)}"` : '';
  return `<li class="post" data-categoria="${esc(post.categoria)}">
        <a href="posts/${post.slug}/index.html">
          <p class="post-meta"><span class="post-info"><span class="post-cat" data-pt="${esc(post.categoria)}" data-en="${esc(catEn)}">${esc(post.categoria)}</span> <span class="sep" aria-hidden="true">•</span> <span data-pt="${tempoPt}" data-en="${tempoEn}">${tempoPt}</span></span><span class="post-data">${esc(post.data)}</span></p>
          <h2${tituloAttrs}>${esc(post.titulo)}</h2>
          <p class="post-resumo"${resumoAttrs}>${esc(post.resumo)}</p>
        </a>
      </li>`;
}

function gerarVizinhos(post, posts, raiz) {
  const i = posts.indexOf(post);
  const anterior = posts[i + 1] || null;
  const proximo = posts[i - 1] || null;
  const cartao = (p, rotuloPt, rotuloEn, seta, lado) => {
    if (!p) {
      return `<li class="vizinho-vazio vizinho-${lado}"><span class="vizinho-rotulo">${lado === 'anterior' ? `<span aria-hidden="true">${seta}</span> ` : ''}<span data-pt="${rotuloPt}" data-en="${rotuloEn}">${rotuloPt}</span>${lado === 'proximo' ? ` <span aria-hidden="true">${seta}</span>` : ''}</span></li>`;
    }
    return `<li class="vizinho-${lado}"><a href="${raiz}posts/${p.slug}/index.html"><span class="vizinho-rotulo">${lado === 'anterior' ? `<span aria-hidden="true">${seta}</span> ` : ''}<span data-pt="${rotuloPt}" data-en="${rotuloEn}">${rotuloPt}</span>${lado === 'proximo' ? ` <span aria-hidden="true">${seta}</span>` : ''}</span><span class="vizinho-titulo" lang="pt-BR">${esc(p.titulo)}</span></a></li>`;
  };
  return `<nav class="post-vizinhos" aria-label="Posts próximos"><ul>${cartao(anterior, 'anterior', 'previous', '←', 'anterior')}${cartao(proximo, 'próximo', 'next', '→', 'proximo')}</ul></nav>`;
}

function lerPosts() {
  if (!fs.existsSync(POSTS_DIR)) {
    fs.mkdirSync(POSTS_DIR, { recursive: true });
    return [];
  }
  const arquivos = fs.readdirSync(POSTS_DIR).filter((f) => f.endsWith('.md')).sort();
  const posts = [];
  const slugs = new Set();
  for (const arquivo of arquivos) {
    const caminho = path.join(POSTS_DIR, arquivo);
    let conteudo = fs.readFileSync(caminho, 'utf8');
    if (conteudo.charCodeAt(0) === 0xFEFF) conteudo = conteudo.slice(1);
    const { dados, corpo } = lerFrontmatter(conteudo, arquivo);
    for (const campo of ['titulo', 'data', 'categoria']) {
      if (!dados[campo]) throw new Error(`${arquivo}: campo obrigatório ausente no frontmatter: ${campo}`);
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dados.data)) throw new Error(`${arquivo}: data deve estar no formato AAAA-MM-DD.`);
    if (!CATEGORIAS.includes(dados.categoria)) throw new Error(`${arquivo}: categoria inválida "${dados.categoria}". Use: ${CATEGORIAS.join(', ')}.`);
    const slug = slugify(dados.slug || dados.titulo);
    if (!slug) throw new Error(`${arquivo}: não foi possível gerar um slug.`);
    if (slugs.has(slug)) throw new Error(`${arquivo}: slug duplicado "${slug}".`);
    slugs.add(slug);
    const { html, indice } = renderizarMarkdown(corpo);
    const palavras = textoDeHtml(html).trim().split(/\s+/).filter(Boolean).length;
    const tempoFront = Number.parseInt(dados.tempo, 10);
    const tempo = Number.isFinite(tempoFront) && tempoFront > 0 ? tempoFront : Math.max(1, Math.ceil(palavras / 200));
    const tags = Array.isArray(dados.tags) ? dados.tags.filter(Boolean) : (dados.tags ? [dados.tags] : []);
    posts.push({
      arquivo,
      slug,
      titulo: String(dados.titulo),
      titulo_en: dados.titulo_en ? String(dados.titulo_en) : '',
      data: String(dados.data),
      resumo: dados.resumo ? String(dados.resumo) : '',
      resumo_en: dados.resumo_en ? String(dados.resumo_en) : '',
      categoria: String(dados.categoria),
      tags,
      tempo,
      html,
      indice
    });
  }
  posts.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : a.titulo.localeCompare(b.titulo, 'pt-BR')));
  return posts;
}

function gerarSite() {
  const layout = fs.readFileSync(path.join(SRC, 'layout.html'), 'utf8');
  const homeTpl = fs.readFileSync(path.join(SRC, 'home.html'), 'utf8');
  const postTpl = fs.readFileSync(path.join(SRC, 'post.html'), 'utf8');
  const posts = lerPosts();

  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });
  fs.cpSync(path.join(SRC, 'assets'), path.join(DIST, 'assets'), { recursive: true });

  const homeConteudo = preencher(homeTpl, {
    filtros: gerarFiltros(posts),
    posts: posts.map(gerarCardPost).join('\n      '),
    total_posts: `${String(posts.length).padStart(2, '0')} ${posts.length === 1 ? 'POST' : 'POSTS'}`
  });
  const homeHtml = preencher(layout, {
    titulo_pagina: 'blog · Ezio',
    descricao: 'Meus projetos e artigos.',
    classe_body: 'pagina-inicial',
    raiz: '',
    link_artigos: '#artigos',
    conteudo: homeConteudo,
    scripts: '<script src="assets/site.js"></script>\n<script src="assets/cidade.js"></script>'
  });
  fs.writeFileSync(path.join(DIST, 'index.html'), homeHtml);

  for (const post of posts) {
    const raiz = '../../';
    const catEn = CATEGORIAS_EN[post.categoria] || post.categoria;
    const indiceHtml = gerarIndiceLista(post.indice);
    const indiceLateral = post.indice.length
      ? `<aside class="post-indice" aria-label="índice"><p class="indice-titulo" data-pt="índice" data-en="index">índice</p><nav>${indiceHtml}</nav></aside>`
      : '';
    const indiceMobile = post.indice.length
      ? `<details class="post-indice-mobile"><summary><span data-pt="índice" data-en="index">índice</span></summary><nav>${indiceHtml}</nav></details>`
      : '';
    const postConteudo = preencher(postTpl, {
      raiz,
      titulo: esc(post.titulo),
      categoria: esc(post.categoria),
      categoria_en: esc(catEn),
      data: esc(post.data),
      tempo: String(post.tempo),
      tags: gerarTags(post.tags),
      capa: gerarCapa(post.slug),
      indice_mobile: indiceMobile,
      indice_lateral: indiceLateral,
      conteudo: post.html,
      vizinhos: gerarVizinhos(post, posts, raiz)
    });
    const pagina = preencher(layout, {
      titulo_pagina: `${esc(post.titulo)} · blog · Ezio`,
      descricao: esc(post.resumo || post.titulo),
      classe_body: 'pagina-post',
      raiz,
      link_artigos: `${raiz}index.html#artigos`,
      conteudo: postConteudo,
      scripts: `${`<script src="${raiz}assets/site.js"></script>`}\n<script src="${raiz}assets/post.js"></script>`
    });
    const dirPost = path.join(DIST, 'posts', post.slug);
    fs.mkdirSync(dirPost, { recursive: true });
    fs.writeFileSync(path.join(dirPost, 'index.html'), pagina);
  }
  return posts;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8'
};

function servir(porta) {
  const servidor = http.createServer((req, res) => {
    let caminhoUrl;
    try {
      caminhoUrl = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    } catch (erro) {
      res.writeHead(400); res.end('400'); return;
    }
    let relativo = caminhoUrl.replace(/^\/+/, '');
    let arquivo = path.resolve(DIST, relativo);
    if (arquivo !== DIST && !arquivo.startsWith(DIST + path.sep)) {
      res.writeHead(403); res.end('403'); return;
    }
    if (fs.existsSync(arquivo) && fs.statSync(arquivo).isDirectory()) arquivo = path.join(arquivo, 'index.html');
    if (!fs.existsSync(arquivo) || fs.statSync(arquivo).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><meta charset="utf-8"><title>404</title><body style="background:#050506;color:#cfe0f5;font:16px monospace;padding:32px"><p>404</p><p><a style="color:inherit" href="/">← blog</a></p>');
      return;
    }
    const tipo = MIME[path.extname(arquivo).toLowerCase()] || 'application/octet-stream';
    res.writeHead(200, { 'Content-Type': tipo });
    fs.createReadStream(arquivo).pipe(res);
  });
  servidor.listen(porta, () => {
    console.log(`Prévia em http://localhost:${porta}`);
  });
  return servidor;
}

try {
  const posts = gerarSite();
  console.log(`Site gerado em dist/: ${posts.length} posts + página inicial.`);
  if (process.argv.includes('--serve')) {
    const porta = Number(process.env.PORT) || 4173;
    servir(porta);
  }
} catch (erro) {
  console.error('Erro no build:', erro.message);
  process.exitCode = 1;
}
