const $ = s => document.querySelector(s);
const CHAVE = 'meuDisplay';
let dados = {itens: [], notas: ''};
try { dados = JSON.parse(localStorage.getItem(CHAVE)) || dados; } catch {}
const salvar = () => {
  try { localStorage.setItem(CHAVE, JSON.stringify(dados)); }
  catch { avisar('Não foi possível salvar. Libere espaço no celular.'); }
};
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const br = s => s.split('-').reverse().join('/');
let sel = iso(new Date()), mes = new Date(new Date().getFullYear(), new Date().getMonth(), 1), diaAtual = sel;

function el(tag, props = {}, ...filhos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos);
  return e;
}

/* Abre o Google Agenda já preenchido, para o alerta tocar com o app fechado */
function linkGoogle(i) {
  const d = i.data.replaceAll('-', '');
  let datas;
  if (i.hora) {
    const h = i.hora.replace(':', '') + '00';
    const f = new Date(`${i.data}T${i.hora}`); f.setMinutes(f.getMinutes() + 30);
    datas = `${d}T${h}/${iso(f).replaceAll('-','')}T${f.toTimeString().slice(0,5).replace(':','')}00`;
  } else {
    const f = new Date(i.data + 'T12:00'); f.setDate(f.getDate() + 1);
    datas = `${d}/${iso(f).replaceAll('-','')}`;
  }
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(i.texto)}&dates=${datas}`;
}

function linha(i) {
  const li = el('li', {className: i.feito ? 'feito' : ''});
  if (i.tipo === 'tarefa') li.append(el('input', {type:'checkbox', checked:i.feito, ariaLabel:'Concluir',
    onchange: e => { i.feito = e.target.checked; salvar(); desenhar(); }}));
  li.append(el('span', {textContent: i.texto}, el('small', {textContent: [i.data && br(i.data), i.hora].filter(Boolean).join(' às ')})));
  if (i.data) li.append(el('a', {className:'botao', textContent:'🔔', href:linkGoogle(i), target:'_blank', rel:'noopener', ariaLabel:'Enviar ao Google Agenda'}));
  li.append(el('button', {textContent:'🗑', ariaLabel:'Excluir', onclick: () => {
    if (!confirm('Excluir este item?')) return;
    dados.itens = dados.itens.filter(x => x !== i); salvar(); desenhar();
  }}));
  return li;
}

const ordem = i => (i.data || '9999') + (i.hora || '99');
function lista(id, itens, vazio) {
  $(id).replaceChildren(...(itens.length ? itens.sort((a,b) => ordem(a).localeCompare(ordem(b))).map(linha)
    : [el('li', {textContent: vazio})]));
}

function desenhar() {
  const hoje = iso(new Date());
  lista('#listaTarefas', dados.itens.filter(i => i.tipo === 'tarefa'), 'Adicione sua primeira tarefa acima.');
  lista('#proximos', dados.itens.filter(i => !i.feito && i.data >= hoje).sort((a,b) => ordem(a).localeCompare(ordem(b))).slice(0,3), 'Nada marcado.');
  lista('#listaDia', dados.itens.filter(i => i.data === sel), 'Dia livre.');
  $('#diaTitulo').textContent = br(sel);
  $('#mes').textContent = mes.toLocaleDateString('pt-BR', {month:'long', year:'numeric'});
  const g = $('#grade');
  g.replaceChildren(...[...'DSTQQSS'].map(d => el('b', {textContent:d})));
  for (let v = 0; v < mes.getDay(); v++) g.append(el('i'));
  const total = new Date(mes.getFullYear(), mes.getMonth()+1, 0).getDate();
  for (let n = 1; n <= total; n++) {
    const d = iso(new Date(mes.getFullYear(), mes.getMonth(), n));
    const classes = [d === hoje && 'hoje', d === sel && 'sel', dados.itens.some(i => i.data === d) && 'tem'].filter(Boolean).join(' ');
    g.append(el('button', {textContent:n, className:classes, onclick: () => { sel = d; desenhar(); }}));
  }
}

function avisar(texto) {
  $('#alerta p').textContent = texto;
  $('#alerta').hidden = false;
}
$('#alerta button').onclick = () => $('#alerta').hidden = true;

let audio;
function bip() {
  if (!audio) return;
  const o = audio.createOscillator();
  o.connect(audio.destination); o.frequency.value = 880;
  o.start(); o.stop(audio.currentTime + .6);
}
addEventListener('pointerdown', () => { audio ||= new AudioContext(); audio.resume(); pedirTela(); });

async function tique() {
  const agora = new Date(), hoje = iso(agora);
  $('#hora').textContent = agora.toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'});
  $('#data').textContent = agora.toLocaleDateString('pt-BR', {weekday:'long', day:'numeric', month:'long', year:'numeric'});
  /* desloca o relógio a cada minuto para poupar a tela AMOLED */
  $('#relogio').style.transform = `translate(${agora.getMinutes()%5*2-4}px,${agora.getMinutes()%3*3-3}px)`;
  if (hoje !== diaAtual) { diaAtual = sel = hoje; mes = new Date(agora.getFullYear(), agora.getMonth(), 1); desenhar(); }
  for (const i of dados.itens) {
    if (!i.data || !i.hora || i.feito || i.avisado || new Date(`${i.data}T${i.hora}`) > agora) continue;
    i.avisado = true; salvar(); avisar(`${i.hora}  ${i.texto}`); bip(); desenhar();
    if (window.Notification?.permission === 'granted')
      (await navigator.serviceWorker?.ready)?.showNotification('Lembrete', {body:i.texto, icon:'icon-192.png', vibrate:[300,100,300]});
  }
}

let trava;
async function pedirTela() {
  if (trava && !trava.released) return;
  try { trava = await navigator.wakeLock.request('screen'); } catch {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { pedirTela(); tique(); desenhar(); } });

function aba(nome) {
  document.querySelectorAll('section').forEach(s => s.classList.toggle('ativo', s.id === nome));
  document.querySelectorAll('nav button').forEach(b => b.classList.toggle('ativo', b.dataset.tab === nome));
}
document.querySelectorAll('nav button').forEach(b => b.onclick = () => aba(b.dataset.tab));

function novo(form, tipo, data) {
  form.onsubmit = e => {
    e.preventDefault();
    const f = Object.fromEntries(new FormData(form));
    const quando = data() || f.data || (f.hora ? iso(new Date()) : '');
    dados.itens.push({tipo, texto:f.texto.trim(), data:quando, hora:f.hora, feito:false,
      avisado: !!f.hora && new Date(`${quando}T${f.hora}`) < new Date()});
    salvar(); form.reset(); desenhar();
  };
}
novo($('#fTarefa'), 'tarefa', () => '');
novo($('#fEvento'), 'evento', () => sel);

$('#notas').value = dados.notas;
$('#notas').oninput = e => { dados.notas = e.target.value; salvar(); };
$('#ant').onclick = () => { mes.setMonth(mes.getMonth()-1); desenhar(); };
$('#prox').onclick = () => { mes.setMonth(mes.getMonth()+1); desenhar(); };

$('#bNotif').onclick = async () => {
  if (!window.Notification) return $('#status').textContent = 'Este navegador não tem notificações.';
  const r = await Notification.requestPermission();
  $('#status').textContent = r === 'granted' ? 'Notificações ativadas.' : 'Bloqueadas. Libere nas configurações do navegador.';
};
$('#bTela').onclick = () => document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
$('#bExport').onclick = () => {
  const a = el('a', {href: URL.createObjectURL(new Blob([JSON.stringify(dados)], {type:'application/json'})), download:`backup-display-${iso(new Date())}.json`});
  a.click(); URL.revokeObjectURL(a.href);
};
$('#fImport').onchange = async e => {
  try {
    const n = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(n.itens) || typeof n.notas !== 'string') throw 0;
    if (!confirm('Substituir os dados atuais pelo backup?')) return;
    dados = n; salvar(); location.reload();
  } catch { $('#status').textContent = 'Arquivo de backup inválido.'; }
};

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
navigator.storage?.persist?.();
aba('inicio'); desenhar(); tique(); pedirTela(); setInterval(tique, 1000);
