const tela = document.getElementById('cidade'), c = tela.getContext('2d');
const telaSinal = document.getElementById('sinal'), cs = telaSinal.getContext('2d');
const firmamento = document.createElement('canvas'), fc = firmamento.getContext('2d');
const fundo = document.createElement('canvas'), f = fundo.getContext('2d');
const movimento = matchMedia('(prefers-reduced-motion: reduce)');
const rnd = (a, b) => a + Math.random() * (b - a);
const ret = (x, y, w, h, k) => { f.fillStyle = k; f.fillRect(Math.round(x), Math.round(y), Math.ceil(w), Math.ceil(h)); };
const PRATA = ['#eef1f6','#bfc5cf','#868d99','#565c66'];
const MORCEGO = new Path2D('M96.84 141.998c-4.947-23.457-20.359-32.211-25.862-13.887-11.822-22.963-37.961-16.135-22.041 6.289-3.005-1.295-5.872-2.682-8.538-4.191-8.646-5.318-15.259-11.314-19.774-17.586-3.237-5.07-4.994-10.541-4.994-16.229 0-19.774 21.115-36.758 50.861-43.694.446-.078.909-.154 1.372-.231-22.657 30.039 9.386 50.985 15.258 24.645l2.528-24.367 5.086 6.52H103.205l5.07-6.52 2.543 24.367c5.842 26.278 37.746 5.502 15.414-24.429 29.777 6.951 50.891 23.936 50.891 43.709 0 15.136-12.406 28.651-31.609 37.267 14.842-21.822-10.867-28.266-22.549-5.549-5.502-18.325-21.147-9.341-26.125 13.886z');
const CAIXA_MORCEGO = { x: 15.63099479675293, y: 52.46901321411133, w: 161.49200439453125, h: 89.52900695800781 };
let W, H, W2, H2, escalaSinal, larguraCss, alturaCss, gotas, faroes, sinal, telhadosAtuais = [];
let parado = movimento.matches, visivel = true, animando = false, antes = 0;
const bat = { ativa: false, inicio: 0, dura: 0, proxima: Infinity };
const intervaloBat = 60000;
let raio = null, proximoRaio = Infinity;

function medidasSinal(r) {
  return { ax: Math.round(r * 1.20), ay: Math.round(r * 0.86), folga: Math.round(r * 0.24) + 2 };
}

function criarSinal(r) {
  const { ax, ay, folga } = medidasSinal(r);
  const lx = (ax + folga) * 2 + 1, ly = (ay + folga) * 2 + 1;
  const cx = ax + folga, cy = ay + folga;
  const cv = document.createElement('canvas');
  cv.width = lx; cv.height = ly;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(lx, ly);
  const anel = Math.max(2, r * 0.095);
  const bw = r * 1.68, bh = bw * CAIXA_MORCEGO.h / CAIXA_MORCEGO.w;
  const bx = cx - bw / 2, by = cy - bh / 2 + r * 0.03;
  const desenho = new Path2D();
  desenho.addPath(MORCEGO, new DOMMatrix([
    bw / CAIXA_MORCEGO.w, 0, 0, bh / CAIXA_MORCEGO.h,
    bx - CAIXA_MORCEGO.x * bw / CAIXA_MORCEGO.w, by - CAIXA_MORCEGO.y * bh / CAIXA_MORCEGO.h
  ]));
  const dentro = new Uint8Array(lx * ly);
  for (let y = 0; y < ly; y++) {
    for (let x = 0; x < lx; x++) {
      if (ctx.isPointInPath(desenho, x + 0.5, y + 0.5)) dentro[y * lx + x] = 1;
    }
  }
  const brilho = Math.max(2, r * 0.09);
  for (let y = 0; y < ly; y++) {
    for (let x = 0; x < lx; x++) {
      const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
      const e2 = dx * dx / (ax * ax) + dy * dy / (ay * ay);
      const q = Math.hypot(dx / (ax * ax), dy / (ay * ay));
      const fora = q > 0 ? (e2 - 1) / (2 * q) : -1e9;
      let cor, alfa = 0;
      if (e2 <= 1 && -fora <= anel) {
        cor = [226, 238, 255]; alfa = 1;
      } else if (e2 > 1 && fora <= folga) {
        const t = fora / folga;
        if (t < 0.28) { cor = [170, 202, 255]; alfa = 0.30; }
        else if (t < 0.58) { cor = [124, 164, 246]; alfa = 0.15; }
        else if (t < 0.82) { cor = [98, 138, 226]; alfa = 0.075; }
        else { cor = [84, 122, 214]; alfa = 0.035; }
      } else if (e2 <= 1) {
        const i = y * lx + x;
        if (dentro[i]) {
          cor = [234, 243, 255]; alfa = 1;
        } else {
          let vizinho = false;
          for (let j = -1; j <= 1 && !vizinho; j++) {
            for (let k = -1; k <= 1; k++) {
              const nx = x + k, ny = y + j;
              if (nx >= 0 && ny >= 0 && nx < lx && ny < ly && dentro[ny * lx + nx]) { vizinho = true; break; }
            }
          }
          if (vizinho) { cor = [142, 180, 255]; alfa = 0.24; }
          else if (-fora <= anel + brilho) { cor = [142, 178, 250]; alfa = 0.16; }
          else { cor = [98, 134, 218]; alfa = 0.05; }
        }
      }
      if (!cor) continue;
      const k = (y * lx + x) * 4;
      img.data[k] = cor[0]; img.data[k + 1] = cor[1]; img.data[k + 2] = cor[2]; img.data[k + 3] = Math.round(alfa * 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  return { cv, ax, ay, folga };
}

// um bloco: face da frente, face lateral mais escura e janelas em grade
function bloco(x, y, w, plano) {
  const lado = Math.round(w * 0.22), frente = w - lado;
  ret(x, y, frente, H - y, ['#15161a','#0e0f12','#08090b'][plano]);
  ret(x + frente, y, lado, H - y, ['#101114','#08090b','#040405'][plano]);
  ret(x, y, w, 1, '#3a3d44');
  ret(x + frente, y, 1, H - y, '#24262c');          // quina prateada

  // luzes: cada prédio tem sua ocupação; cada andar, pequenas salas acesas
  const passoY = plano === 2 ? 6 : plano === 1 ? 5 : 4;
  const ocupacao = rnd(0.05, 0.22);
  for (let j = y + 4; j < H; j += passoY) {
    if (Math.random() < 0.3) continue;                 // andar apagado
    let restam = 0, tom = '';
    for (let i = x + 3; i < x + w - 3; i += 4) {
      if (!restam && Math.random() < ocupacao) {
        restam = 1 + Math.floor(rnd(0, 3));            // sala de 1 a 3 janelas
        tom = PRATA[Math.floor(rnd(0, 4))];
      }
      if (!restam) continue;
      restam--;
      if (Math.abs(i - (x + frente)) < 3) continue;    // nada em cima da quina
      f.globalAlpha = (i < x + frente ? 1 : 0.45) * [0.45, 0.7, 1][plano];
      ret(i, j, 2, plano === 2 ? 2 : 1, tom);
    }
    f.globalAlpha = 1;
  }
}

// prédio: corpo, às vezes com recuos no topo
function predio(x, altura, w, plano) {
  let y = Math.round(H - altura);
  x = Math.round(x); w = Math.round(w);
  bloco(x, y, w, plano);
  if (Math.random() < 0.55) {
    const rec = Math.round(w * 0.18), alt = Math.round(rnd(6, 18));
    ret(x + rec, y - alt, w - rec * 2, alt, ['#15161a','#0e0f12','#08090b'][plano]);
    ret(x + rec, y - alt, w - rec * 2, 1, '#565c66');
    for (let i = x + rec + 2; i < x + w - rec - 2; i += 3) ret(i, y - alt + 3, 2, 1, '#565c66');
    y -= alt;
  }
  return { x0: x, x1: x + w, meio: x + Math.round(w / 2), y, plano };
}

function posicionarSinal(telhados) {
  const base = tela.getBoundingClientRect();
  const linhas = [];
  for (const el of document.querySelectorAll('.titulo h1, .titulo p')) {
    const faixa = document.createRange();
    faixa.selectNodeContents(el);
    for (const q of faixa.getClientRects()) {
      if (q.width < 1) continue;
      linhas.push({
        esquerda: (q.left - base.left) / base.width * W2,
        direita: (q.right - base.left) / base.width * W2,
        topo: (q.top - base.top) / base.height * H2,
        base: (q.bottom - base.top) / base.height * H2
      });
    }
  }
  const kx = W2 / W, ky = H2 / H;
  const rMin = Math.max(20, Math.round(20 * escalaSinal));
  let r = Math.max(rMin, Math.round(Math.min(H2 * 0.115, W2 * 0.155)));
  let x, ax, ay, folga, topoCeu, esq, dir;
  const medir = () => {
    ({ ax, ay, folga } = medidasSinal(r));
    x = Math.min(Math.round(W2 * 0.87), W2 - ax - folga - 4);
    esq = x - ax - folga;
    dir = x + ax + folga;
    topoCeu = H2;
    for (const p of telhados) {
      const x0 = p.x0 * kx, x1 = p.x1 * kx;
      if (x1 > esq && x0 < dir) topoCeu = Math.min(topoCeu, p.y * ky);
    }
    for (const [fx, fy] of faroes) {
      const x2 = fx * kx, y2 = fy * ky;
      if (x2 >= esq - 1 && x2 <= dir + 1) topoCeu = Math.min(topoCeu, y2 - 1);
    }
  };
  const acharY = () => {
    const meio = ay + folga;
    const margem = Math.max(4, Math.round(4 * escalaSinal));
    const minY = Math.max(Math.round(H2 * 0.05) + meio, meio + 2);
    const maxY = topoCeu - 6 - meio;
    if (maxY < minY) return null;
    const bloqueios = [];
    for (const l of linhas) {
      if (l.direita > esq && l.esquerda < dir) {
        const a = l.topo - meio - margem, b = l.base + meio + margem;
        if (b > minY && a < maxY) bloqueios.push([a, b]);
      }
    }
    bloqueios.sort((a, b) => a[0] - b[0]);
    const juntos = [];
    for (const iv of bloqueios) {
      const ultimo = juntos[juntos.length - 1];
      if (ultimo && iv[0] <= ultimo[1]) ultimo[1] = Math.max(ultimo[1], iv[1]);
      else juntos.push([iv[0], iv[1]]);
    }
    const livre = (y) => y >= minY && y <= maxY && !juntos.some(([a, b]) => y > a && y < b);
    const desejado = Math.round(H2 * 0.25);
    if (livre(desejado)) return desejado;
    const candidatos = [minY, maxY];
    for (const [a, b] of juntos) candidatos.push(Math.floor(a), Math.ceil(b));
    let escolhido = null;
    for (const c of candidatos) {
      const y = Math.round(c);
      if (!livre(y)) continue;
      if (escolhido === null || Math.abs(y - desejado) < Math.abs(escolhido - desejado)) escolhido = y;
    }
    return escolhido;
  };
  medir();
  let y = acharY();
  while (y === null && r > rMin) {
    r--;
    medir();
    y = acharY();
  }
  if (y === null) {
    const meio = ay + folga;
    const minY = Math.max(Math.round(H2 * 0.05) + meio, meio + 2);
    const maxY = topoCeu - 6 - meio;
    y = Math.round(Math.min(Math.max(Math.round(H2 * 0.25), minY), Math.max(minY, maxY)));
  }
  const feixe = [];
  const passo = Math.max(2, Math.round(3 * escalaSinal));
  const unidade = Math.max(1.5, 1.5 * escalaSinal);
  let projetor = null;
  for (const p of telhados) {
    if (p.plano !== 2) continue;
    const px = p.meio * kx, py = p.y * ky;
    if (px < W2 * 0.55 || px > W2 - 4 || py < y + ay + folga + 8) continue;
    const dist = Math.abs(px - W2 * 0.88) + Math.abs(py - H2 * 0.82) * 2;
    if (!projetor || dist < projetor.dist) projetor = { x: px, y: py, dist };
  }
  if (!projetor) projetor = { x: Math.min(W2 - Math.round(8 * escalaSinal), Math.round(W2 * 0.9)), y: Math.round(H2 * 0.84) };
  projetor.x = Math.round(projetor.x);
  projetor.y = Math.round(projetor.y);
  const alturaFeixe = Math.max(1, projetor.y - y);
  for (let yy = y; yy < projetor.y; yy += passo) {
    const t = (yy - y) / alturaFeixe;
    const cx = x + (projetor.x - x) * t;
    const meia = Math.max(unidade, ax * 0.74 * (1 - t) + unidade * 1.4 * t);
    const alturaLinha = Math.min(passo, projetor.y - yy);
    feixe.push([Math.round(cx - meia), yy, Math.max(2, Math.round(meia * 2)), 0.14, alturaLinha]);
    const m2 = meia * 0.62;
    feixe.push([Math.round(cx - m2), yy, Math.max(2, Math.round(m2 * 2)), 0.10, alturaLinha]);
    const m3 = meia * 0.34;
    feixe.push([Math.round(cx - m3), yy, Math.max(2, Math.round(m3 * 2)), 0.10, alturaLinha]);
    for (const lado of [-0.55, 0.46]) {
      const lw = Math.max(Math.round(escalaSinal), Math.round(meia * 0.18));
      feixe.push([Math.round(cx + lado * meia - lw / 2), yy, lw, 0.075, alturaLinha]);
    }
  }
  sinal = { x, y, r, feixe, projetor, ...criarSinal(r) };
}

function montar() {
  larguraCss = tela.clientWidth;
  alturaCss = tela.clientHeight;
  W = Math.ceil(larguraCss / 2);
  H = Math.ceil(alturaCss / 2);
  fundo.width = W; fundo.height = H;
  firmamento.width = W; firmamento.height = H;
  tela.width = W; tela.height = H;
  escalaSinal = Math.max(1, Math.min(3, window.devicePixelRatio || 1));
  W2 = telaSinal.width = Math.max(1, Math.round(larguraCss * escalaSinal));
  H2 = telaSinal.height = Math.max(1, Math.round(alturaCss * escalaSinal));
  faroes = [];
  const telhados = [];
  const ceu = fc.createLinearGradient(0, 0, 0, H);
  ceu.addColorStop(0, '#060608'); ceu.addColorStop(1, '#24262c');
  fc.fillStyle = ceu; fc.fillRect(0, 0, W, H);

  // do fundo para a frente: [altura mín, máx, largura mín, máx]
  [[.22,.45,14,34], [.18,.55,22,46], [.08,.34,34,68]].forEach(([a, b, l1, l2], plano) => {
    for (let x = -10; x < W; ) {
      const w = rnd(l1, l2);
      // mais baixo à esquerda, para o título respirar
      telhados.push(predio(x, H * rnd(a, b) * (x < W * 0.45 ? 0.75 : 1.15), w, plano));
      x += w + rnd(-4, plano === 1 ? 16 : 6);
    }
    if (plano < 2) {                                 // neblina entre os planos
      const n = f.createLinearGradient(0, H * 0.4, 0, H);
      n.addColorStop(0, 'rgba(36,38,44,0)'); n.addColorStop(1, 'rgba(36,38,44,.6)');
      ret(0, H * 0.4, W, H * 0.6, n);
    }
  });
  const chao = f.createLinearGradient(0, H * 0.9, 0, H);
  chao.addColorStop(0, 'rgba(5,5,6,0)'); chao.addColorStop(1, '#050506');
  ret(0, H * 0.9, W, H * 0.1, chao);

  // duas antenas fixas: o prédio da frente mais alto de cada lado
  const antenas = [];
  for (const [ini, fim] of [[0, W / 2], [W / 2, W]]) {
    const t = telhados.filter(p => p.plano === 2 && p.meio > ini + 4 && p.meio < fim - 4)
      .sort((p, q) => p.y - q.y)[0];
    if (!t) continue;
    antenas.push(t);
    ret(t.meio, t.y - 16, 1, 16, '#565c66');
    faroes.push([t.meio, t.y - 18, (faroes.length % 2) * 1200]);
  }

  // mais três luzes em telhados visíveis, espalhadas pela cidade
  const candidatos = [];
  telhados.forEach((p, i) => {
    if (p.meio < 10 || p.meio > W - 10 || antenas.includes(p)) return;
    const coberto = telhados.some((q, j) => j > i && p.meio >= q.x0 && p.meio <= q.x1 && q.y <= p.y);
    if (!coberto) candidatos.push(p);
  });
  const escolher = (distancia) => {
    const lista = candidatos.slice();
    for (let i = lista.length - 1; i > 0; i--) {
      const j = Math.floor(rnd(0, i + 1));
      [lista[i], lista[j]] = [lista[j], lista[i]];
    }
    const escolhidos = [];
    for (const p of lista) {
      if (escolhidos.length >= 3) break;
      if (faroes.some(([x]) => Math.abs(x - p.meio) < distancia)) continue;
      if (escolhidos.some(q => Math.abs(q.meio - p.meio) < distancia)) continue;
      escolhidos.push(p);
    }
    return escolhidos;
  };
  const espaco = Math.max(18, Math.round(W * 0.075));
  let novos = escolher(espaco);
  if (novos.length < 3) novos = escolher(Math.max(12, Math.round(espaco * 0.6)));
  for (const p of novos) {
    const haste = Math.round(rnd(9, 16));
    ret(p.meio, p.y - haste, 1, haste, ['#3d4148', '#4a4f57', '#565c66'][p.plano]);
    faroes.push([p.meio, p.y - haste - 2, Math.floor(rnd(0, 2400))]);
  }

  gotas = Array.from({ length: Math.floor(W * H / 450) }, () => {
    const v = rnd(3, 7);
    return { x: rnd(0, W), y: rnd(0, H), v, comprimento: Math.round(v * 1.4), cor: `rgba(195,200,212,${(v / 16).toFixed(2)})` };
  });
  telhadosAtuais = telhados;
  posicionarSinal(telhadosAtuais);
}

// caminho em zigue-zague, pixel a pixel
function caminho(x, y, fim, desvio) {
  const pts = [];
  while (y < fim) {
    const ny = y + rnd(4, 10), nx = x + rnd(-desvio, desvio);
    const n = Math.ceil(Math.max(Math.abs(nx - x), ny - y));
    for (let i = 0; i < n; i++) pts.push([Math.round(x + (nx - x) * i / n), Math.round(y + (ny - y) * i / n)]);
    x = nx; y = ny;
  }
  return pts;
}
function novoRaio(agora) {
  const tronco = caminho(rnd(W * 0.35, W * 0.9), 0, H * 0.8, 8);
  const galhos = [0.2, 0.4, 0.6].map(t => {
    const i = Math.floor(tronco.length * t), [x, y] = tronco[i];
    return { i, pts: caminho(x, y, y + rnd(H * 0.08, H * 0.2), 11) };
  });
  return { inicio: agora, tronco, galhos };
}
function traco(pts, ate, camadas, forca) {
  for (const [largura, rgb, alfa] of camadas) {
    c.fillStyle = `rgba(${rgb},${alfa * forca})`;
    const m = Math.floor(largura / 2);
    for (let i = 0; i < Math.min(ate, pts.length); i++) c.fillRect(pts[i][0] - m, pts[i][1], largura, 1);
  }
}
function relampejar(ms) {
  if (parado) return;                       // sem clarões para quem reduz movimento
  if (!raio && !bat.ativa && ms > proximoRaio) raio = novoRaio(ms);
  if (!raio) return;
  const idade = ms - raio.inicio;
  if (idade > 900) { raio = null; proximoRaio = ms + rnd(5000, 11000); return; }

  // cai em 200 ms, apaga aos poucos e dá um segundo pulso
  let forca = idade < 200 ? 1 : 1 - (idade - 200) / 700;
  if (idade > 330 && idade < 430) forca = 1;
  const ate = raio.tronco.length * Math.min(1, idade / 200);

  c.fillStyle = `rgba(170,180,200,${0.14 * forca})`;   // clarão no céu
  c.fillRect(0, 0, W, H);
  traco(raio.tronco, ate, [[11,'120,130,150',.12], [7,'160,170,190',.3], [3,'205,212,225',.85], [1,'255,255,255',1]], forca);
  for (const g of raio.galhos)
    traco(g.pts, ate - g.i, [[5,'130,140,160',.25], [1,'220,226,236',.9]], forca);

  // faíscas de plasma tremendo em volta
  c.fillStyle = `rgba(230,235,245,${forca})`;
  for (let k = 0; k < 24; k++) {
    const [x, y] = raio.tronco[Math.floor(Math.random() * ate)] || [0, 0];
    c.fillRect(x + Math.round(rnd(-6, 6)), y + Math.round(rnd(-4, 4)), 1, 1);
  }
}
tela.addEventListener('click', () => {
  if (parado || bat.ativa) return;
  raio = null;
  proximoRaio = 0;
});

function mostrarBat(ms) {
  if (!bat.ativa) {
    if (ms < bat.proxima || raio) return;
    bat.ativa = true;
    bat.inicio = ms;
    bat.dura = Math.round(rnd(2400, 3000));
    proximoRaio = Math.max(proximoRaio, ms + bat.dura + rnd(1500, 4000));
  }
  const t = ms - bat.inicio;
  if (t >= bat.dura) {
    bat.ativa = false;
    bat.proxima = ms + intervaloBat;
    proximoRaio = Math.max(proximoRaio, ms + rnd(1500, 4000));
    return;
  }
  const alfa = Math.min(1, t / 320, (bat.dura - t) / 420);
  cs.fillStyle = '#c4dcff';
  for (const [fx, fy, fl, fa, altura] of sinal.feixe) {
    cs.globalAlpha = alfa * fa;
    cs.fillRect(fx, fy, fl, altura);
  }
  const pj = sinal.projetor, u = Math.max(1, Math.round(escalaSinal));
  const px = Math.round(pj.x), py = Math.round(pj.y);
  cs.globalAlpha = alfa * 0.28;
  cs.fillStyle = '#bcd8ff';
  cs.fillRect(px - u * 2, py - u * 3, u * 5, u * 5);
  cs.fillStyle = '#edf6ff';
  cs.globalAlpha = alfa * 0.95;
  cs.fillRect(px - u, py - u * 2, u * 3, u * 2);
  cs.globalAlpha = alfa * 0.55;
  cs.fillRect(px - u * 5, py - u, u * 11, u);
  cs.fillRect(px, py - u * 5, u, u * 9);
  cs.globalAlpha = alfa;
  cs.drawImage(sinal.cv, Math.round(sinal.x - sinal.ax - sinal.folga), Math.round(sinal.y - sinal.ay - sinal.folga));
  cs.globalAlpha = 1;
}

function pintar(ms) {
  cs.clearRect(0, 0, W2, H2);
  c.drawImage(firmamento, 0, 0);
  relampejar(ms);
  c.drawImage(fundo, 0, 0);
  if (!parado) mostrarBat(ms);
  c.fillStyle = '#d9483b';
  for (const [x, y, fase] of faroes) {
    if (parado || Math.floor((ms + fase) / 1200) % 2 === 0) c.fillRect(x, y, 2, 2);
  }
  for (const g of gotas) {
    c.fillStyle = g.cor;
    c.fillRect(Math.round(g.x), Math.round(g.y), 1, g.comprimento);
    g.y += g.v;
    g.x -= g.v * 0.15;
    if (g.y > H) { g.y = -8; g.x = rnd(0, W + 12); }
    else if (g.x < 0) g.x += W + 12;
  }
}

function animar(ms) {
  if (parado || !visivel) { animando = false; return; }
  if (ms - antes >= 33) { antes = ms; pintar(ms); }
  requestAnimationFrame(animar);
}

function iniciar() {
  if (parado || !visivel || animando) return;
  animando = true;
  antes = -Infinity;
  requestAnimationFrame(animar);
}

function remontar() {
  raio = null;
  montar();
  const agora = performance.now();
  pintar(parado ? 0 : agora);
  antes = agora;
  iniciar();
}

movimento.addEventListener('change', () => {
  parado = movimento.matches;
  if (parado) { bat.ativa = false; raio = null; pintar(0); }
  else {
    const agora = performance.now();
    bat.proxima = agora + rnd(2500, 6000);
    proximoRaio = agora + rnd(1200, 2600);
    iniciar();
  }
});

if ('IntersectionObserver' in window) {
  new IntersectionObserver(([entrada]) => {
    visivel = entrada.isIntersecting;
    if (visivel) iniciar();
  }).observe(tela);
}

const toque = navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches;
let espera = 0;
addEventListener('resize', () => {
  clearTimeout(espera);
  espera = setTimeout(() => {
    const mudouLargura = tela.clientWidth !== larguraCss;
    const mudouAltura = tela.clientHeight !== alturaCss;
    if (mudouLargura || (mudouAltura && !toque)) remontar();
  }, 120);   // no celular, a barra do navegador só mexe na altura
}, { passive: true });

bat.proxima = performance.now() + rnd(4500, 8000);
proximoRaio = performance.now() + 1500;
montar();
if (parado) pintar(0);
else iniciar();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => posicionarSinal(telhadosAtuais));
