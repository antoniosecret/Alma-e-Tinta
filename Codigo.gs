/**
 * Mesa de Cinco: quiz, tabuleiro, dominó, baralho e dados
 * Servidor dos jogos. A página fica no arquivo Index.html.
 *
 * Salas: ficam no cache por até 6 horas e somem sozinhas.
 * Ranking e histórico de perguntas: ficam nas propriedades do script.
 */
var HORAS_SALA = 6 * 60 * 60; // segundos (6 h é o máximo do cache)
var MAX_JOGADORES = 10;

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('Mesa de Cinco')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** Pedidos que chegam da versão publicada no GitHub Pages. */
var PERMITIDAS = { inicio: inicio, ranking: ranking, lerSala: lerSala, salvarSala: salvarSala, salvarJogador: salvarJogador,
  tirarJogador: tirarJogador, somarRanking: somarRanking, salvarVistas: salvarVistas };

function doPost(e) {
  var resposta;
  try {
    var p = JSON.parse(e.postData.contents);
    if (!Object.prototype.hasOwnProperty.call(PERMITIDAS, p.f)) throw new Error('Pedido desconhecido');
    resposta = { r: PERMITIDAS[p.f].apply(null, p.a || []) };
  } catch (erro) {
    resposta = { e: String(erro && erro.message || erro) };
  }
  return ContentService.createTextOutput(JSON.stringify(resposta)).setMimeType(ContentService.MimeType.JSON);
}

/** Primeira chamada da página: link do jogo, ranking e perguntas já vistas. */
function inicio() {
  return JSON.stringify({ url: ScriptApp.getService().getUrl(), ranking: lerRanking_(), vistas: lerVistas_() });
}

function ranking() {
  return JSON.stringify(lerRanking_());
}

/** Lê a sala. Se nada mudou desde a versão que a página já tem, responde só { igual: true }. */
function lerSala(codigo, versao) {
  var s = abrirSala_(codigo);
  if (!s) return JSON.stringify({ existe: false });
  if (versao && versao === s.v) return JSON.stringify({ igual: true });
  return JSON.stringify({ existe: true, v: s.v, sala: s.sala, jogadores: s.jogadores });
}

function salvarSala(codigo, texto) {
  var d = JSON.parse(texto);
  comTrava_(function () {
    var s = abrirSala_(codigo) || { jogadores: {} };
    s.sala = d;
    guardarSala_(codigo, s);
  });
  return 'ok';
}

function salvarJogador(codigo, id, texto) {
  conferirId_(id);
  if (texto.length > 2000) throw new Error('Dados grandes demais');
  var d = JSON.parse(texto);
  d.name = String(d.name || 'Jogador').slice(0, 14);
  d.emoji = String(d.emoji || '').slice(0, 8);
  comTrava_(function () {
    var s = abrirSala_(codigo);
    if (!s) throw new Error('Sala encerrada');
    var outros = Object.keys(s.jogadores).filter(function (k) { return k !== id && !s.jogadores[k].left; });
    if (!d.left && outros.length >= MAX_JOGADORES) throw new Error('Sala cheia');
    s.jogadores[id] = d;
    guardarSala_(codigo, s);
  });
  return 'ok';
}

function tirarJogador(codigo, id) {
  conferirId_(id);
  comTrava_(function () {
    var s = abrirSala_(codigo);
    if (!s) return;
    delete s.jogadores[id];
    guardarSala_(codigo, s);
  });
  return 'ok';
}

/** Soma o resultado de uma partida ao ranking geral. */
function somarRanking(chave, texto) {
  if (!/^[a-z0-9-]{1,80}$/.test(chave)) throw new Error('Nome inválido');
  var n = JSON.parse(texto);
  var pontos = limitar_(n.pts, 9000), ganhou = limitar_(n.wins, 1);
  comTrava_(function () {
    var p = PropertiesService.getScriptProperties(), k = 'rank_' + chave;
    var a = JSON.parse(p.getProperty(k) || '{}');
    p.setProperty(k, JSON.stringify({
      name: String(n.name || a.name || 'Jogador').slice(0, 14),
      emoji: String(n.emoji || a.emoji || '').slice(0, 8),
      pts: (a.pts || 0) + pontos,
      games: (a.games || 0) + 1,
      wins: (a.wins || 0) + ganhou,
      best: Math.max(a.best || 0, pontos)
    }));
  });
  return ranking();
}

/** Guarda quais perguntas já saíram, para as próximas partidas não repetirem. */
function salvarVistas(texto) {
  var l = JSON.parse(texto).filter(function (x) { return /^[a-z0-9]{1,8}$/.test(x); }).slice(-4000);
  comTrava_(function () {
    var p = PropertiesService.getScriptProperties(), partes = {}, i, n = 0;
    // cada propriedade aceita até 9 KB, então a lista vai em pedaços
    for (i = 0; i < l.length; i += 900) partes['vistas_' + (n++)] = l.slice(i, i + 900).join(',');
    p.setProperties(partes);
    for (; n < 6; n++) p.deleteProperty('vistas_' + n);
  });
  return 'ok';
}

// ---------- Para você rodar aqui no editor, quando quiser ----------
// Trava: troque para true, salve, rode a função e volte para false.
// Assim ninguém consegue apagar nada pelo link do jogo.
var PODE_ZERAR = false;

function conferirZerar_() {
  if (!PODE_ZERAR) throw new Error('Para zerar, troque PODE_ZERAR para true, salve e rode de novo.');
}

function zerarRanking() {
  conferirZerar_();
  apagarPrefixo_('rank_');
}

function zerarPerguntasVistas() {
  conferirZerar_();
  apagarPrefixo_('vistas_');
}

// ---------- Apoio ----------

function abrirSala_(codigo) {
  conferirCodigo_(codigo);
  var t = CacheService.getScriptCache().get('sala_' + codigo);
  return t ? JSON.parse(t) : null;
}

function guardarSala_(codigo, s) {
  s.v = Utilities.getUuid();
  var t = JSON.stringify(s);
  if (t.length > 90000) throw new Error('Partida grande demais');
  CacheService.getScriptCache().put('sala_' + codigo, t, HORAS_SALA);
}

function conferirCodigo_(c) {
  if (!/^[A-Z]{4}$/.test(c)) throw new Error('Código inválido');
}

function conferirId_(id) {
  if (!/^p[a-z0-9]{1,20}$/.test(id)) throw new Error('Jogador inválido');
}

function limitar_(x, max) {
  return Math.max(0, Math.min(max, Math.round(Number(x) || 0)));
}

function lerRanking_() {
  var t = PropertiesService.getScriptProperties().getProperties(), r = {};
  Object.keys(t).forEach(function (k) {
    if (k.indexOf('rank_') === 0) r[k.slice(5)] = JSON.parse(t[k]);
  });
  return r;
}

function lerVistas_() {
  var t = PropertiesService.getScriptProperties().getProperties(), l = [];
  for (var i = 0; t['vistas_' + i]; i++) l = l.concat(t['vistas_' + i].split(','));
  return l;
}

function apagarPrefixo_(prefixo) {
  var p = PropertiesService.getScriptProperties();
  Object.keys(p.getProperties()).forEach(function (k) {
    if (k.indexOf(prefixo) === 0) p.deleteProperty(k);
  });
}

function comTrava_(f) {
  var t = LockService.getScriptLock();
  t.waitLock(10000);
  try { f(); } finally { t.releaseLock(); }
}
