// ==========================================
// MÓDULO INÍCIO — DASHBOARD OPERACIONAL
// ==========================================
var inicioPeriodoAtual = 'mes'; // 'hoje' | 'semana' | 'mes'
var loadInicioSeq = 0;
var inicioCache = {
    agendamentos: [],
    financeiro: [],
    clientes: [],
    veiculos: []
};

function inicioNormNome(str) {
    return String(str || '').trim().toLowerCase();
}

function inicioFormatarDataISO(dateObj) {
    const yyyy = dateObj.getFullYear();
    const mm = String(dateObj.getMonth() + 1).padStart(2, '0');
    const dd = String(dateObj.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function inicioFormatarDataBR(isoStr) {
    if (!isoStr || !String(isoStr).includes('-')) return '-';
    return String(isoStr).split('-').reverse().join('/');
}

function inicioCalcularDiasEntre(isoData, refDateObj) {
    if (!isoData || !String(isoData).includes('-')) return null;
    const p = String(isoData).split('-').map(Number);
    if (p.length !== 3 || p.some(isNaN)) return null;
    const dAlvo = new Date(p[0], p[1] - 1, p[2]);
    const ref = new Date(refDateObj.getFullYear(), refDateObj.getMonth(), refDateObj.getDate());
    return Math.floor((ref.getTime() - dAlvo.getTime()) / 86400000);
}

function inicioObterIntervaloPeriodo(periodo) {
    const agora = new Date();
    const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    const hojeStr = inicioFormatarDataISO(hoje);

    if (periodo === 'hoje') {
        return { inicio: hojeStr, fim: hojeStr, label: 'Hoje' };
    }
    if (periodo === 'semana') {
        // Segunda-feira a Domingo da semana corrente
        const diaSemana = hoje.getDay(); // 0=Dom, 1=Seg...
        const diffSeg = diaSemana === 0 ? -6 : 1 - diaSemana;
        const seg = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + diffSeg);
        const dom = new Date(seg.getFullYear(), seg.getMonth(), seg.getDate() + 6);
        return {
            inicio: inicioFormatarDataISO(seg),
            fim: inicioFormatarDataISO(dom),
            label: 'Esta Semana'
        };
    }
    // Este Mês
    const pri = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    const ult = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0);
    return {
        inicio: inicioFormatarDataISO(pri),
        fim: inicioFormatarDataISO(ult),
        label: 'Este Mês'
    };
}

function inicioFormatarMoedaCurta(valor) {
    const v = parseFloat(valor || 0);
    if (v >= 1000) {
        return 'R$ ' + (v / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + 'k';
    }
    return 'R$ ' + Math.round(v).toLocaleString('pt-BR');
}

function inicioAtualizarBotoesPeriodo() {
    const mapa = [
        { id: 'btn-ini-per-hoje', key: 'hoje' },
        { id: 'btn-ini-per-semana', key: 'semana' },
        { id: 'btn-ini-per-mes', key: 'mes' }
    ];
    mapa.forEach(item => {
        const btn = document.getElementById(item.id);
        if (!btn) return;
        if (inicioPeriodoAtual === item.key) {
            btn.className = 'px-3 py-1 rounded-lg text-[11px] font-bold transition-colors bg-gray-900 text-white shadow-sm';
        } else {
            btn.className = 'px-3 py-1 rounded-lg text-[11px] font-bold transition-colors text-gray-600 hover:text-gray-900';
        }
    });
}

window.mudarPeriodoInicio = function(periodo) {
    inicioPeriodoAtual = periodo || 'mes';
    inicioAtualizarBotoesPeriodo();
    renderizarFinanceiroInicio();
};

async function loadInicio() {
    if (typeof supabaseClient === 'undefined' || !supabaseClient) return;

    const seq = ++loadInicioSeq;
    const iconRefresh = document.getElementById('ini-icon-refresh');
    if (iconRefresh) iconRefresh.classList.add('animate-spin');

    try {
        const [
            { data: agendamentos, error: errAg },
            { data: financeiro, error: errFin },
            { data: clientes, error: errCli },
            { data: veiculos, error: errVei }
        ] = await Promise.all([
            supabaseClient.from('agendamentos').select('*').eq('apagado', 'N'),
            supabaseClient.from('financeiro').select('*').eq('apagado', 'N'),
            supabaseClient.from('clientes').select('id, nome, telefone').eq('apagado', 'N'),
            supabaseClient.from('veiculos').select('*').eq('apagado', 'N')
        ]);

        if (seq !== loadInicioSeq) return;

        if (errAg) console.error('Erro agendamentos no Início:', errAg);
        if (errFin) console.error('Erro financeiro no Início:', errFin);
        if (errCli) console.error('Erro clientes no Início:', errCli);
        if (errVei) console.error('Erro veículos no Início:', errVei);

        inicioCache = {
            agendamentos: agendamentos || [],
            financeiro: financeiro || [],
            clientes: clientes || [],
            veiculos: veiculos || []
        };

        inicioAtualizarBotoesPeriodo();
        renderizarAgendaHojeInicio();
        renderizarFinanceiroInicio();
        renderizarContasAlertaInicio();
        renderizarGrafico7DiasInicio();
        renderizarRadarRetornoInicio();
        renderizarOrcamentosInicio();
    } catch (err) {
        console.error('Erro ao carregar painel de Início:', err);
    } finally {
        if (iconRefresh && seq === loadInicioSeq) {
            iconRefresh.classList.remove('animate-spin');
        }
    }
}

// ==========================================
// 1. AGENDA DE HOJE
// ==========================================
function renderizarAgendaHojeInicio() {
    const container = document.getElementById('ini-lista-agenda-hoje');
    const elData = document.getElementById('ini-agenda-hoje-data');
    const elTotal = document.getElementById('ini-kpi-agenda-total');
    const elSub = document.getElementById('ini-kpi-agenda-sub');
    if (!container) return;

    const hojeStr = inicioFormatarDataISO(new Date());
    if (elData) elData.innerText = `(${inicioFormatarDataBR(hojeStr)})`;

    const agsHoje = (inicioCache.agendamentos || [])
        .filter(a => a.data_agendamento === hojeStr && a.status !== 'Orçamento')
        .sort((a, b) => String(a.horario || '').localeCompare(String(b.horario || '')));

    const ativosHoje = agsHoje.filter(a => a.status !== 'Cancelado');
    const qtdFin = agsHoje.filter(a => a.status === 'Finalizado').length;
    const qtdAnd = agsHoje.filter(a => a.status === 'Em Andamento').length;
    const qtdAg = agsHoje.filter(a => !a.status || a.status === 'Agendado').length;

    if (elTotal) elTotal.innerText = ativosHoje.length;
    if (elSub) {
        elSub.innerText = `${qtdFin} finalizado${qtdFin === 1 ? '' : 's'} • ${qtdAnd} em andamento${qtdAg > 0 ? ` • ${qtdAg} agend.` : ''}`;
    }

    if (agsHoje.length === 0) {
        container.innerHTML = `
            <div class="text-center py-8">
                <i class="ph ph-calendar-blank text-4xl text-gray-300 mb-2 block"></i>
                <p class="text-xs text-gray-500 mb-3">Nenhum agendamento marcado para hoje.</p>
                <button type="button" onclick="inicioAbrirNovoAgendamento()" class="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-bold inline-flex items-center gap-1.5 transition-colors">
                    <i class="ph ph-plus"></i> Criar agendamento de hoje
                </button>
            </div>
        `;
        return;
    }

    let html = '';
    agsHoje.forEach(ag => {
        const horaIni = ag.horario ? String(ag.horario).substring(0, 5) : '--:--';
        const horaFim = ag.horario_fim ? ` - ${String(ag.horario_fim).substring(0, 5)}` : '';
        const status = ag.status || 'Agendado';
        let badgeCls = 'bg-[#eaeffc] text-[#6185eb]';
        if (status === 'Finalizado') badgeCls = 'bg-[#ebf8ee] text-[#4ade80]';
        else if (status === 'Em Andamento') badgeCls = 'bg-[#fcf8e3] text-[#c0ca33]';
        else if (status === 'Cancelado') badgeCls = 'bg-[#faeaea] text-[#b95756]';

        const servicosTxt = (ag.servicos && ag.servicos.trim()) ? ag.servicos.trim() : (ag.descricao || '-');
        const idJs = escapeJsAttr(ag.id);
        const dataJs = escapeJsAttr(ag.data_agendamento || '');
        const statusJs = escapeJsAttr(status);

        html += `
            <div onclick="inicioAbrirAgendamento('${idJs}', '${dataJs}', '${statusJs}')" title="Clique para abrir e editar em Agendamentos" class="cli-lancamento-card flex items-center justify-between gap-3 p-3 bg-white border border-gray-100 rounded-xl shadow-sm cursor-pointer transition-all group ${status === 'Cancelado' ? 'opacity-60' : ''}">
                <div class="flex items-center gap-3 min-w-0 flex-1">
                    <div class="px-2.5 py-1.5 rounded-lg bg-gray-100 text-gray-800 text-xs font-bold text-center shrink-0 min-w-[78px]">
                        <span>${escapeHtml(horaIni)}</span>
                        ${horaFim ? `<span class="block text-[10px] text-gray-400 font-medium">${escapeHtml(horaFim.replace(' - ', 'até '))}</span>` : ''}
                    </div>
                    <div class="min-w-0 flex-1">
                        <p class="text-sm font-bold text-gray-900 group-hover:text-blue-600 transition-colors truncate">${escapeHtml(ag.cliente_nome || 'Cliente')}</p>
                        <p class="text-[11px] text-gray-500 truncate"><i class="ph ph-car text-gray-400"></i> ${escapeHtml(ag.veiculo || 'Sem veículo')} &nbsp;•&nbsp; ${escapeHtml(servicosTxt)}</p>
                    </div>
                </div>
                <div class="flex items-center gap-2.5 shrink-0">
                    <span class="text-xs font-bold text-gray-800 hidden sm:inline">${formatarNumeroParaMoeda(ag.valor_total || 0)}</span>
                    <span class="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${badgeCls}">${escapeHtml(status)}</span>
                </div>
            </div>
        `;
    });

    container.innerHTML = html;
}

// ==========================================
// 2. KPI FINANCEIRO DO PERÍODO
// ==========================================
function renderizarFinanceiroInicio() {
    const { inicio, fim, label } = inicioObterIntervaloPeriodo(inicioPeriodoAtual);
    let recebido = 0;
    let previstoReceber = 0;
    let despesas = 0;

    (inicioCache.financeiro || []).forEach(f => {
        const venc = f.vencimento || '';
        if (!venc || venc < inicio || venc > fim) return;

        const vt = parseFloat(f.valor_total || 0);
        const vp = parseFloat(f.valor_pago || 0);
        const isPagoOuBaixado = f.baixado === 'S' || f.status === 'Pago';

        if (f.tipo === 'pagar') {
            despesas += vt;
        } else {
            if (isPagoOuBaixado) {
                recebido += vp > 0 ? vp : vt;
            } else {
                if (vp > 0) recebido += vp;
                previstoReceber += Math.max(0, vt - vp);
            }
        }
    });

    const elTit = document.getElementById('ini-kpi-fat-titulo');
    const elVal = document.getElementById('ini-kpi-fat-valor');
    const elSub = document.getElementById('ini-kpi-fat-sub');
    if (elTit) elTit.innerText = `Recebido (${label})`;
    if (elVal) elVal.innerText = formatarNumeroParaMoeda(recebido);
    if (elSub) elSub.innerText = `A receber: ${formatarNumeroParaMoeda(previstoReceber)} • Despesas: ${formatarNumeroParaMoeda(despesas)}`;
}

// ==========================================
// 3. CONTAS VENCIDAS & VENCENDO HOJE
// ==========================================
function renderizarContasAlertaInicio() {
    const container = document.getElementById('ini-lista-contas-alerta');
    const elQtd = document.getElementById('ini-kpi-contas-qtd');
    const elSub = document.getElementById('ini-kpi-contas-sub');
    if (!container) return;

    const agora = new Date();
    const hojeStr = inicioFormatarDataISO(agora);

    let totalRecAlerta = 0;
    let totalPagAlerta = 0;

    const alertas = (inicioCache.financeiro || [])
        .map(f => {
            const vt = parseFloat(f.valor_total || 0);
            const vp = parseFloat(f.valor_pago || 0);
            const saldo = Math.max(0, vt - vp);
            const emAberto = f.baixado !== 'S' && f.status !== 'Pago' && saldo > 0.009;
            return { ...f, saldo, emAberto };
        })
        .filter(f => f.emAberto && f.vencimento && f.vencimento <= hojeStr)
        .sort((a, b) => String(a.vencimento).localeCompare(String(b.vencimento)));

    alertas.forEach(f => {
        if (f.tipo === 'pagar') totalPagAlerta += f.saldo;
        else totalRecAlerta += f.saldo;
    });

    if (elQtd) elQtd.innerText = alertas.length;
    if (elSub) elSub.innerText = `Receber ${formatarNumeroParaMoeda(totalRecAlerta)} • Pagar ${formatarNumeroParaMoeda(totalPagAlerta)}`;

    if (alertas.length === 0) {
        container.innerHTML = `
            <div class="text-center py-6">
                <i class="ph ph-check-circle text-3xl text-green-500 mb-1.5 block"></i>
                <p class="text-xs font-bold text-gray-700">Tudo em dia!</p>
                <p class="text-[11px] text-gray-400">Nenhuma conta vencida ou vencendo hoje.</p>
            </div>
        `;
        return;
    }

    let html = '';
    alertas.slice(0, 8).forEach(f => {
        const diasAtraso = inicioCalcularDiasEntre(f.vencimento, agora) || 0;
        const isVencida = diasAtraso > 0;
        const badgePrazo = isVencida
            ? `<span class="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[9px] font-bold uppercase">Vencida há ${diasAtraso}d</span>`
            : `<span class="px-1.5 py-0.5 rounded bg-yellow-100 text-yellow-700 text-[9px] font-bold uppercase">Vence hoje</span>`;
        const isPagar = f.tipo === 'pagar';
        const badgeTipo = isPagar
            ? '<span class="px-1.5 py-0.5 rounded bg-red-50 text-red-600 text-[9px] font-bold uppercase">Pagar</span>'
            : '<span class="px-1.5 py-0.5 rounded bg-green-50 text-green-600 text-[9px] font-bold uppercase">Receber</span>';
        const corValor = isPagar ? 'text-red-600' : 'text-green-600';

        const fIdJs = escapeJsAttr(f.id);
        const fTipoJs = escapeJsAttr(f.tipo || 'receber');
        const fBaixadoJs = escapeJsAttr(f.baixado || 'N');

        html += `
            <div onclick="inicioAbrirFinanceiroItem('${fIdJs}', '${fTipoJs}', '${fBaixadoJs}')" title="Clique para abrir e editar no Financeiro" class="cli-lancamento-card flex items-center justify-between gap-2.5 p-2.5 bg-white border border-gray-100 rounded-xl shadow-sm cursor-pointer transition-all group">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5 mb-0.5 flex-wrap">
                        ${badgeTipo}
                        ${badgePrazo}
                        <span class="text-[10px] text-gray-400">${escapeHtml(inicioFormatarDataBR(f.vencimento))}</span>
                    </div>
                    <p class="text-xs font-bold text-gray-800 group-hover:text-blue-600 transition-colors truncate">${escapeHtml(f.cliente || f.descricao || '-')}</p>
                    <p class="text-[10px] text-gray-500 truncate">${escapeHtml(f.descricao || '-')}</p>
                </div>
                <span class="text-xs font-bold ${corValor} shrink-0">${formatarNumeroParaMoeda(f.saldo)}</span>
            </div>
        `;
    });

    if (alertas.length > 8) {
        html += `<p class="text-center text-[10px] text-gray-400 pt-1">+ ${alertas.length - 8} outras contas em alerta no Financeiro</p>`;
    }

    container.innerHTML = html;
}

// ==========================================
// 4. MINI GRÁFICO — FATURAMENTO ÚLTIMOS 7 DIAS
// ==========================================
function renderizarGrafico7DiasInicio() {
    const container = document.getElementById('ini-chart-7d-container');
    const elTotal = document.getElementById('ini-chart-total-7d');
    const elMedia = document.getElementById('ini-chart-media-7d');
    if (!container) return;

    const diasSemanaCurtos = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const agora = new Date();
    const hojeBase = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());

    const dias = [];
    const mapaPorData = {};
    for (let i = 6; i >= 0; i--) {
        const d = new Date(hojeBase.getFullYear(), hojeBase.getMonth(), hojeBase.getDate() - i);
        const iso = inicioFormatarDataISO(d);
        const item = {
            iso,
            labelDia: i === 0 ? 'Hoje' : diasSemanaCurtos[d.getDay()],
            labelNum: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
            isHoje: i === 0,
            valor: 0,
            qtd: 0
        };
        dias.push(item);
        mapaPorData[iso] = item;
    }

    (inicioCache.financeiro || []).forEach(f => {
        if (f.tipo === 'pagar') return;
        const slot = mapaPorData[f.vencimento];
        if (!slot) return;
        const vt = parseFloat(f.valor_total || 0);
        const vp = parseFloat(f.valor_pago || 0);
        const isPagoOuBaixado = f.baixado === 'S' || f.status === 'Pago';
        const recebido = isPagoOuBaixado ? (vp > 0 ? vp : vt) : vp;
        if (recebido > 0) {
            slot.valor += recebido;
            slot.qtd += 1;
        }
    });

    const total7d = dias.reduce((acc, d) => acc + d.valor, 0);
    const media7d = total7d / 7;
    const maxVal = Math.max(...dias.map(d => d.valor), 1);

    if (elTotal) elTotal.innerText = formatarNumeroParaMoeda(total7d);
    if (elMedia) elMedia.innerText = formatarNumeroParaMoeda(media7d);

    let html = '';
    dias.forEach(d => {
        const pct = d.valor > 0 ? Math.max(10, Math.round((d.valor / maxVal) * 100)) : 3;
        const corBarra = d.valor > 0
            ? (d.isHoje ? 'bg-blue-500 hover:bg-blue-600' : 'bg-green-500 hover:bg-green-600')
            : 'bg-gray-200';
        const tooltip = `${d.labelDia} (${d.labelNum}): ${formatarNumeroParaMoeda(d.valor)} (${d.qtd} ${d.qtd === 1 ? 'lançamento' : 'lançamentos'})`;

        html += `
            <div class="flex-1 flex flex-col items-center justify-end h-full min-w-0 group" title="${escapeHtml(tooltip)}">
                <span class="text-[10px] font-bold ${d.valor > 0 ? (d.isHoje ? 'text-blue-600' : 'text-gray-700') : 'text-gray-300'} mb-1 truncate max-w-full">
                    ${d.valor > 0 ? escapeHtml(inicioFormatarMoedaCurta(d.valor)) : '—'}
                </span>
                <div class="w-full flex-1 flex items-end justify-center">
                    <div class="w-full max-w-[40px] rounded-t-lg transition-all duration-300 ${corBarra}" style="height: ${pct}%;"></div>
                </div>
                <div class="text-center mt-1.5 leading-tight">
                    <span class="block text-[10px] font-bold ${d.isHoje ? 'text-blue-600' : 'text-gray-600'}">${escapeHtml(d.labelDia)}</span>
                    <span class="block text-[9px] text-gray-400">${escapeHtml(d.labelNum)}</span>
                </div>
            </div>
        `;
    });

    container.innerHTML = html;
}

// ==========================================
// 5. RADAR DE RETORNO (+30 / +45 / +60 DIAS)
// ==========================================
function renderizarRadarRetornoInicio() {
    const container = document.getElementById('ini-lista-radar-retorno');
    const elQtd = document.getElementById('ini-kpi-retorno-qtd');
    if (!container) return;

    const agora = new Date();
    const finalizados = (inicioCache.agendamentos || [])
        .filter(a => a.status === 'Finalizado' && a.data_agendamento)
        .sort((a, b) => String(b.data_agendamento).localeCompare(String(a.data_agendamento)));

    const ultPorCliente = {};
    const ultPorVeiculo = {};
    finalizados.forEach(ag => {
        const kCli = inicioNormNome(ag.cliente_nome);
        if (!kCli) return;
        if (!ultPorCliente[kCli]) ultPorCliente[kCli] = ag;
        const kVei = inicioNormNome(ag.veiculo);
        if (kVei) {
            const key = `${kCli}|||${kVei}`;
            if (!ultPorVeiculo[key]) ultPorVeiculo[key] = ag;
        }
    });

    const veisPorCliente = {};
    (inicioCache.veiculos || []).forEach(v => {
        const kCli = inicioNormNome(v.cliente_nome);
        if (!kCli) return;
        if (!veisPorCliente[kCli]) veisPorCliente[kCli] = [];
        veisPorCliente[kCli].push(v);
    });

    const alertasRetorno = [];
    (inicioCache.clientes || []).forEach(cli => {
        const kCli = inicioNormNome(cli.nome);
        const veis = veisPorCliente[kCli] || [];

        if (veis.length > 0) {
            veis.forEach(v => {
                const ultV = ultPorVeiculo[`${kCli}|||${inicioNormNome(v.nome)}`];
                const dataUlt = ultV ? ultV.data_agendamento : (v.ultimo_data || null);
                const dias = inicioCalcularDiasEntre(dataUlt, agora);
                if (dias !== null && dias >= 30) {
                    alertasRetorno.push({
                        clienteId: cli.id,
                        clienteNome: cli.nome,
                        veiculoNome: v.nome,
                        ultimaData: dataUlt,
                        dias,
                        recencia: typeof classificarRecencia === 'function' ? classificarRecencia(dias) : { badgeClass: 'bg-orange-100 text-orange-700', label: `Há ${dias} dias` }
                    });
                }
            });
        } else {
            const ultC = ultPorCliente[kCli];
            if (ultC) {
                const dias = inicioCalcularDiasEntre(ultC.data_agendamento, agora);
                if (dias !== null && dias >= 30) {
                    alertasRetorno.push({
                        clienteId: cli.id,
                        clienteNome: cli.nome,
                        veiculoNome: ultC.veiculo || '',
                        ultimaData: ultC.data_agendamento,
                        dias,
                        recencia: typeof classificarRecencia === 'function' ? classificarRecencia(dias) : { badgeClass: 'bg-orange-100 text-orange-700', label: `Há ${dias} dias` }
                    });
                }
            }
        }
    });

    alertasRetorno.sort((a, b) => b.dias - a.dias);
    if (elQtd) elQtd.innerText = alertasRetorno.length;

    if (alertasRetorno.length === 0) {
        container.innerHTML = `
            <div class="text-center py-6">
                <i class="ph ph-smiley text-3xl text-green-500 mb-1.5 block"></i>
                <p class="text-xs font-bold text-gray-700">Retenção em dia!</p>
                <p class="text-[11px] text-gray-400">Nenhum carro há mais de 30 dias sem lavar.</p>
            </div>
        `;
        return;
    }

    let html = '';
    alertasRetorno.slice(0, 6).forEach(item => {
        const cliIdJs = escapeJsAttr(item.clienteId);
        const veiJs = escapeJsAttr(item.veiculoNome || '');

        html += `
            <div onclick="inicioAbrirCliente('${cliIdJs}')" title="Clique para abrir o Painel 360° do cliente" class="cli-lancamento-card flex items-center justify-between gap-2.5 p-2.5 bg-white border border-gray-100 rounded-xl shadow-sm cursor-pointer transition-all group">
                <div class="min-w-0 flex-1">
                    <p class="text-xs font-bold text-gray-900 group-hover:text-blue-600 transition-colors truncate">${escapeHtml(item.clienteNome)}</p>
                    <div class="flex items-center gap-1.5 mt-1 flex-wrap">
                        <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold ${item.recencia.badgeClass}">
                            <i class="ph ph-car text-[11px]"></i> ${escapeHtml(item.veiculoNome || 'Veículo')} • ${item.dias}d
                        </span>
                        <span class="text-[10px] text-gray-400">Últ. ${escapeHtml(inicioFormatarDataBR(item.ultimaData))}</span>
                    </div>
                </div>
                <button type="button" onclick="event.stopPropagation(); inicioAbrirWhatsappVeiculo('${cliIdJs}', '${veiJs}')" class="px-2.5 py-1.5 rounded-lg bg-green-100 text-green-700 hover:bg-green-200 text-xs font-bold flex items-center gap-1 shrink-0 transition-colors" title="Chamar no WhatsApp sobre este carro">
                    <i class="ph ph-whatsapp-logo text-base"></i>
                </button>
            </div>
        `;
    });

    if (alertasRetorno.length > 6) {
        html += `<p class="text-center text-[10px] text-gray-400 pt-1">+ ${alertasRetorno.length - 6} outros carros em alerta na aba Clientes</p>`;
    }

    container.innerHTML = html;
}

// ==========================================
// 6. ORÇAMENTOS EM ABERTO
// ==========================================
function renderizarOrcamentosInicio() {
    const container = document.getElementById('ini-lista-orcamentos');
    const elSub = document.getElementById('ini-kpi-retorno-sub');
    if (!container) return;

    const orcamentos = (inicioCache.agendamentos || [])
        .filter(a => a.status === 'Orçamento')
        .sort((a, b) => String(b.data_agendamento || '').localeCompare(String(a.data_agendamento || '')));

    if (elSub) {
        elSub.innerText = `${orcamentos.length} ${orcamentos.length === 1 ? 'orçamento em aberto' : 'orçamentos em aberto'}`;
    }

    if (orcamentos.length === 0) {
        container.innerHTML = `
            <div class="text-center py-6">
                <i class="ph ph-file-text text-3xl text-gray-300 mb-1.5 block"></i>
                <p class="text-xs text-gray-400">Nenhum orçamento aguardando aprovação.</p>
            </div>
        `;
        return;
    }

    let html = '';
    orcamentos.slice(0, 6).forEach(orc => {
        const idJs = escapeJsAttr(orc.id);
        const dataJs = escapeJsAttr(orc.data_agendamento || '');
        const servTxt = (orc.servicos && orc.servicos.trim()) ? orc.servicos.trim() : (orc.descricao || '-');

        html += `
            <div onclick="inicioAbrirAgendamento('${idJs}', '${dataJs}', 'Orçamento')" title="Clique para editar ou aprovar este orçamento" class="cli-lancamento-card flex items-center justify-between gap-2.5 p-2.5 bg-white border border-gray-100 rounded-xl shadow-sm cursor-pointer transition-all group">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-1.5 mb-0.5">
                        <span class="text-xs font-bold text-gray-900 group-hover:text-purple-600 transition-colors truncate">${escapeHtml(orc.cliente_nome || 'Cliente')}</span>
                        <span class="text-[10px] text-gray-400 shrink-0">${escapeHtml(inicioFormatarDataBR(orc.data_agendamento))}</span>
                    </div>
                    <p class="text-[10px] text-gray-500 truncate"><i class="ph ph-car text-gray-400"></i> ${escapeHtml(orc.veiculo || 'Sem veículo')} • ${escapeHtml(servTxt)}</p>
                </div>
                <div class="flex items-center gap-1.5 shrink-0">
                    <span class="text-xs font-bold text-purple-700">${formatarNumeroParaMoeda(orc.valor_total || 0)}</span>
                    <button type="button" onclick="event.stopPropagation(); abrirReciboAgendamento('${idJs}')" class="p-1.5 rounded-lg text-gray-400 hover:text-purple-600 hover:bg-gray-50 transition-colors" title="Imprimir Recibo"><i class="ph ph-receipt text-base"></i></button>
                </div>
            </div>
        `;
    });

    if (orcamentos.length > 6) {
        html += `<p class="text-center text-[10px] text-gray-400 pt-1">+ ${orcamentos.length - 6} outros orçamentos em aberto</p>`;
    }

    container.innerHTML = html;
}

// ==========================================
// NAVEGAÇÃO E ATALHOS RÁPIDOS DO INÍCIO
// ==========================================
window.inicioAbrirNovoAgendamento = async function() {
    if (typeof agendamentosInicializado !== 'undefined') agendamentosInicializado = true;
    if (typeof dataAtualFiltro !== 'undefined') dataAtualFiltro = new Date();
    if (typeof currentAgenTab !== 'undefined' && currentAgenTab === 'orcamentos') currentAgenTab = 'lista';
    if (typeof switchTab === 'function') switchTab('agendamentos', 'AGENDAMENTOS');
    if (typeof openModalAgendamento === 'function') {
        if (typeof idEditAgendamento !== 'undefined') idEditAgendamento = null;
        await openModalAgendamento();
    }
};

window.inicioAbrirNovoOrcamento = async function() {
    if (typeof currentAgenTab !== 'undefined') currentAgenTab = 'orcamentos';
    if (typeof switchTab === 'function') switchTab('agendamentos', 'AGENDAMENTOS');
    if (typeof switchAgenTab === 'function') switchAgenTab('orcamentos');
    if (typeof openModalOrcamento === 'function') {
        await openModalOrcamento();
    }
};

window.inicioAbrirNovoCliente = function() {
    if (typeof switchTab === 'function') switchTab('clientes', 'CLIENTES');
    if (typeof abrirModalNovoCliente === 'function') abrirModalNovoCliente();
};

window.inicioAbrirNovoFinanceiro = function() {
    if (typeof tipoFinanceiroAtual !== 'undefined') tipoFinanceiroAtual = 'receber';
    if (typeof switchTab === 'function') switchTab('financeiro', 'FINANCEIRO');
    if (typeof switchFinTab === 'function') switchFinTab('receber');
    if (typeof openModal === 'function') openModal('modal-financeiro');
};

window.inicioIrParaAgendamentosHoje = function(subAba = 'lista') {
    if (typeof agendamentosInicializado !== 'undefined') agendamentosInicializado = true;
    if (typeof dataAtualFiltro !== 'undefined') dataAtualFiltro = new Date();
    if (typeof filtroCardAtivo !== 'undefined') filtroCardAtivo = null;
    if (typeof currentAgenTab !== 'undefined') currentAgenTab = subAba;
    if (typeof switchTab === 'function') switchTab('agendamentos', 'AGENDAMENTOS');
    if (typeof atualizarVisualCardsFiltro === 'function') atualizarVisualCardsFiltro();
};

window.inicioIrParaOrcamentos = function() {
    if (typeof currentAgenTab !== 'undefined') currentAgenTab = 'orcamentos';
    if (typeof switchTab === 'function') switchTab('agendamentos', 'AGENDAMENTOS');
    if (typeof switchAgenTab === 'function') switchAgenTab('orcamentos');
};

window.inicioIrParaFinanceiro = function(aba = 'receber') {
    if (typeof tipoFinanceiroAtual !== 'undefined') tipoFinanceiroAtual = aba;
    if (typeof switchTab === 'function') switchTab('financeiro', 'FINANCEIRO');
    if (typeof switchFinTab === 'function') switchFinTab(aba);
};

window.inicioIrParaClientes = function() {
    if (typeof switchTab === 'function') switchTab('clientes', 'CLIENTES');
};

window.inicioAbrirAgendamento = async function(id, dataIso, status) {
    if (typeof abrirLancamentoAgendamentoDoCliente === 'function') {
        await abrirLancamentoAgendamentoDoCliente(id, dataIso, status);
    }
};

window.inicioAbrirFinanceiroItem = async function(finId, tipo, baixado) {
    if (typeof abrirLancamentoFinanceiroDoCliente === 'function') {
        await abrirLancamentoFinanceiroDoCliente(finId, tipo, baixado);
    }
};

window.inicioAbrirCliente = async function(clienteId) {
    if (typeof switchTab === 'function') switchTab('clientes', 'CLIENTES');
    if (typeof loadClientes === 'function' && (!clientesEnriquecidosCache || clientesEnriquecidosCache.length === 0)) {
        await loadClientes();
    }
    if (typeof editarCliente === 'function') {
        await editarCliente(clienteId);
    }
};

window.inicioAbrirWhatsappVeiculo = async function(clienteId, veiculoNome) {
    if (typeof loadClientes === 'function' && (!clientesEnriquecidosCache || clientesEnriquecidosCache.length === 0)) {
        await loadClientes();
    }
    if (typeof abrirModalWhatsappCliente === 'function') {
        abrirModalWhatsappCliente(clienteId, veiculoNome);
    }
};
