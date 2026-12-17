// ==========================================
// MÓDULO GERENCIAL — ANÁLISES, GRÁFICOS E RELATÓRIOS
// ==========================================
var gerAbaAtual = 'financeiro'; // 'financeiro' | 'servicos' | 'clientes' | 'operacional' | 'relatorios'
var gerAtalhoPeriodo = 'mes';   // 'mes' | 'mes_anterior' | 'trimestre' | 'ano' | 'tudo' | 'custom'
var gerDataInicio = '';
var gerDataFim = '';
var gerTipoCatGrafico = 'receber';
var loadGerencialSeq = 0;

var gerCache = {
    carregado: false,
    financeiro: [],
    agendamentos: [],
    clientes: [],
    veiculos: [],
    servicos: []
};

var gerMetricasAtuais = null;
var gerCharts = {};

function gerNorm(str) {
    return String(str || '').trim().toLowerCase();
}

function gerFormatISO(d) {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function gerFormatBR(iso) {
    if (!iso || !String(iso).includes('-')) return '-';
    return String(iso).split('-').reverse().join('/');
}

function gerMoeda(val) {
    const num = parseFloat(val || 0);
    const sinal = num < 0 ? '-' : '';
    const abs = Math.abs(num);
    return `${sinal}R$ ${abs.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function gerIsDark() {
    return document.documentElement.classList.contains('dark');
}

function gerCoresTemaGrafico() {
    const dark = gerIsDark();
    return {
        text: dark ? '#cbd5e1' : '#4b5563',
        grid: dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(17, 24, 39, 0.07)',
        tooltipBg: dark ? '#0f172a' : '#111827',
        borderCard: dark ? '#1a1c22' : '#ffffff'
    };
}

function gerDestruirGrafico(chave) {
    if (gerCharts[chave]) {
        try { gerCharts[chave].destroy(); } catch (e) {}
        delete gerCharts[chave];
    }
}

// ==========================================
// PERÍODO E CONTROLE DE ABAS
// ==========================================
function gerCalcularDatasAtalho(atalho) {
    const hoje = new Date();
    const ano = hoje.getFullYear();
    const mes = hoje.getMonth();

    if (atalho === 'mes') {
        return {
            inicio: gerFormatISO(new Date(ano, mes, 1)),
            fim: gerFormatISO(new Date(ano, mes + 1, 0))
        };
    }
    if (atalho === 'mes_anterior') {
        return {
            inicio: gerFormatISO(new Date(ano, mes - 1, 1)),
            fim: gerFormatISO(new Date(ano, mes, 0))
        };
    }
    if (atalho === 'trimestre') {
        return {
            inicio: gerFormatISO(new Date(ano, mes - 2, 1)),
            fim: gerFormatISO(new Date(ano, mes + 1, 0))
        };
    }
    if (atalho === 'ano') {
        return {
            inicio: `${ano}-01-01`,
            fim: `${ano}-12-31`
        };
    }
    // 'tudo'
    return { inicio: '', fim: '' };
}

function gerAtualizarVisualAtalhos() {
    const atalhos = ['mes', 'mes_anterior', 'trimestre', 'ano', 'tudo'];
    atalhos.forEach(k => {
        const btn = document.getElementById(`btn-ger-per-${k}`);
        if (!btn) return;
        if (gerAtalhoPeriodo === k) {
            btn.className = 'px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors bg-blue-600 text-white shadow-sm';
        } else {
            btn.className = 'px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors bg-gray-100 text-gray-600 hover:bg-gray-200';
        }
    });
}

window.selecionarAtalhoPeriodoGerencial = function(atalho) {
    gerAtalhoPeriodo = atalho;
    const { inicio, fim } = gerCalcularDatasAtalho(atalho);
    gerDataInicio = inicio;
    gerDataFim = fim;
    const inpIni = document.getElementById('ger-data-inicio');
    const inpFim = document.getElementById('ger-data-fim');
    if (inpIni) inpIni.value = inicio;
    if (inpFim) inpFim.value = fim;
    gerAtualizarVisualAtalhos();
    recalcularERenderizarGerencial();
};

window.aplicarPeriodoPersonalizadoGerencial = async function() {
    const ini = document.getElementById('ger-data-inicio')?.value || '';
    const fim = document.getElementById('ger-data-fim')?.value || '';
    if (ini && fim && ini > fim) {
        await igbAlert('A data inicial não pode ser maior que a data final.', { titulo: 'Período inválido', tipo: 'warning' });
        return;
    }
    gerAtalhoPeriodo = (!ini && !fim) ? 'tudo' : 'custom';
    gerDataInicio = ini;
    gerDataFim = fim;
    gerAtualizarVisualAtalhos();
    recalcularERenderizarGerencial();
};

window.switchGerTab = function(aba) {
    gerAbaAtual = aba;
    const abas = ['financeiro', 'servicos', 'clientes', 'operacional', 'relatorios'];
    const clsAtivo = 'px-5 py-2 rounded-lg bg-blue-600 text-white text-[11px] font-bold tracking-wider transition-colors shadow-sm whitespace-nowrap flex items-center gap-1.5';
    const clsInativo = 'px-5 py-2 rounded-lg bg-gray-200 text-gray-600 hover:bg-gray-300 text-[11px] font-bold tracking-wider transition-colors shadow-sm whitespace-nowrap flex items-center gap-1.5';

    abas.forEach(k => {
        const btn = document.getElementById(`tab-ger-${k}`);
        const panel = document.getElementById(`ger-panel-${k}`);
        if (btn) btn.className = (k === aba) ? clsAtivo : clsInativo;
        if (panel) {
            if (k === aba) panel.classList.remove('hidden');
            else panel.classList.add('hidden');
        }
    });

    renderizarAbaAtivaGerencial();
};

window.mudarTipoCatGerencial = function(tipo) {
    gerTipoCatGrafico = tipo;
    const btnRec = document.getElementById('btn-ger-cat-rec');
    const btnPag = document.getElementById('btn-ger-cat-pag');
    if (btnRec && btnPag) {
        if (tipo === 'receber') {
            btnRec.className = 'px-2.5 py-1 rounded-md bg-green-600 text-white transition-colors';
            btnPag.className = 'px-2.5 py-1 rounded-md text-gray-600 transition-colors';
        } else {
            btnRec.className = 'px-2.5 py-1 rounded-md text-gray-600 transition-colors';
            btnPag.className = 'px-2.5 py-1 rounded-md bg-red-600 text-white transition-colors';
        }
    }
    if (gerMetricasAtuais) renderizarGraficoCategoriasGerencial(gerMetricasAtuais);
};

window.atualizarTemaGraficosGerencial = function() {
    const viewGer = document.getElementById('view-gerencial');
    if (!viewGer || viewGer.classList.contains('hidden') || !gerMetricasAtuais) return;
    renderizarAbaAtivaGerencial();
};

// ==========================================
// CARREGAMENTO DE DADOS DO SUPABASE
// ==========================================
async function loadGerencial(forcarReload = true) {
    if (typeof supabaseClient === 'undefined' || !supabaseClient) return;

    // Inicializa período padrão (Este Mês) na primeira abertura
    if (!gerCache.carregado && !gerDataInicio && !gerDataFim && gerAtalhoPeriodo === 'mes') {
        const { inicio, fim } = gerCalcularDatasAtalho('mes');
        gerDataInicio = inicio;
        gerDataFim = fim;
        const inpIni = document.getElementById('ger-data-inicio');
        const inpFim = document.getElementById('ger-data-fim');
        if (inpIni) inpIni.value = inicio;
        if (inpFim) inpFim.value = fim;
        gerAtualizarVisualAtalhos();
    }

    if (!forcarReload && gerCache.carregado) {
        recalcularERenderizarGerencial();
        return;
    }

    const seq = ++loadGerencialSeq;
    const icon = document.getElementById('ger-icon-refresh');
    if (icon) icon.classList.add('animate-spin');

    try {
        const [
            { data: financeiro, error: eFin },
            { data: agendamentos, error: eAg },
            { data: clientes, error: eCli },
            { data: veiculos, error: eVei },
            { data: servicos, error: eSrv }
        ] = await Promise.all([
            supabaseClient.from('financeiro').select('*').eq('apagado', 'N'),
            supabaseClient.from('agendamentos').select('*').eq('apagado', 'N'),
            supabaseClient.from('clientes').select('*').eq('apagado', 'N'),
            supabaseClient.from('veiculos').select('*').eq('apagado', 'N'),
            supabaseClient.from('servicos').select('*').eq('apagado', 'N')
        ]);

        if (seq !== loadGerencialSeq) return;
        if (eFin) console.error('Gerencial erro financeiro:', eFin);
        if (eAg) console.error('Gerencial erro agendamentos:', eAg);
        if (eCli) console.error('Gerencial erro clientes:', eCli);
        if (eVei) console.error('Gerencial erro veiculos:', eVei);
        if (eSrv) console.error('Gerencial erro servicos:', eSrv);

        gerCache = {
            carregado: true,
            financeiro: financeiro || [],
            agendamentos: agendamentos || [],
            clientes: clientes || [],
            veiculos: veiculos || [],
            servicos: servicos || []
        };

        recalcularERenderizarGerencial();
    } catch (err) {
        console.error('Erro ao carregar Gerencial:', err);
    } finally {
        if (icon && seq === loadGerencialSeq) icon.classList.remove('animate-spin');
    }
}

// ==========================================
// CÁLCULO DE TODAS AS MÉTRICAS DO PERÍODO
// ==========================================
function gerDataNoPeriodo(iso) {
    if (!gerDataInicio && !gerDataFim) return true;
    if (!iso) return false;
    if (gerDataInicio && iso < gerDataInicio) return false;
    if (gerDataFim && iso > gerDataFim) return false;
    return true;
}

function gerLabelPeriodoAtual() {
    if (!gerDataInicio && !gerDataFim) return 'Todo o Período';
    if (gerDataInicio && gerDataFim) return `${gerFormatBR(gerDataInicio)} até ${gerFormatBR(gerDataFim)}`;
    if (gerDataInicio) return `A partir de ${gerFormatBR(gerDataInicio)}`;
    return `Até ${gerFormatBR(gerDataFim)}`;
}

function calcularMetricasGerencial() {
    const finPeriodo = gerCache.financeiro.filter(f => gerDataNoPeriodo(f.vencimento));
    const agPeriodo = gerCache.agendamentos.filter(a => gerDataNoPeriodo(a.data_agendamento));

    // --- 1. FINANCEIRO / DRE ---
    let recRealizado = 0, recAberto = 0, recTotal = 0;
    let pagRealizado = 0, pagAberto = 0, pagTotal = 0;

    const porFormaRec = {};
    const porCatRec = {};
    const porCatPag = {};

    // Decide agrupamento diário (<= 45 dias) vs mensal (> 45 dias ou Tudo)
    let modoFluxo = 'mes';
    if (gerDataInicio && gerDataFim) {
        const d1 = new Date(gerDataInicio + 'T00:00:00');
        const d2 = new Date(gerDataFim + 'T00:00:00');
        const diffDias = Math.round((d2 - d1) / 86400000);
        if (diffDias >= 0 && diffDias <= 45) modoFluxo = 'dia';
    }

    const fluxoMapa = {};
    finPeriodo.forEach(f => {
        const vt = parseFloat(f.valor_total || 0);
        const vp = parseFloat(f.valor_pago || 0);
        const isPagoOuBaixado = f.baixado === 'S' || f.status === 'Pago';
        const realizado = isPagoOuBaixado ? (vp > 0 ? vp : vt) : vp;
        const aberto = isPagoOuBaixado ? 0 : Math.max(0, vt - vp);
        const cat = f.categoria || 'Avulso';
        const forma = f.forma_pagamento || 'Não informada';

        const chaveTempo = f.vencimento
            ? (modoFluxo === 'dia' ? f.vencimento : f.vencimento.substring(0, 7))
            : 'Sem data';
        if (!fluxoMapa[chaveTempo]) fluxoMapa[chaveTempo] = { rec: 0, pag: 0 };

        if (f.tipo === 'pagar') {
            pagRealizado += realizado;
            pagAberto += aberto;
            pagTotal += vt;
            porCatPag[cat] = (porCatPag[cat] || 0) + vt;
            fluxoMapa[chaveTempo].pag += realizado;
        } else {
            recRealizado += realizado;
            recAberto += aberto;
            recTotal += vt;
            porFormaRec[forma] = (porFormaRec[forma] || 0) + (realizado > 0 ? realizado : vt);
            porCatRec[cat] = (porCatRec[cat] || 0) + vt;
            fluxoMapa[chaveTempo].rec += realizado;
        }
    });

    const saldoRealizado = recRealizado - pagRealizado;
    const saldoProjetado = recTotal - pagTotal;
    const margemRealizada = recRealizado > 0 ? (saldoRealizado / recRealizado) * 100 : 0;

    // --- 2. SERVIÇOS & CATEGORIAS DE VEÍCULOS ---
    const agReais = agPeriodo.filter(a => a.status !== 'Orçamento' && a.status !== 'Orçamento Recusado');
    const agFinalizados = agReais.filter(a => a.status === 'Finalizado');
    const agOrcamentos = agPeriodo.filter(a => a.status === 'Orçamento');
    const agCancelados = agReais.filter(a => a.status === 'Cancelado');
    const agAtivos = agReais.filter(a => a.status !== 'Cancelado');

    const totalFatFinalizados = agFinalizados.reduce((acc, a) => acc + parseFloat(a.valor_total || 0), 0);
    const ticketMedio = agFinalizados.length > 0 ? totalFatFinalizados / agFinalizados.length : 0;

    // Mapa auxiliar veículo -> categoria
    const catPorVei = {};
    gerCache.veiculos.forEach(v => {
        const k = `${gerNorm(v.cliente_nome)}|||${gerNorm(v.nome)}`;
        const cat = v.categoria === 'Outros' ? 'Geral' : (v.categoria || 'Geral');
        catPorVei[k] = cat;
        if (!catPorVei[`*|||${gerNorm(v.nome)}`]) catPorVei[`*|||${gerNorm(v.nome)}`] = cat;
    });

    // Mapa auxiliar preço catálogo serviço -> preco
    const precoSrvPorCat = {};
    gerCache.servicos.forEach(s => {
        const cat = s.categoria === 'Outros' ? 'Geral' : (s.categoria || 'Geral');
        precoSrvPorCat[`${gerNorm(cat)}|||${gerNorm(s.nome)}`] = parseFloat(s.preco || 0);
        if (!precoSrvPorCat[`*|||${gerNorm(s.nome)}`]) precoSrvPorCat[`*|||${gerNorm(s.nome)}`] = parseFloat(s.preco || 0);
    });

    const servicosRankingMap = {};
    const fatPorCatVeiculo = {};

    agFinalizados.forEach(ag => {
        const valorAg = parseFloat(ag.valor_total || 0);
        const catVei = catPorVei[`${gerNorm(ag.cliente_nome)}|||${gerNorm(ag.veiculo)}`]
            || catPorVei[`*|||${gerNorm(ag.veiculo)}`]
            || 'Não categorizado';
        fatPorCatVeiculo[catVei] = (fatPorCatVeiculo[catVei] || 0) + valorAg;

        const listaSrvs = String(ag.servicos || '')
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);

        if (listaSrvs.length > 0) {
            // Estima receita proporcional de cada serviço no agendamento
            const pesos = listaSrvs.map(nome => {
                const p = precoSrvPorCat[`${gerNorm(catVei)}|||${gerNorm(nome)}`] || precoSrvPorCat[`*|||${gerNorm(nome)}`] || 0;
                return p > 0 ? p : 1;
            });
            const somaPesos = pesos.reduce((a, b) => a + b, 0) || listaSrvs.length;

            listaSrvs.forEach((nome, idx) => {
                const chave = gerNorm(nome);
                if (!servicosRankingMap[chave]) {
                    servicosRankingMap[chave] = { nome, qtd: 0, receita: 0 };
                }
                servicosRankingMap[chave].qtd += 1;
                servicosRankingMap[chave].receita += valorAg * (pesos[idx] / somaPesos);
            });
        } else if (ag.descricao && ag.descricao.trim()) {
            const nome = ag.descricao.trim();
            const chave = gerNorm(nome);
            if (!servicosRankingMap[chave]) {
                servicosRankingMap[chave] = { nome, qtd: 0, receita: 0 };
            }
            servicosRankingMap[chave].qtd += 1;
            servicosRankingMap[chave].receita += valorAg;
        }
    });

    const rankingServicos = Object.values(servicosRankingMap)
        .sort((a, b) => (b.qtd - a.qtd) || (b.receita - a.receita));

    // --- 3. CLIENTES & RETENÇÃO ---
    const cliPeriodoMap = {};
    const idPorNomeCli = {};
    gerCache.clientes.forEach(c => { idPorNomeCli[gerNorm(c.nome)] = c.id; });

    agFinalizados.forEach(ag => {
        const k = gerNorm(ag.cliente_nome);
        if (!k) return;
        if (!cliPeriodoMap[k]) {
            cliPeriodoMap[k] = {
                id: idPorNomeCli[k] || null,
                nome: ag.cliente_nome,
                qtd: 0,
                total: 0,
                ultimaData: ag.data_agendamento || ''
            };
        }
        cliPeriodoMap[k].qtd += 1;
        cliPeriodoMap[k].total += parseFloat(ag.valor_total || 0);
        if (ag.data_agendamento && ag.data_agendamento > cliPeriodoMap[k].ultimaData) {
            cliPeriodoMap[k].ultimaData = ag.data_agendamento;
        }
    });

    const listaCliPeriodo = Object.values(cliPeriodoMap).sort((a, b) => b.total - a.total);
    const cliRecorrentesPeriodo = listaCliPeriodo.filter(c => c.qtd >= 2).length;

    // Retenção atual da base inteira (por veículo)
    const todosFinalizados = gerCache.agendamentos
        .filter(a => a.status === 'Finalizado' && a.data_agendamento)
        .sort((a, b) => String(b.data_agendamento).localeCompare(String(a.data_agendamento)));

    const ultVeiGlobal = {};
    const ultCliGlobal = {};
    todosFinalizados.forEach(ag => {
        const kCli = gerNorm(ag.cliente_nome);
        if (!kCli) return;
        if (!ultCliGlobal[kCli]) ultCliGlobal[kCli] = ag;
        const kVei = gerNorm(ag.veiculo);
        if (kVei && !ultVeiGlobal[`${kCli}|||${kVei}`]) {
            ultVeiGlobal[`${kCli}|||${kVei}`] = ag;
        }
    });

    const retencaoFaixas = { em_dia: 0, '15': 0, '30': 0, '45': 0, '60': 0, sem_servicos: 0 };
    const agora = new Date();
    const hojeZero = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    const calcDias = (iso) => {
        if (!iso || !String(iso).includes('-')) return null;
        const p = String(iso).split('-').map(Number);
        if (p.length !== 3 || p.some(isNaN)) return null;
        return Math.max(0, Math.floor((hojeZero - new Date(p[0], p[1] - 1, p[2])) / 86400000));
    };

    gerCache.veiculos.forEach(v => {
        const k = `${gerNorm(v.cliente_nome)}|||${gerNorm(v.nome)}`;
        const ult = ultVeiGlobal[k];
        const dias = calcDias(ult ? ult.data_agendamento : v.ultimo_data);
        const rec = typeof classificarRecencia === 'function' ? classificarRecencia(dias) : { faixa: 'sem_servicos' };
        retencaoFaixas[rec.faixa] = (retencaoFaixas[rec.faixa] || 0) + 1;
    });

    // --- 4. OPERACIONAL ---
    const taxaConclusao = agReais.length > 0 ? (agFinalizados.length / agReais.length) * 100 : 0;
    const taxaCancelamento = agReais.length > 0 ? (agCancelados.length / agReais.length) * 100 : 0;
    const totalValorOrcamentos = agOrcamentos.reduce((acc, a) => acc + parseFloat(a.valor_total || 0), 0);

    const diasComServicoSet = new Set(agFinalizados.map(a => a.data_agendamento).filter(Boolean));
    const mediaPorDiaAtendido = diasComServicoSet.size > 0 ? totalFatFinalizados / diasComServicoSet.size : 0;

    const demandaDiaSemana = [0, 0, 0, 0, 0, 0, 0]; // Dom..Sab
    const demandaHorarios = {};
    for (let h = 7; h <= 20; h++) demandaHorarios[`${String(h).padStart(2, '0')}h`] = 0;

    agAtivos.forEach(ag => {
        if (ag.data_agendamento && String(ag.data_agendamento).includes('-')) {
            const p = String(ag.data_agendamento).split('-').map(Number);
            if (p.length === 3 && !p.some(isNaN)) {
                const ds = new Date(p[0], p[1] - 1, p[2]).getDay();
                demandaDiaSemana[ds]++;
            }
        }
        if (ag.horario) {
            const h = parseInt(String(ag.horario).split(':')[0], 10);
            if (!isNaN(h) && h >= 7 && h <= 20) {
                const lbl = `${String(h).padStart(2, '0')}h`;
                demandaHorarios[lbl] = (demandaHorarios[lbl] || 0) + 1;
            }
        }
    });

    const contagemStatus = {
        Finalizado: agFinalizados.length,
        Agendado: agReais.filter(a => !a.status || a.status === 'Agendado').length,
        'Em Andamento': agReais.filter(a => a.status === 'Em Andamento').length,
        Cancelado: agCancelados.length,
        'Orçamento': agOrcamentos.length
    };

    return {
        periodoLabel: gerLabelPeriodoAtual(),
        finPeriodo,
        agPeriodo,
        modoFluxo,
        fluxoMapa,
        recRealizado,
        recAberto,
        recTotal,
        pagRealizado,
        pagAberto,
        pagTotal,
        saldoRealizado,
        saldoProjetado,
        margemRealizada,
        porFormaRec,
        porCatRec,
        porCatPag,
        agReais,
        agFinalizados,
        agOrcamentos,
        agCancelados,
        totalFatFinalizados,
        ticketMedio,
        rankingServicos,
        fatPorCatVeiculo,
        listaCliPeriodo,
        cliRecorrentesPeriodo,
        retencaoFaixas,
        taxaConclusao,
        taxaCancelamento,
        totalValorOrcamentos,
        diasComServico: diasComServicoSet.size,
        mediaPorDiaAtendido,
        demandaDiaSemana,
        demandaHorarios,
        contagemStatus
    };
}

// ==========================================
// RENDERIZAÇÃO DOS KPIs E ABAS
// ==========================================
function recalcularERenderizarGerencial() {
    gerMetricasAtuais = calcularMetricasGerencial();
    renderizarKPIsGerencial(gerMetricasAtuais);
    renderizarAbaAtivaGerencial();
}

function renderizarKPIsGerencial(m) {
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };

    const elSaldo = document.getElementById('ger-kpi-saldo-realizado');
    if (elSaldo) {
        elSaldo.innerText = gerMoeda(m.saldoRealizado);
        elSaldo.className = `text-2xl font-bold leading-tight mt-0.5 ${m.saldoRealizado < 0 ? 'text-red-600' : 'text-gray-900'}`;
    }
    setTxt('ger-kpi-saldo-sub', `Projetado: ${gerMoeda(m.saldoProjetado)} • Margem: ${m.margemRealizada.toFixed(1)}%`);

    setTxt('ger-kpi-rec-realizado', gerMoeda(m.recRealizado));
    setTxt('ger-kpi-rec-sub', `Em aberto: ${gerMoeda(m.recAberto)} • Total: ${gerMoeda(m.recTotal)}`);

    setTxt('ger-kpi-pag-realizado', gerMoeda(m.pagRealizado));
    setTxt('ger-kpi-pag-sub', `Em aberto: ${gerMoeda(m.pagAberto)} • Total: ${gerMoeda(m.pagTotal)}`);

    setTxt('ger-kpi-ticket', gerMoeda(m.ticketMedio));
    setTxt('ger-kpi-ticket-sub', `${m.agFinalizados.length} finalizado${m.agFinalizados.length === 1 ? '' : 's'} • ${m.listaCliPeriodo.length} cliente${m.listaCliPeriodo.length === 1 ? '' : 's'}`);

    setTxt('ger-rel-periodo-label', `Período selecionado: ${m.periodoLabel}`);
}

function renderizarAbaAtivaGerencial() {
    if (!gerMetricasAtuais) return;
    if (gerAbaAtual === 'financeiro') {
        renderizarAbaFinanceiroGerencial(gerMetricasAtuais);
    } else if (gerAbaAtual === 'servicos') {
        renderizarAbaServicosGerencial(gerMetricasAtuais);
    } else if (gerAbaAtual === 'clientes') {
        renderizarAbaClientesGerencial(gerMetricasAtuais);
    } else if (gerAbaAtual === 'operacional') {
        renderizarAbaOperacionalGerencial(gerMetricasAtuais);
    }
}

// --- ABA 1: FINANCEIRO / DRE ---
function renderizarAbaFinanceiroGerencial(m) {
    // DRE Resumida
    const dreBox = document.getElementById('ger-dre-resumo');
    if (dreBox) {
        const corSaldoReal = m.saldoRealizado >= 0 ? 'text-green-600' : 'text-red-600';
        const corSaldoProj = m.saldoProjetado >= 0 ? 'text-blue-600' : 'text-red-600';
        dreBox.innerHTML = `
            <div class="flex items-center justify-between py-2 border-b border-gray-100">
                <span class="text-gray-600 font-medium">(+) Recebimentos Realizados</span>
                <span class="font-bold text-green-600">${gerMoeda(m.recRealizado)}</span>
            </div>
            <div class="flex items-center justify-between py-2 border-b border-gray-100">
                <span class="text-gray-500">(+) Recebimentos em Aberto</span>
                <span class="font-semibold text-gray-700">${gerMoeda(m.recAberto)}</span>
            </div>
            <div class="flex items-center justify-between py-2 border-b border-gray-100">
                <span class="text-gray-600 font-medium">(-) Pagamentos Realizados</span>
                <span class="font-bold text-red-600">${gerMoeda(m.pagRealizado)}</span>
            </div>
            <div class="flex items-center justify-between py-2 border-b border-gray-100">
                <span class="text-gray-500">(-) Pagamentos em Aberto</span>
                <span class="font-semibold text-gray-700">${gerMoeda(m.pagAberto)}</span>
            </div>
            <div class="flex items-center justify-between p-3 rounded-xl bg-gray-50 border border-gray-200 mt-2">
                <span class="font-bold text-gray-800 uppercase text-[11px]">(=) Saldo Realizado (Caixa)</span>
                <span class="text-base font-bold ${corSaldoReal}">${gerMoeda(m.saldoRealizado)}</span>
            </div>
            <div class="flex items-center justify-between p-3 rounded-xl bg-blue-50 border border-blue-100">
                <div>
                    <span class="block font-bold text-gray-800 uppercase text-[11px]">(=) Saldo Projetado Total</span>
                    <span class="block text-[10px] text-gray-500">Incluindo contas a receber/pagar em aberto</span>
                </div>
                <span class="text-base font-bold ${corSaldoProj}">${gerMoeda(m.saldoProjetado)}</span>
            </div>
            <div class="flex items-center justify-between pt-1 text-[11px]">
                <span class="text-gray-500">Margem Líquida (Caixa)</span>
                <span class="font-bold ${corSaldoReal}">${m.margemRealizada.toFixed(1)}%</span>
            </div>
        `;
    }

    if (typeof Chart === 'undefined') return;
    const tema = gerCoresTemaGrafico();

    // Gráfico 1: Evolução Financeira
    const chavesOrdenadas = Object.keys(m.fluxoMapa).filter(k => k !== 'Sem data').sort();
    const mesesNomes = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const labelsFluxo = chavesOrdenadas.map(k => {
        if (m.modoFluxo === 'dia') {
            const p = k.split('-');
            return `${p[2]}/${p[1]}`;
        }
        const p = k.split('-');
        return `${mesesNomes[parseInt(p[1], 10) - 1] || p[1]}/${p[0].slice(2)}`;
    });

    const dadosRec = chavesOrdenadas.map(k => Number(m.fluxoMapa[k].rec.toFixed(2)));
    const dadosPag = chavesOrdenadas.map(k => Number(m.fluxoMapa[k].pag.toFixed(2)));
    const dadosSaldo = chavesOrdenadas.map(k => Number((m.fluxoMapa[k].rec - m.fluxoMapa[k].pag).toFixed(2)));

    const elSubFluxo = document.getElementById('ger-fluxo-subtitulo');
    if (elSubFluxo) {
        elSubFluxo.innerText = m.modoFluxo === 'dia'
            ? `Visão diária (${m.periodoLabel})`
            : `Visão mensal (${m.periodoLabel})`;
    }

    gerDestruirGrafico('fluxo');
    const ctxFluxo = document.getElementById('chart-ger-fluxo');
    if (ctxFluxo) {
        gerCharts.fluxo = new Chart(ctxFluxo, {
            type: 'bar',
            data: {
                labels: labelsFluxo.length > 0 ? labelsFluxo : ['Sem dados'],
                datasets: [
                    {
                        label: 'Recebimentos',
                        data: dadosRec.length > 0 ? dadosRec : [0],
                        backgroundColor: 'rgba(34, 197, 94, 0.80)',
                        borderRadius: 6,
                        order: 2
                    },
                    {
                        label: 'Pagamentos',
                        data: dadosPag.length > 0 ? dadosPag : [0],
                        backgroundColor: 'rgba(239, 68, 68, 0.80)',
                        borderRadius: 6,
                        order: 3
                    },
                    {
                        type: 'line',
                        label: 'Saldo Líquido',
                        data: dadosSaldo.length > 0 ? dadosSaldo : [0],
                        borderColor: '#3b82f6',
                        backgroundColor: 'rgba(59, 130, 246, 0.15)',
                        borderWidth: 2.5,
                        pointRadius: 3.5,
                        tension: 0.3,
                        order: 1
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                interaction: { mode: 'index', intersect: false },
                plugins: {
                    legend: { labels: { color: tema.text, font: { size: 11, weight: 'bold' } } },
                    tooltip: {
                        backgroundColor: tema.tooltipBg,
                        callbacks: {
                            label: (ctx) => `${ctx.dataset.label}: ${gerMoeda(ctx.parsed.y)}`
                        }
                    }
                },
                scales: {
                    x: { ticks: { color: tema.text, font: { size: 10 } }, grid: { display: false } },
                    y: {
                        ticks: {
                            color: tema.text,
                            font: { size: 10 },
                            callback: (v) => 'R$ ' + Number(v).toLocaleString('pt-BR')
                        },
                        grid: { color: tema.grid }
                    }
                }
            }
        });
    }

    // Gráfico 2: Formas de Pagamento
    const formasEntries = Object.entries(m.porFormaRec).sort((a, b) => b[1] - a[1]);
    gerDestruirGrafico('formas');
    const ctxFormas = document.getElementById('chart-ger-formas');
    if (ctxFormas) {
        gerCharts.formas = new Chart(ctxFormas, {
            type: 'doughnut',
            data: {
                labels: formasEntries.length > 0 ? formasEntries.map(e => e[0]) : ['Sem dados'],
                datasets: [{
                    data: formasEntries.length > 0 ? formasEntries.map(e => Number(e[1].toFixed(2))) : [1],
                    backgroundColor: formasEntries.length > 0
                        ? ['#22c55e', '#3b82f6', '#a855f7', '#f59e0b', '#ef4444', '#06b6d4']
                        : ['#9ca3af'],
                    borderColor: tema.borderCard,
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '62%',
                plugins: {
                    legend: { position: 'right', labels: { color: tema.text, font: { size: 11 }, boxWidth: 12 } },
                    tooltip: {
                        backgroundColor: tema.tooltipBg,
                        callbacks: {
                            label: (ctx) => formasEntries.length > 0 ? `${ctx.label}: ${gerMoeda(ctx.parsed)}` : 'Sem lançamentos no período'
                        }
                    }
                }
            }
        });
    }

    renderizarGraficoCategoriasGerencial(m);
}

function renderizarGraficoCategoriasGerencial(m) {
    if (typeof Chart === 'undefined') return;
    const tema = gerCoresTemaGrafico();
    const fonte = gerTipoCatGrafico === 'pagar' ? m.porCatPag : m.porCatRec;
    const entries = Object.entries(fonte).sort((a, b) => b[1] - a[1]);

    gerDestruirGrafico('categorias');
    const ctxCat = document.getElementById('chart-ger-categorias');
    if (ctxCat) {
        gerCharts.categorias = new Chart(ctxCat, {
            type: 'doughnut',
            data: {
                labels: entries.length > 0 ? entries.map(e => e[0]) : ['Sem dados'],
                datasets: [{
                    data: entries.length > 0 ? entries.map(e => Number(e[1].toFixed(2))) : [1],
                    backgroundColor: entries.length > 0
                        ? ['#6185eb', '#10b981', '#f97316', '#a855f7', '#eab308', '#ec4899']
                        : ['#9ca3af'],
                    borderColor: tema.borderCard,
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '62%',
                plugins: {
                    legend: { position: 'right', labels: { color: tema.text, font: { size: 11 }, boxWidth: 12 } },
                    tooltip: {
                        backgroundColor: tema.tooltipBg,
                        callbacks: {
                            label: (ctx) => entries.length > 0 ? `${ctx.label}: ${gerMoeda(ctx.parsed)}` : 'Sem lançamentos no período'
                        }
                    }
                }
            }
        });
    }
}

// --- ABA 2: SERVIÇOS & VEÍCULOS ---
function renderizarAbaServicosGerencial(m) {
    const listaBox = document.getElementById('ger-ranking-servicos-lista');
    if (listaBox) {
        if (m.rankingServicos.length === 0) {
            listaBox.innerHTML = `<p class="text-xs text-gray-400 text-center py-6">Nenhum serviço finalizado encontrado neste período.</p>`;
        } else {
            const totalExec = m.rankingServicos.reduce((a, b) => a + b.qtd, 0) || 1;
            listaBox.innerHTML = m.rankingServicos.slice(0, 15).map((s, idx) => {
                const pct = ((s.qtd / totalExec) * 100).toFixed(1);
                return `
                    <div class="flex items-center justify-between gap-3 p-3 rounded-xl bg-gray-50 border border-gray-100">
                        <div class="flex items-center gap-3 min-w-0 flex-1">
                            <span class="w-7 h-7 rounded-lg ${idx < 3 ? 'bg-blue-600 text-white' : 'bg-gray-200 text-gray-700'} text-xs font-bold flex items-center justify-center shrink-0">${idx + 1}º</span>
                            <div class="min-w-0 flex-1">
                                <p class="text-xs sm:text-sm font-bold text-gray-900 truncate">${escapeHtml(s.nome)}</p>
                                <div class="w-full bg-gray-200 rounded-full h-1.5 mt-1 overflow-hidden">
                                    <div class="bg-blue-500 h-1.5 rounded-full" style="width: ${Math.min(100, Number(pct))}%"></div>
                                </div>
                            </div>
                        </div>
                        <div class="text-right shrink-0">
                            <span class="block text-xs sm:text-sm font-bold text-green-600">${gerMoeda(s.receita)}</span>
                            <span class="block text-[10px] text-gray-500 font-bold">${s.qtd}x (${pct}%)</span>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }

    if (typeof Chart === 'undefined') return;
    const tema = gerCoresTemaGrafico();

    // Top 8 Serviços (Barras Horizontais)
    const top8 = m.rankingServicos.slice(0, 8);
    gerDestruirGrafico('servicos');
    const ctxSrv = document.getElementById('chart-ger-servicos');
    if (ctxSrv) {
        gerCharts.servicos = new Chart(ctxSrv, {
            type: 'bar',
            data: {
                labels: top8.length > 0 ? top8.map(s => s.nome.length > 26 ? s.nome.slice(0, 26) + '…' : s.nome) : ['Sem dados'],
                datasets: [{
                    label: 'Execuções',
                    data: top8.length > 0 ? top8.map(s => s.qtd) : [0],
                    backgroundColor: 'rgba(59, 130, 246, 0.85)',
                    borderRadius: 6
                }]
            },
            options: {
                indexAxis: 'y',
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        backgroundColor: tema.tooltipBg,
                        callbacks: {
                            label: (ctx) => {
                                const srv = top8[ctx.dataIndex];
                                return srv ? `${srv.qtd}x • Receita est.: ${gerMoeda(srv.receita)}` : '0';
                            }
                        }
                    }
                },
                scales: {
                    x: { ticks: { color: tema.text, stepSize: 1, font: { size: 10 } }, grid: { color: tema.grid } },
                    y: { ticks: { color: tema.text, font: { size: 11, weight: 'bold' } }, grid: { display: false } }
                }
            }
        });
    }

    // Faturamento por Categoria de Veículo
    const catVeiEntries = Object.entries(m.fatPorCatVeiculo).sort((a, b) => b[1] - a[1]);
    gerDestruirGrafico('catVeiculos');
    const ctxCatVei = document.getElementById('chart-ger-cat-veiculos');
    if (ctxCatVei) {
        gerCharts.catVeiculos = new Chart(ctxCatVei, {
            type: 'doughnut',
            data: {
                labels: catVeiEntries.length > 0 ? catVeiEntries.map(e => e[0]) : ['Sem dados'],
                datasets: [{
                    data: catVeiEntries.length > 0 ? catVeiEntries.map(e => Number(e[1].toFixed(2))) : [1],
                    backgroundColor: catVeiEntries.length > 0
                        ? ['#3b82f6', '#22c55e', '#f97316', '#a855f7', '#eab308', '#ef4444', '#06b6d4']
                        : ['#9ca3af'],
                    borderColor: tema.borderCard,
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '58%',
                plugins: {
                    legend: { position: 'bottom', labels: { color: tema.text, font: { size: 10 }, boxWidth: 11 } },
                    tooltip: {
                        backgroundColor: tema.tooltipBg,
                        callbacks: {
                            label: (ctx) => catVeiEntries.length > 0 ? `${ctx.label}: ${gerMoeda(ctx.parsed)}` : 'Sem dados'
                        }
                    }
                }
            }
        });
    }
}

// --- ABA 3: CLIENTES & RETENÇÃO ---
function renderizarAbaClientesGerencial(m) {
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };

    const totalCliPer = m.listaCliPeriodo.length;
    const pctRec = totalCliPer > 0 ? ((m.cliRecorrentesPeriodo / totalCliPer) * 100).toFixed(0) : 0;
    const carrosEmDia = (m.retencaoFaixas.em_dia || 0) + (m.retencaoFaixas['15'] || 0);
    const carrosAlerta = (m.retencaoFaixas['30'] || 0) + (m.retencaoFaixas['45'] || 0) + (m.retencaoFaixas['60'] || 0);

    setTxt('ger-cli-atendidos', totalCliPer);
    setTxt('ger-cli-recorrentes', m.cliRecorrentesPeriodo);
    setTxt('ger-cli-recorrentes-pct', `${pctRec}% com 2+ serviços no período`);
    setTxt('ger-cli-em-dia', carrosEmDia);
    setTxt('ger-cli-alerta', carrosAlerta);

    // Top 10 Clientes VIP
    const topBox = document.getElementById('ger-top-clientes-lista');
    if (topBox) {
        if (m.listaCliPeriodo.length === 0) {
            topBox.innerHTML = `<p class="text-xs text-gray-400 text-center py-8">Nenhum cliente com serviço finalizado neste período.</p>`;
        } else {
            topBox.innerHTML = m.listaCliPeriodo.slice(0, 10).map((cli, idx) => {
                const ticketCli = cli.qtd > 0 ? cli.total / cli.qtd : 0;
                const clickAttr = cli.id ? `onclick="inicioAbrirCliente('${escapeJsAttr(cli.id)}')" class="cli-lancamento-card flex items-center justify-between gap-3 p-3 bg-white border border-gray-100 rounded-xl shadow-sm cursor-pointer transition-all group"` : 'class="flex items-center justify-between gap-3 p-3 bg-white border border-gray-100 rounded-xl shadow-sm"';
                return `
                    <div ${clickAttr}>
                        <div class="flex items-center gap-2.5 min-w-0 flex-1">
                            <span class="w-7 h-7 rounded-lg ${idx === 0 ? 'bg-yellow-400 text-gray-900' : (idx < 3 ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600')} text-xs font-bold flex items-center justify-center shrink-0">${idx + 1}º</span>
                            <div class="min-w-0 flex-1">
                                <p class="text-xs sm:text-sm font-bold text-gray-900 group-hover:text-blue-600 transition-colors truncate">${escapeHtml(cli.nome)}</p>
                                <p class="text-[10px] text-gray-500">${cli.qtd} ${cli.qtd === 1 ? 'serviço' : 'serviços'} • Ticket médio ${gerMoeda(ticketCli)} • Últ. ${escapeHtml(gerFormatBR(cli.ultimaData))}</p>
                            </div>
                        </div>
                        <span class="text-xs sm:text-sm font-bold text-green-600 shrink-0">${gerMoeda(cli.total)}</span>
                    </div>
                `;
            }).join('');
        }
    }

    if (typeof Chart === 'undefined') return;
    const tema = gerCoresTemaGrafico();

    gerDestruirGrafico('retencao');
    const ctxRet = document.getElementById('chart-ger-retencao');
    if (ctxRet) {
        gerCharts.retencao = new Chart(ctxRet, {
            type: 'bar',
            data: {
                labels: ['Em Dia', '+15d', '+30d', '+45d', '+60d', 'Sem lav.'],
                datasets: [{
                    label: 'Veículos',
                    data: [
                        m.retencaoFaixas.em_dia || 0,
                        m.retencaoFaixas['15'] || 0,
                        m.retencaoFaixas['30'] || 0,
                        m.retencaoFaixas['45'] || 0,
                        m.retencaoFaixas['60'] || 0,
                        m.retencaoFaixas.sem_servicos || 0
                    ],
                    backgroundColor: ['#4ade80', '#0284c7', '#c0ca33', '#f97316', '#ef4444', '#9ca3af'],
                    borderRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { ticks: { color: tema.text, font: { size: 10, weight: 'bold' } }, grid: { display: false } },
                    y: { ticks: { color: tema.text, stepSize: 1, font: { size: 10 } }, grid: { color: tema.grid } }
                }
            }
        });
    }
}

// --- ABA 4: OPERACIONAL ---
function renderizarAbaOperacionalGerencial(m) {
    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };

    setTxt('ger-op-conclusao', `${m.taxaConclusao.toFixed(1)}%`);
    setTxt('ger-op-conclusao-sub', `${m.agFinalizados.length} de ${m.agReais.length} agendamentos`);

    setTxt('ger-op-cancelamento', `${m.taxaCancelamento.toFixed(1)}%`);
    setTxt('ger-op-cancelamento-sub', `${m.agCancelados.length} cancelado${m.agCancelados.length === 1 ? '' : 's'}`);

    setTxt('ger-op-orcamentos', m.agOrcamentos.length);
    setTxt('ger-op-orcamentos-val', `Total: ${gerMoeda(m.totalValorOrcamentos)}`);

    setTxt('ger-op-media-dia', gerMoeda(m.mediaPorDiaAtendido));
    setTxt('ger-op-dias-ativos', `${m.diasComServico} ${m.diasComServico === 1 ? 'dia com serviço' : 'dias com serviço'}`);

    if (typeof Chart === 'undefined') return;
    const tema = gerCoresTemaGrafico();

    // Dias da Semana
    gerDestruirGrafico('diasSemana');
    const ctxDs = document.getElementById('chart-ger-dias-semana');
    if (ctxDs) {
        gerCharts.diasSemana = new Chart(ctxDs, {
            type: 'bar',
            data: {
                labels: ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'],
                datasets: [{
                    label: 'Agendamentos',
                    data: m.demandaDiaSemana,
                    backgroundColor: 'rgba(97, 133, 235, 0.85)',
                    borderRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { ticks: { color: tema.text, font: { size: 11, weight: 'bold' } }, grid: { display: false } },
                    y: { ticks: { color: tema.text, stepSize: 1, font: { size: 10 } }, grid: { color: tema.grid } }
                }
            }
        });
    }

    // Horários de Pico
    const horLabels = Object.keys(m.demandaHorarios);
    const horVals = Object.values(m.demandaHorarios);
    gerDestruirGrafico('horarios');
    const ctxHor = document.getElementById('chart-ger-horarios');
    if (ctxHor) {
        gerCharts.horarios = new Chart(ctxHor, {
            type: 'bar',
            data: {
                labels: horLabels,
                datasets: [{
                    label: 'Atendimentos',
                    data: horVals,
                    backgroundColor: 'rgba(168, 85, 247, 0.82)',
                    borderRadius: 6
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    x: { ticks: { color: tema.text, font: { size: 10 } }, grid: { display: false } },
                    y: { ticks: { color: tema.text, stepSize: 1, font: { size: 10 } }, grid: { color: tema.grid } }
                }
            }
        });
    }

    // Status
    const stLabels = Object.keys(m.contagemStatus);
    const stVals = Object.values(m.contagemStatus);
    const temDadosSt = stVals.some(v => v > 0);
    gerDestruirGrafico('status');
    const ctxSt = document.getElementById('chart-ger-status');
    if (ctxSt) {
        gerCharts.status = new Chart(ctxSt, {
            type: 'doughnut',
            data: {
                labels: temDadosSt ? stLabels : ['Sem dados'],
                datasets: [{
                    data: temDadosSt ? stVals : [1],
                    backgroundColor: temDadosSt
                        ? ['#4ade80', '#6185eb', '#c0ca33', '#ef4444', '#a855f7']
                        : ['#9ca3af'],
                    borderColor: tema.borderCard,
                    borderWidth: 2
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                cutout: '60%',
                plugins: {
                    legend: { position: 'right', labels: { color: tema.text, font: { size: 11 }, boxWidth: 12 } }
                }
            }
        });
    }
}

// ==========================================
// EXPORTAÇÃO DE RELATÓRIOS (PDF & EXCEL/CSV)
// ==========================================
window.exportarRelatorioPDFGerencial = async function() {
    if (!gerMetricasAtuais) {
        await igbAlert('Aguarde o carregamento dos dados antes de exportar.', { titulo: 'Aguarde', tipo: 'info' });
        return;
    }
    if (typeof html2pdf === 'undefined') {
        await igbAlert('Biblioteca de PDF não carregada. Verifique sua conexão com a internet.', { titulo: 'Erro de conexão', tipo: 'danger' });
        return;
    }

    const btn = document.getElementById('btn-ger-exportar-pdf');
    const textoOrig = btn ? btn.innerHTML : '';
    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="ph ph-spinner animate-spin text-lg"></i> Gerando PDF...';
    }

    try {
        const m = gerMetricasAtuais;
        const logoSrc = (typeof window.IGB_LOGO_BASE64 === 'string' && window.IGB_LOGO_BASE64) ? window.IGB_LOGO_BASE64 : 'img/igblogo.png';
        const dataEmissao = new Date().toLocaleString('pt-BR');

        const linhasServicos = m.rankingServicos.slice(0, 10).map((s, i) => `
            <tr>
                <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb;">${i + 1}º</td>
                <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; font-weight:bold;">${escapeHtml(s.nome)}</td>
                <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; text-align:center;">${s.qtd}x</td>
                <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; text-align:right; font-weight:bold; color:#15803d;">${gerMoeda(s.receita)}</td>
            </tr>
        `).join('') || '<tr><td colspan="4" style="padding:10px; text-align:center; color:#9ca3af;">Sem serviços finalizados no período.</td></tr>';

        const linhasClientes = m.listaCliPeriodo.slice(0, 10).map((c, i) => `
            <tr>
                <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb;">${i + 1}º</td>
                <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; font-weight:bold;">${escapeHtml(c.nome)}</td>
                <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; text-align:center;">${c.qtd}</td>
                <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; text-align:right; font-weight:bold; color:#15803d;">${gerMoeda(c.total)}</td>
            </tr>
        `).join('') || '<tr><td colspan="4" style="padding:10px; text-align:center; color:#9ca3af;">Sem clientes atendidos no período.</td></tr>';

        const wrapper = document.createElement('div');
        wrapper.style.width = '740px';
        wrapper.style.padding = '24px';
        wrapper.style.background = '#ffffff';
        wrapper.style.color = '#111827';
        wrapper.style.fontFamily = 'Arial, Helvetica, sans-serif';
        wrapper.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #111827; padding-bottom:14px; margin-bottom:18px;">
                <div style="display:flex; align-items:center; gap:12px;">
                    <div style="background:#0a0a0a; padding:8px 12px; border-radius:8px; width:110px;">
                        <img src="${logoSrc}" style="width:100%; height:auto; display:block;" />
                    </div>
                    <div>
                        <h1 style="margin:0; font-size:18px; font-weight:bold; color:#111827;">RELATÓRIO GERENCIAL</h1>
                        <p style="margin:3px 0 0; font-size:11px; color:#4b5563;">IGB Estética Automotiva • Período: <strong>${escapeHtml(m.periodoLabel)}</strong></p>
                    </div>
                </div>
                <div style="text-align:right; font-size:10px; color:#6b7280;">
                    <div>Emitido em:</div>
                    <div style="font-weight:bold; color:#111827;">${escapeHtml(dataEmissao)}</div>
                </div>
            </div>

            <div style="display:grid; grid-template-columns: repeat(4, 1fr); gap:10px; margin-bottom:18px;">
                <div style="background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; padding:10px;">
                    <div style="font-size:9px; text-transform:uppercase; color:#1e40af; font-weight:bold;">Saldo Realizado (Caixa)</div>
                    <div style="font-size:15px; font-weight:bold; margin-top:4px; color:${m.saldoRealizado < 0 ? '#dc2626' : '#111827'};">${gerMoeda(m.saldoRealizado)}</div>
                    <div style="font-size:9px; color:#4b5563; margin-top:2px;">Projetado: ${gerMoeda(m.saldoProjetado)}</div>
                </div>
                <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; padding:10px;">
                    <div style="font-size:9px; text-transform:uppercase; color:#166534; font-weight:bold;">Recebimentos (Caixa)</div>
                    <div style="font-size:15px; font-weight:bold; margin-top:4px; color:#15803d;">${gerMoeda(m.recRealizado)}</div>
                    <div style="font-size:9px; color:#4b5563; margin-top:2px;">Aberto: ${gerMoeda(m.recAberto)}</div>
                </div>
                <div style="background:#fef2f2; border:1px solid #fecaca; border-radius:8px; padding:10px;">
                    <div style="font-size:9px; text-transform:uppercase; color:#991b1b; font-weight:bold;">Pagamentos (Caixa)</div>
                    <div style="font-size:15px; font-weight:bold; margin-top:4px; color:#dc2626;">${gerMoeda(m.pagRealizado)}</div>
                    <div style="font-size:9px; color:#4b5563; margin-top:2px;">Aberto: ${gerMoeda(m.pagAberto)}</div>
                </div>
                <div style="background:#fefce8; border:1px solid #fef08a; border-radius:8px; padding:10px;">
                    <div style="font-size:9px; text-transform:uppercase; color:#854d0e; font-weight:bold;">Ticket Médio</div>
                    <div style="font-size:15px; font-weight:bold; margin-top:4px; color:#111827;">${gerMoeda(m.ticketMedio)}</div>
                    <div style="font-size:9px; color:#4b5563; margin-top:2px;">${m.agFinalizados.length} finalizados</div>
                </div>
            </div>

            <h2 style="font-size:12px; text-transform:uppercase; color:#111827; border-left:4px solid #2563eb; padding-left:8px; margin:14px 0 8px;">DRE Resumida & Indicadores Operacionais</h2>
            <table style="width:100%; border-collapse:collapse; font-size:11px; margin-bottom:16px;">
                <tr>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb;">(+) Recebimentos Realizados</td>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; text-align:right; font-weight:bold; color:#15803d;">${gerMoeda(m.recRealizado)}</td>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; padding-left:20px;">Taxa de Conclusão</td>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; text-align:right; font-weight:bold;">${m.taxaConclusao.toFixed(1)}% (${m.agFinalizados.length}/${m.agReais.length})</td>
                </tr>
                <tr>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb;">(-) Pagamentos Realizados</td>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; text-align:right; font-weight:bold; color:#dc2626;">${gerMoeda(m.pagRealizado)}</td>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; padding-left:20px;">Cancelamentos</td>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; text-align:right; font-weight:bold;">${m.taxaCancelamento.toFixed(1)}% (${m.agCancelados.length})</td>
                </tr>
                <tr>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; font-weight:bold;">(=) Saldo Realizado (Caixa)</td>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; text-align:right; font-weight:bold;">${gerMoeda(m.saldoRealizado)} (Margem ${m.margemRealizada.toFixed(1)}%)</td>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; padding-left:20px;">Orçamentos em Aberto</td>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; text-align:right; font-weight:bold;">${m.agOrcamentos.length} (${gerMoeda(m.totalValorOrcamentos)})</td>
                </tr>
                <tr>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; font-weight:bold; color:#1d4ed8;">(=) Saldo Projetado Total</td>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; text-align:right; font-weight:bold; color:#1d4ed8;">${gerMoeda(m.saldoProjetado)}</td>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; padding-left:20px;">Média por Dia Atendido</td>
                    <td style="padding:6px 8px; border-bottom:1px solid #e5e7eb; text-align:right; font-weight:bold;">${gerMoeda(m.mediaPorDiaAtendido)}</td>
                </tr>
            </table>

            <h2 style="font-size:12px; text-transform:uppercase; color:#111827; border-left:4px solid #16a34a; padding-left:8px; margin:14px 0 8px;">Top 10 Serviços Mais Realizados</h2>
            <table style="width:100%; border-collapse:collapse; font-size:11px; margin-bottom:16px;">
                <thead>
                    <tr style="background:#f3f4f6;">
                        <th style="padding:6px 8px; text-align:left; width:40px;">#</th>
                        <th style="padding:6px 8px; text-align:left;">Serviço</th>
                        <th style="padding:6px 8px; text-align:center; width:70px;">Qtd.</th>
                        <th style="padding:6px 8px; text-align:right; width:120px;">Receita Est.</th>
                    </tr>
                </thead>
                <tbody>${linhasServicos}</tbody>
            </table>

            <h2 style="font-size:12px; text-transform:uppercase; color:#111827; border-left:4px solid #9333ea; padding-left:8px; margin:14px 0 8px;">Top 10 Clientes VIP no Período</h2>
            <table style="width:100%; border-collapse:collapse; font-size:11px; margin-bottom:16px;">
                <thead>
                    <tr style="background:#f3f4f6;">
                        <th style="padding:6px 8px; text-align:left; width:40px;">#</th>
                        <th style="padding:6px 8px; text-align:left;">Cliente</th>
                        <th style="padding:6px 8px; text-align:center; width:70px;">Serviços</th>
                        <th style="padding:6px 8px; text-align:right; width:120px;">Total Investido</th>
                    </tr>
                </thead>
                <tbody>${linhasClientes}</tbody>
            </table>

            <div style="text-align:center; font-size:9px; color:#9ca3af; border-top:1px solid #e5e7eb; padding-top:10px; margin-top:18px;">
                IGB Estética Automotiva — Relatório Gerencial gerado automaticamente pelo ERP
            </div>
        `;

        const nomeArq = `Relatorio_Gerencial_IGB_${gerDataInicio || 'inicio'}_a_${gerDataFim || 'hoje'}.pdf`;
        await html2pdf().set({
            margin: 8,
            filename: nomeArq,
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        }).from(wrapper).save();
    } catch (err) {
        console.error('Erro ao gerar PDF Gerencial:', err);
        await igbAlert('Não foi possível gerar o PDF. Tente novamente.', { titulo: 'Erro ao gerar PDF', tipo: 'danger' });
    } finally {
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = textoOrig;
        }
    }
};

function gerEscaparCSV(v) {
    const s = String(v ?? '').replace(/\r?\n/g, ' ').replace(/"/g, '""');
    return `"${s}"`;
}

function gerBaixarArquivoCSV(nomeArquivo, linhas) {
    const conteudo = '\uFEFF' + linhas.map(l => l.map(gerEscaparCSV).join(';')).join('\r\n');
    const blob = new Blob([conteudo], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = nomeArquivo;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

window.exportarCSVGerencial = function(tipo) {
    if (!gerMetricasAtuais) return;
    const m = gerMetricasAtuais;
    const sufixo = `${gerDataInicio || 'todos'}_${gerDataFim || 'hoje'}`;

    if (tipo === 'financeiro') {
        const linhas = [
            ['Vencimento', 'Tipo', 'Categoria', 'Cliente/Fornecedor', 'Descrição', 'Serviços', 'Parcela', 'Forma de Pagamento', 'Valor Total', 'Valor Pago', 'Status', 'Baixado']
        ];
        m.finPeriodo
            .slice()
            .sort((a, b) => String(a.vencimento || '').localeCompare(String(b.vencimento || '')))
            .forEach(f => {
                linhas.push([
                    gerFormatBR(f.vencimento),
                    f.tipo === 'pagar' ? 'A Pagar' : 'A Receber',
                    f.categoria || 'Avulso',
                    f.cliente || '',
                    f.descricao || '',
                    f.servicos || '',
                    f.parcela || '1/1',
                    f.forma_pagamento || '',
                    parseFloat(f.valor_total || 0).toFixed(2).replace('.', ','),
                    parseFloat(f.valor_pago || 0).toFixed(2).replace('.', ','),
                    f.status || 'Pendente',
                    f.baixado === 'S' ? 'Sim' : 'Não'
                ]);
            });
        gerBaixarArquivoCSV(`IGB_Financeiro_${sufixo}.csv`, linhas);
        return;
    }

    if (tipo === 'agendamentos') {
        const linhas = [
            ['Data', 'Horário Início', 'Horário Fim', 'Cliente', 'Telefone', 'Veículo', 'Descrição', 'Serviços', 'Valor Total', 'Status']
        ];
        m.agPeriodo
            .slice()
            .sort((a, b) => String(a.data_agendamento || '').localeCompare(String(b.data_agendamento || '')))
            .forEach(a => {
                linhas.push([
                    gerFormatBR(a.data_agendamento),
                    a.horario ? String(a.horario).substring(0, 5) : '',
                    a.horario_fim ? String(a.horario_fim).substring(0, 5) : '',
                    a.cliente_nome || '',
                    a.telefone_cliente || '',
                    a.veiculo || '',
                    a.descricao || '',
                    a.servicos || '',
                    parseFloat(a.valor_total || 0).toFixed(2).replace('.', ','),
                    a.status || 'Agendado'
                ]);
            });
        gerBaixarArquivoCSV(`IGB_Agendamentos_${sufixo}.csv`, linhas);
        return;
    }

    if (tipo === 'clientes') {
        const linhas = [
            ['Cliente', 'Telefone', 'E-mail', 'Endereço', 'Veículos', 'Serviços Finalizados', 'Total Investido', 'Última Visita', 'Dias sem Vir']
        ];
        const fonteCli = (typeof clientesEnriquecidosCache !== 'undefined' && clientesEnriquecidosCache.length > 0)
            ? clientesEnriquecidosCache
            : gerCache.clientes.map(c => ({ ...c, veiculos: [], qtdServicos: 0, totalInvestido: 0, ultimoAgendamento: null, diasSemVir: null }));

        fonteCli.forEach(c => {
            const veisTxt = (c.veiculos || []).map(v => v.nome).join(', ');
            linhas.push([
                c.nome || '',
                c.telefone || '',
                c.email || '',
                c.endereco || '',
                veisTxt,
                c.qtdServicos || 0,
                parseFloat(c.totalInvestido || 0).toFixed(2).replace('.', ','),
                c.ultimoAgendamento?.data_agendamento ? gerFormatBR(c.ultimoAgendamento.data_agendamento) : '-',
                c.diasSemVir !== null && c.diasSemVir !== undefined ? c.diasSemVir : '-'
            ]);
        });
        gerBaixarArquivoCSV(`IGB_Clientes_Retencao_${sufixo}.csv`, linhas);
        return;
    }

    if (tipo === 'servicos') {
        const linhas = [['Posição', 'Serviço', 'Quantidade Realizada', 'Receita Estimada']];
        m.rankingServicos.forEach((s, idx) => {
            linhas.push([
                `${idx + 1}º`,
                s.nome,
                s.qtd,
                parseFloat(s.receita || 0).toFixed(2).replace('.', ',')
            ]);
        });
        gerBaixarArquivoCSV(`IGB_Ranking_Servicos_${sufixo}.csv`, linhas);
    }
};
