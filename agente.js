/* =====================================================================
   MEGA PIZZA — agente de impressão
   Roda no computador da pizzaria. A cada poucos segundos ele pergunta ao
   servidor se existe pedido para imprimir, monta a comanda e manda para a
   Epson. O navegador nunca fala com a impressora — é isso que faz a
   impressão funcionar sem ninguém clicar em nada.
   ===================================================================== */
const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');
const { ThermalPrinter, PrinterTypes } = require('node-thermal-printer');

const cfgPath = path.join(__dirname, 'config.json');
if (!fs.existsSync(cfgPath)) {
  console.error('Falta o arquivo config.json. Copie config.exemplo.json para config.json e preencha.');
  process.exit(1);
}
const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));

const db = createClient(cfg.supabaseUrl, cfg.serviceRoleKey, {
  auth: { persistSession: false }
});

const STATUS_GATILHO = cfg.imprimirQuando || 'aceito'; // 'novo' imprime antes de aceitar
const INTERVALO = (cfg.intervaloSegundos || 5) * 1000;
const LARGURA = cfg.colunas || 42;

/* ------------------------------------------------------------------ */
/* formatação                                                          */
/* ------------------------------------------------------------------ */
const dinheiro = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',');

const PAGAMENTO = { pix: 'PIX', dinheiro: 'DINHEIRO', cartao_entrega: 'CARTAO NA ENTREGA' };

function linhaDupla(esq, dir) {
  const espaco = Math.max(1, LARGURA - esq.length - dir.length);
  return esq + ' '.repeat(espaco) + dir;
}

function hora(ts) {
  return new Date(ts).toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit',
    timeZone: cfg.fusoHorario || 'America/Sao_Paulo'
  });
}

/* Impressora térmica não tem acento: vira caractere quebrado no papel. */
function semAcento(s) {
  return String(s == null ? '' : s)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E\n]/g, '');
}

function conectar(destino) {
  return new ThermalPrinter({
    type: PrinterTypes.EPSON,
    interface: destino,
    width: LARGURA,
    removeSpecialCharacters: false,
    options: { timeout: 5000 }
  });
}

/* ------------------------------------------------------------------ */
/* via do caixa: tudo que o atendente precisa                          */
/* ------------------------------------------------------------------ */
async function imprimirCaixa(p) {
  const impressora = conectar(cfg.impressoraCaixa);

  impressora.alignCenter();
  impressora.setTextQuadArea();
  impressora.bold(true);
  impressora.println(semAcento(cfg.nomeLoja || 'MEGA PIZZA'));
  impressora.bold(false);
  impressora.setTextNormal();
  impressora.println('');
  impressora.setTextDoubleHeight();
  impressora.bold(true);
  impressora.println('PEDIDO #' + p.numero);
  impressora.bold(false);
  impressora.setTextNormal();
  impressora.println(hora(p.criado_em));
  impressora.println(p.tipo === 'entrega' ? '*** ENTREGA ***' : '*** RETIRADA NA LOJA ***');
  impressora.drawLine();

  impressora.alignLeft();
  impressora.bold(true);
  impressora.println(semAcento(p.cliente_nome));
  impressora.bold(false);
  impressora.println(semAcento(p.cliente_telefone));

  if (p.tipo === 'entrega') {
    impressora.println('');
    impressora.println(semAcento(p.rua + ', ' + p.numero_endereco));
    if (p.complemento) impressora.println(semAcento(p.complemento));
    impressora.println(semAcento(p.bairro) + (p.cep ? ' - ' + semAcento(p.cep) : ''));
    if (p.referencia) impressora.println(semAcento('Ref: ' + p.referencia));
  }

  impressora.drawLine();
  (p.itens || []).forEach(i => {
    impressora.bold(true);
    impressora.println(semAcento(linhaDupla(
      i.qty + 'x ' + i.name,
      dinheiro(i.unitPrice * i.qty)
    )));
    impressora.bold(false);
    if (i.variantLabel) impressora.println(semAcento('   ' + i.variantLabel));
  });

  impressora.drawLine();
  impressora.println(semAcento(linhaDupla('SUBTOTAL', dinheiro(p.subtotal))));
  if (Number(p.taxa_entrega) > 0) {
    impressora.println(semAcento(linhaDupla('ENTREGA', dinheiro(p.taxa_entrega))));
  } else if (p.tipo === 'entrega') {
    impressora.println(semAcento(linhaDupla('ENTREGA', 'GRATIS')));
  }
  if (Number(p.desconto) > 0) {
    impressora.println(semAcento(linhaDupla('DESCONTO', '-' + dinheiro(p.desconto))));
  }
  impressora.setTextDoubleHeight();
  impressora.bold(true);
  impressora.println(semAcento(linhaDupla('TOTAL', dinheiro(p.total))));
  impressora.bold(false);
  impressora.setTextNormal();

  impressora.drawLine();
  impressora.println('PAGAMENTO: ' + (PAGAMENTO[p.pagamento] || semAcento(p.pagamento)));
  if (p.troco_para) {
    impressora.bold(true);
    impressora.println('TROCO PARA ' + dinheiro(p.troco_para) +
      '  (levar ' + dinheiro(Number(p.troco_para) - Number(p.total)) + ')');
    impressora.bold(false);
  }

  if (p.observacao) {
    impressora.drawLine();
    impressora.println('OBS:');
    impressora.println(semAcento(p.observacao));
  }

  impressora.println('');
  impressora.alignCenter();
  impressora.println(semAcento('Obrigado pelo pedido!'));
  impressora.cut();

  await impressora.execute();
}

/* ------------------------------------------------------------------ */
/* via da cozinha: só o que vai para o forno                           */
/* ------------------------------------------------------------------ */
async function imprimirCozinha(p) {
  const impressora = conectar(cfg.impressoraCozinha || cfg.impressoraCaixa);

  impressora.alignCenter();
  impressora.setTextDoubleHeight();
  impressora.bold(true);
  impressora.println('COZINHA #' + p.numero);
  impressora.bold(false);
  impressora.setTextNormal();
  impressora.println(hora(p.criado_em) + ' - ' + (p.tipo === 'entrega' ? 'ENTREGA' : 'RETIRADA'));
  impressora.drawLine();

  impressora.alignLeft();
  (p.itens || []).forEach(i => {
    impressora.setTextDoubleHeight();
    impressora.bold(true);
    impressora.println(semAcento(i.qty + 'x ' + i.name));
    impressora.bold(false);
    impressora.setTextNormal();
    if (i.variantLabel) impressora.println(semAcento('  ' + i.variantLabel));
    impressora.println('');
  });

  if (p.observacao) {
    impressora.drawLine();
    impressora.setTextDoubleHeight();
    impressora.println(semAcento(p.observacao));
    impressora.setTextNormal();
  }

  impressora.cut();
  await impressora.execute();
}

/* ------------------------------------------------------------------ */
/* laço principal                                                      */
/* ------------------------------------------------------------------ */
let rodando = false;

async function rodada() {
  if (rodando) return;
  rodando = true;
  try {
    const statuses = STATUS_GATILHO === 'novo'
      ? ['novo', 'aceito', 'preparando']
      : ['aceito', 'preparando', 'pronto', 'saiu'];

    const { data, error } = await db
      .from('pedidos')
      .select('*')
      .in('status', statuses)
      .or('impresso_caixa.eq.false,impresso_cozinha.eq.false')
      .order('numero', { ascending: true })
      .limit(10);

    if (error) throw error;

    for (const p of data || []) {
      const patch = {};

      if (!p.impresso_caixa) {
        await imprimirCaixa(p);
        patch.impresso_caixa = true;
        console.log(new Date().toLocaleTimeString('pt-BR'), '· caixa   · pedido #' + p.numero);
      }
      if (!p.impresso_cozinha && cfg.imprimirCozinha !== false) {
        await imprimirCozinha(p);
        patch.impresso_cozinha = true;
        console.log(new Date().toLocaleTimeString('pt-BR'), '· cozinha · pedido #' + p.numero);
      }
      if (cfg.imprimirCozinha === false) patch.impresso_cozinha = true;

      if (Object.keys(patch).length) {
        await db.from('pedidos').update(patch).eq('id', p.id);
      }
    }
  } catch (err) {
    // erro de rede ou impressora fora do ar: avisa e tenta de novo na
    // próxima rodada. O pedido continua marcado como não impresso.
    console.error(new Date().toLocaleTimeString('pt-BR'), '· ERRO ·', err.message || err);
  } finally {
    rodando = false;
  }
}

console.log('Agente de impressão da ' + (cfg.nomeLoja || 'Mega Pizza') + ' ligado.');
console.log('Imprimindo pedidos com status "' + STATUS_GATILHO + '" a cada ' + (INTERVALO / 1000) + 's.');
console.log('Caixa:   ' + cfg.impressoraCaixa);
console.log('Cozinha: ' + (cfg.imprimirCozinha === false ? '(desligada)' : (cfg.impressoraCozinha || cfg.impressoraCaixa)));
console.log('Deixe esta janela aberta. Ctrl+C encerra.\n');

rodada();
setInterval(rodada, INTERVALO);
