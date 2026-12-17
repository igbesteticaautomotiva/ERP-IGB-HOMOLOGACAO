// ==========================================
// MÓDULO CLIENTES — PAINEL DE ACOMPANHAMENTO 360°
// ==========================================
var idEditCliente = null;
var nomeEditClienteAntigo = "";
var clientesEnriquecidosCache = [];
var filtroCardClienteAtivo = null; // null | 'todos' | 'em_dia' | '15' | '30' | '45' | '60' | 'sem_servicos'
var wppContextoAtual = null;

document.addEventListener('DOMContentLoaded', () => {
    if (typeof supabaseClient !== 'undefined') {
        loadClientes();
    }
});

// ==========================================
// MÁSCARA DE TELEFONE E UTILITÁRIOS DE RECÊNCIA
// ==========================================
function mascaraTelefone(input) {
    let v = input.value.replace(/\D/g, '');
    if (v.length > 11) v = v.slice(0, 11);
    
    if (v.length > 2 && v.length <= 6) {
        v = `(${v.slice(0, 2)}) ${v.slice(2)}`;
    } else if (v.length > 6 && v.length <= 10) {
        v = `(${v.slice(0, 2)}) ${v.slice(2, 6)}-${v.slice(6)}`;
    } else if (v.length > 10) {
        v = `(${v.slice(0, 2)}) ${v.slice(2, 7)}-${v.slice(7)}`;
    }
    input.value = v;
}

function normalizarChaveNome(str) {
    return String(str || '').trim().toLowerCase();
}

function calcularDiasDesde(dataStr) {
    if (!dataStr) return null;
    const partes = String(dataStr).split('-');
    if (partes.length !== 3) return null;
    const dataAlvo = new Date(parseInt(partes[0], 10), parseInt(partes[1], 10) - 1, parseInt(partes[2], 10));
    if (isNaN(dataAlvo.getTime())) return null;

    const agora = new Date();
    const hoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
    const diffMs = hoje.getTime() - dataAlvo.getTime();
    return Math.max(0, Math.floor(diffMs / 86400000));
}

function classificarRecencia(dias) {
    if (dias === null || dias === undefined) {
        return {
            faixa: 'sem_servicos',
            label: 'Sem serviços',
            curto: 'Sem histórico',
            badgeClass: 'bg-gray-100 text-gray-600'
        };
    }
    const labelDias = dias === 0 ? 'Hoje' : (dias === 1 ? 'Há 1 dia' : `Há ${dias} dias`);
    if (dias < 15) {
        return { faixa: 'em_dia', label: labelDias, curto: 'Em dia', badgeClass: 'bg-green-100 text-green-700' };
    }
    if (dias < 30) {
        return { faixa: '15', label: labelDias, curto: '+15 dias', badgeClass: 'bg-sky-100 text-sky-700' };
    }
    if (dias < 45) {
        return { faixa: '30', label: labelDias, curto: '+30 dias', badgeClass: 'bg-yellow-100 text-yellow-700' };
    }
    if (dias < 60) {
        return { faixa: '45', label: labelDias, curto: '+45 dias', badgeClass: 'bg-orange-100 text-orange-700' };
    }
    return { faixa: '60', label: labelDias, curto: '+60 dias', badgeClass: 'bg-red-100 text-red-700' };
}

// ==========================================
// CARREGAMENTO, CARDS KPI E FILTROS
// ==========================================
async function loadClientes() {
    if (!supabaseClient) return;

    const [
        { data: clientes, error },
        { data: veiculos, error: veiculosError },
        { data: finalizados, error: finalizadosError },
        { data: financeiros, error: financeirosError }
    ] = await Promise.all([
        supabaseClient
            .from('clientes')
            .select('*')
            .eq('apagado', 'N')
            .order('nome'),
        supabaseClient
            .from('veiculos')
            .select('*')
            .eq('apagado', 'N')
            .order('nome'),
        supabaseClient
            .from('agendamentos')
            .select('id, cliente_nome, veiculo, servicos, descricao, valor_total, data_agendamento, horario')
            .eq('apagado', 'N')
            .eq('status', 'Finalizado')
            .order('data_agendamento', { ascending: false })
            .order('horario', { ascending: false }),
        supabaseClient
            .from('financeiro')
            .select('id, cliente, valor_total, valor_pago, status, baixado, tipo')
            .eq('apagado', 'N')
            .eq('tipo', 'receber')
    ]);

    if (error) {
        console.error('Erro ao carregar clientes:', error);
        return;
    }
    if (veiculosError) console.error('Erro ao carregar veículos em clientes:', veiculosError);
    if (finalizadosError) console.error('Erro ao carregar agendamentos finalizados em clientes:', finalizadosError);
    if (financeirosError) console.error('Erro ao carregar financeiro em clientes:', financeirosError);

    const veiculosPorCliente = {};
    (veiculos || []).forEach(v => {
        const chaveCli = normalizarChaveNome(v.cliente_nome);
        if (!chaveCli) return;
        if (!veiculosPorCliente[chaveCli]) veiculosPorCliente[chaveCli] = [];
        veiculosPorCliente[chaveCli].push(v);
    });

    const agsPorCliente = {};
    const ultPorVeiculo = {};
    (finalizados || []).forEach(ag => {
        const chaveCli = normalizarChaveNome(ag.cliente_nome);
        if (!chaveCli) return;
        if (!agsPorCliente[chaveCli]) agsPorCliente[chaveCli] = [];
        agsPorCliente[chaveCli].push(ag);

        const chaveVeiNome = normalizarChaveNome(ag.veiculo);
        if (chaveVeiNome) {
            const chaveVei = `${chaveCli}|||${chaveVeiNome}`;
            if (!ultPorVeiculo[chaveVei]) ultPorVeiculo[chaveVei] = ag;
        }
    });

    const pendenciasPorCliente = {};
    (financeiros || []).forEach(f => {
        const chaveCli = normalizarChaveNome(f.cliente);
        if (!chaveCli) return;
        const vTotal = parseFloat(f.valor_total || 0);
        const vPago = parseFloat(f.valor_pago || 0);
        const saldo = Math.max(0, vTotal - vPago);
        const isPendente = f.baixado !== 'S' && f.status !== 'Pago' && saldo > 0.009;
        if (isPendente) {
            if (!pendenciasPorCliente[chaveCli]) pendenciasPorCliente[chaveCli] = { valor: 0, qtd: 0 };
            pendenciasPorCliente[chaveCli].valor += saldo;
            pendenciasPorCliente[chaveCli].qtd += 1;
        }
    });

    let cEmDia = 0, c15 = 0, c30 = 0, c45 = 0, c60 = 0, cSem = 0;

    clientesEnriquecidosCache = (clientes || []).map(cli => {
        const chaveCli = normalizarChaveNome(cli.nome);
        const ags = agsPorCliente[chaveCli] || [];
        const ultAg = ags.length > 0 ? ags[0] : null;
        const diasSemVir = ultAg ? calcularDiasDesde(ultAg.data_agendamento) : null;
        const recencia = classificarRecencia(diasSemVir);

        const totalInvestido = ags.reduce((acc, a) => acc + parseFloat(a.valor_total || 0), 0);
        const qtdServicos = ags.length;
        const ticketMedio = qtdServicos > 0 ? totalInvestido / qtdServicos : 0;

        // Frequência média em dias entre datas distintas de serviços finalizados
        let frequenciaMediaDias = null;
        const datasUnicas = [...new Set(ags.map(a => a.data_agendamento).filter(Boolean))].sort();
        if (datasUnicas.length >= 2) {
            const p1 = datasUnicas[0].split('-').map(Number);
            const pN = datasUnicas[datasUnicas.length - 1].split('-').map(Number);
            const d1 = new Date(p1[0], p1[1] - 1, p1[2]);
            const dN = new Date(pN[0], pN[1] - 1, pN[2]);
            const totalDiasSpan = Math.max(0, Math.round((dN - d1) / 86400000));
            frequenciaMediaDias = Math.max(1, Math.round(totalDiasSpan / (datasUnicas.length - 1)));
        }

        const listaVeiculos = (veiculosPorCliente[chaveCli] || []).map(v => {
            const ultV = ultPorVeiculo[`${chaveCli}|||${normalizarChaveNome(v.nome)}`];
            const dataUltV = ultV ? ultV.data_agendamento : (v.ultimo_data || null);
            const diasV = calcularDiasDesde(dataUltV);
            return {
                ...v,
                ultimoServicoNome: ultV ? ((ultV.servicos && ultV.servicos.trim()) ? ultV.servicos.trim() : (ultV.descricao || '')) : (v.ultimo_nome || ''),
                ultimaData: dataUltV,
                diasSemLavar: diasV,
                recencia: classificarRecencia(diasV)
            };
        });

        // Alerta por veículo: o cliente entra em cada faixa onde tiver pelo menos 1 veículo
        const faixasSet = new Set();
        if (listaVeiculos.length > 0) {
            listaVeiculos.forEach(v => faixasSet.add(v.recencia.faixa));
            const algumVeiculoComHistorico = listaVeiculos.some(v => v.diasSemLavar !== null);
            if (!algumVeiculoComHistorico && diasSemVir !== null) {
                faixasSet.add(recencia.faixa);
            }
        } else {
            faixasSet.add(recencia.faixa);
        }

        if (faixasSet.has('em_dia')) cEmDia++;
        if (faixasSet.has('15')) c15++;
        if (faixasSet.has('30')) c30++;
        if (faixasSet.has('45')) c45++;
        if (faixasSet.has('60')) c60++;
        if (faixasSet.has('sem_servicos')) cSem++;

        const diasVeiculosValidos = listaVeiculos
            .map(v => v.diasSemLavar)
            .filter(d => d !== null && d !== undefined);
        const maiorDiasSemLavar = diasVeiculosValidos.length > 0
            ? Math.max(...diasVeiculosValidos)
            : diasSemVir;
        const menorDiasSemLavar = diasVeiculosValidos.length > 0
            ? Math.min(...diasVeiculosValidos)
            : diasSemVir;

        const veiculoMaisAtrasado = listaVeiculos
            .filter(v => v.diasSemLavar !== null && v.diasSemLavar !== undefined)
            .sort((a, b) => b.diasSemLavar - a.diasSemLavar)[0] || null;

        const pend = pendenciasPorCliente[chaveCli] || { valor: 0, qtd: 0 };

        return {
            ...cli,
            veiculos: listaVeiculos,
            faixasAtivas: Array.from(faixasSet),
            maiorDiasSemLavar,
            menorDiasSemLavar,
            veiculoMaisAtrasado,
            ultimoAgendamento: ultAg,
            diasSemVir,
            recencia,
            qtdServicos,
            totalInvestido,
            ticketMedio,
            frequenciaMediaDias,
            pendenciasValor: pend.valor,
            pendenciasQtd: pend.qtd
        };
    });

    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = val; };
    setTxt('card-cli-total', clientesEnriquecidosCache.length);
    setTxt('card-cli-em-dia', cEmDia);
    setTxt('card-cli-15', c15);
    setTxt('card-cli-30', c30);
    setTxt('card-cli-45', c45);
    setTxt('card-cli-60', c60);
    setTxt('card-cli-sem-servicos', cSem);

    atualizarVisualCardsCliente();
    renderizarClientesFiltrados();
}

function atualizarVisualCardsCliente() {
    const mapa = [
        { id: 'card-cli-wrap-todos', tipo: 'todos', ring: 'ring-[#6185eb]', label: 'Todos os Clientes' },
        { id: 'card-cli-wrap-em_dia', tipo: 'em_dia', ring: 'ring-[#4ade80]', label: 'Em Dia (<15d)' },
        { id: 'card-cli-wrap-15', tipo: '15', ring: 'ring-[#0284c7]', label: '+15 Dias (15–29d)' },
        { id: 'card-cli-wrap-30', tipo: '30', ring: 'ring-[#c0ca33]', label: '+30 Dias (30–44d)' },
        { id: 'card-cli-wrap-45', tipo: '45', ring: 'ring-[#f97316]', label: '+45 Dias (45–59d)' },
        { id: 'card-cli-wrap-60', tipo: '60', ring: 'ring-[#b95756]', label: '+60 Dias' }
    ];

    let labelAtivo = '';
    mapa.forEach(c => {
        const el = document.getElementById(c.id);
        if (!el) return;
        el.classList.remove('ring-2', 'ring-offset-1', c.ring);
        if (filtroCardClienteAtivo === c.tipo) {
            el.classList.add('ring-2', 'ring-offset-1', c.ring);
            labelAtivo = c.label;
        }
    });

    const btnSem = document.getElementById('btn-cli-sem-servicos');
    if (btnSem) {
        btnSem.classList.remove('ring-2', 'ring-blue-500', 'bg-blue-50', 'text-blue-700');
        if (filtroCardClienteAtivo === 'sem_servicos') {
            btnSem.classList.add('ring-2', 'ring-blue-500', 'bg-blue-50', 'text-blue-700');
            labelAtivo = 'Sem serviços';
        }
    }

    const badge = document.getElementById('badge-filtro-cli-ativo');
    const txt = document.getElementById('texto-filtro-cli-ativo');
    if (badge && txt) {
        if (filtroCardClienteAtivo && filtroCardClienteAtivo !== 'todos' && labelAtivo) {
            txt.innerText = labelAtivo;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }
}

function filtrarPorCardCliente(tipo) {
    if (tipo === 'todos' || filtroCardClienteAtivo === tipo) {
        filtroCardClienteAtivo = null;
    } else {
        filtroCardClienteAtivo = tipo;
    }
    atualizarVisualCardsCliente();
    renderizarClientesFiltrados();
}

function limparFiltroCardCliente() {
    filtroCardClienteAtivo = null;
    atualizarVisualCardsCliente();
    renderizarClientesFiltrados();
}

function renderizarClientesFiltrados() {
    const tbody = document.getElementById('tabela-clientes-body');
    const mobileBox = document.getElementById('cards-clientes-mobile');
    if (!tbody) return;

    const termo = (document.getElementById('pesquisa-clientes')?.value || '').toLowerCase().trim();
    const ordem = document.getElementById('ordem-clientes')?.value || 'nome';

    let lista = clientesEnriquecidosCache.filter(cli => {
        if (filtroCardClienteAtivo && filtroCardClienteAtivo !== 'todos') {
            const faixas = cli.faixasAtivas || [cli.recencia.faixa];
            if (!faixas.includes(filtroCardClienteAtivo)) return false;
        }
        if (termo) {
            const veiculosStr = cli.veiculos.map(v => `${v.nome} ${v.cor || ''} ${v.categoria || ''} ${v.recencia.label} ${v.recencia.curto}`).join(' ');
            const ultServStr = cli.ultimoAgendamento ? `${cli.ultimoAgendamento.servicos || ''} ${cli.ultimoAgendamento.descricao || ''}` : '';
            const alvo = `${cli.nome || ''} ${cli.telefone || ''} ${cli.email || ''} ${cli.endereco || ''} ${veiculosStr} ${ultServStr} ${cli.recencia.label} ${cli.recencia.curto}`.toLowerCase();
            if (!alvo.includes(termo)) return false;
        }
        return true;
    });

    const obterDiasReferenciaOrdenacao = (cli, tipoOrdem) => {
        if (filtroCardClienteAtivo && filtroCardClienteAtivo !== 'todos' && filtroCardClienteAtivo !== 'sem_servicos') {
            const daFaixa = (cli.veiculos || [])
                .filter(v => v.recencia.faixa === filtroCardClienteAtivo && v.diasSemLavar !== null)
                .map(v => v.diasSemLavar);
            if (daFaixa.length > 0) {
                return tipoOrdem === 'mais_recentes' ? Math.min(...daFaixa) : Math.max(...daFaixa);
            }
        }
        if (tipoOrdem === 'mais_ausentes') {
            return cli.maiorDiasSemLavar !== null && cli.maiorDiasSemLavar !== undefined ? cli.maiorDiasSemLavar : null;
        }
        return cli.menorDiasSemLavar !== null && cli.menorDiasSemLavar !== undefined ? cli.menorDiasSemLavar : cli.diasSemVir;
    };

    if (ordem === 'mais_ausentes') {
        lista.sort((a, b) => {
            const rawA = obterDiasReferenciaOrdenacao(a, 'mais_ausentes');
            const rawB = obterDiasReferenciaOrdenacao(b, 'mais_ausentes');
            const dA = rawA === null ? -1 : rawA;
            const dB = rawB === null ? -1 : rawB;
            if (dB !== dA) return dB - dA;
            return (a.nome || '').localeCompare(b.nome || '');
        });
    } else if (ordem === 'mais_recentes') {
        lista.sort((a, b) => {
            const rawA = obterDiasReferenciaOrdenacao(a, 'mais_recentes');
            const rawB = obterDiasReferenciaOrdenacao(b, 'mais_recentes');
            const dA = rawA === null ? 999999 : rawA;
            const dB = rawB === null ? 999999 : rawB;
            if (dA !== dB) return dA - dB;
            return (a.nome || '').localeCompare(b.nome || '');
        });
    } else if (ordem === 'maior_gasto') {
        lista.sort((a, b) => (b.totalInvestido - a.totalInvestido) || (a.nome || '').localeCompare(b.nome || ''));
    } else {
        lista.sort((a, b) => (a.nome || '').localeCompare(b.nome || ''));
    }

    if (lista.length === 0) {
        const msg = (filtroCardClienteAtivo || termo)
            ? 'Nenhum cliente encontrado para este filtro.'
            : 'Nenhum cliente cadastrado.';
        tbody.innerHTML = `<tr><td colspan="6" class="py-12 text-center text-gray-400"><div class="flex flex-col items-center justify-center"><i class="ph ph-users text-4xl mb-2 text-gray-300"></i><p>${msg}</p></div></td></tr>`;
        if (mobileBox) {
            mobileBox.innerHTML = `<div class="bg-white rounded-2xl border border-gray-100 p-8 text-center text-gray-400 shadow-sm"><i class="ph ph-users text-4xl mb-2 text-gray-300 block"></i><p class="text-sm">${msg}</p></div>`;
        }
        return;
    }

    const temFiltroFaixa = Boolean(filtroCardClienteAtivo && filtroCardClienteAtivo !== 'todos');
    const corTextoAlertaPorFaixa = {
        '15': 'text-sky-600',
        '30': 'text-yellow-600',
        '45': 'text-orange-600',
        '60': 'text-red-600'
    };

    let html = '';
    let htmlMobile = '';
    lista.forEach(cli => {
        const idJs = escapeJsAttr(cli.id);

        // Veículo em foco quando há filtro de card ativo (prioriza o mais atrasado dentro daquela faixa)
        let veiFoco = null;
        if (temFiltroFaixa && cli.veiculos.length > 0) {
            const veisDaFaixa = cli.veiculos
                .filter(v => v.recencia.faixa === filtroCardClienteAtivo)
                .sort((a, b) => (b.diasSemLavar ?? -1) - (a.diasSemLavar ?? -1));
            veiFoco = veisDaFaixa[0] || null;
        }

        // Chips coloridos e clicáveis por veículo (clique abre WhatsApp já com aquele carro selecionado)
        const veiculosChips = cli.veiculos.length > 0
            ? `<div class="flex flex-wrap gap-1.5 mt-1.5">${cli.veiculos.map(v => {
                const vNomeJs = escapeJsAttr(v.nome);
                const diasCurto = v.diasSemLavar === null
                    ? 'Sem lavagem'
                    : (v.diasSemLavar === 0 ? 'Hoje' : `${v.diasSemLavar}d`);
                const matchFiltro = temFiltroFaixa && v.recencia.faixa === filtroCardClienteAtivo;
                const atenuado = temFiltroFaixa && !matchFiltro;
                const destaqueCls = matchFiltro
                    ? 'ring-2 ring-offset-1 ring-current'
                    : (atenuado ? 'opacity-55 hover:opacity-100' : '');
                const dataTip = v.ultimaData ? ` em ${v.ultimaData.split('-').reverse().join('/')}` : '';
                const servTip = v.ultimoServicoNome ? ` (${v.ultimoServicoNome}${dataTip})` : '';
                const tooltip = `${v.nome} — ${v.recencia.label}${servTip} • Clique para enviar WhatsApp sobre este carro`;

                return `<button type="button" onclick="abrirModalWhatsappCliente('${idJs}', '${vNomeJs}')" title="${escapeHtml(tooltip)}" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold transition-all hover:brightness-95 cursor-pointer ${v.recencia.badgeClass} ${destaqueCls}"><i class="ph ph-car text-[11px]"></i><span>${escapeHtml(v.nome)}</span><span class="opacity-75">•</span><span>${escapeHtml(diasCurto)}</span></button>`;
            }).join('')}</div>`
            : '<span class="text-[10px] text-gray-400 block mt-0.5">Sem veículo cadastrado</span>';

        // Último serviço exibido: se filtrando por faixa, mostra o serviço do carro daquela faixa; senão, o mais recente
        let ultServicoHtml = '<span class="text-gray-400">-</span>';
        if (veiFoco) {
            if (veiFoco.ultimaData || veiFoco.ultimoServicoNome) {
                const nomeServV = veiFoco.ultimoServicoNome || 'Serviço finalizado';
                const dataFmtV = veiFoco.ultimaData ? veiFoco.ultimaData.split('-').reverse().join('/') : '-';
                ultServicoHtml = `
                    <span class="font-bold text-gray-800 block truncate max-w-[220px]" title="${escapeHtml(nomeServV)}">${escapeHtml(nomeServV)}</span>
                    <span class="text-[10px] text-gray-500 block">${escapeHtml(dataFmtV)} • ${escapeHtml(veiFoco.nome)}</span>
                `;
            } else {
                ultServicoHtml = `
                    <span class="text-gray-400 block">Sem serviço finalizado</span>
                    <span class="text-[10px] text-gray-400 block">${escapeHtml(veiFoco.nome)}</span>
                `;
            }
        } else if (cli.ultimoAgendamento) {
            const ult = cli.ultimoAgendamento;
            const nomeServ = (ult.servicos && ult.servicos.trim()) ? ult.servicos.trim() : (ult.descricao || '-');
            const dataFmt = ult.data_agendamento ? ult.data_agendamento.split('-').reverse().join('/') : '-';
            const veiUlt = ult.veiculo ? ` • ${ult.veiculo}` : '';
            ultServicoHtml = `
                <span class="font-bold text-gray-800 block truncate max-w-[220px]" title="${escapeHtml(nomeServ)}">${escapeHtml(nomeServ)}</span>
                <span class="text-[10px] text-gray-500 block">${escapeHtml(dataFmt)}${escapeHtml(veiUlt)}</span>
            `;
        } else if (cli.ultimo_servico) {
            ultServicoHtml = `<span class="text-gray-600">${escapeHtml(cli.ultimo_servico)}</span>`;
        }

        // Badge de retorno: contextualizada pelo carro filtrado ou geral + alerta de outro carro atrasado
        let badgeRetornoHtml = '';
        if (veiFoco) {
            badgeRetornoHtml = `
                <span class="inline-block px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${veiFoco.recencia.badgeClass}">${escapeHtml(veiFoco.recencia.label)}</span>
                <span class="block text-[9px] text-gray-500 font-bold mt-0.5 truncate max-w-[140px] mx-auto" title="${escapeHtml(veiFoco.nome)}">${escapeHtml(veiFoco.nome)}</span>
            `;
        } else {
            const outroAtrasado = cli.veiculoMaisAtrasado
                && cli.veiculoMaisAtrasado.diasSemLavar >= 15
                && (cli.diasSemVir === null || cli.veiculoMaisAtrasado.diasSemLavar > cli.diasSemVir);
            const corOutro = outroAtrasado ? (corTextoAlertaPorFaixa[cli.veiculoMaisAtrasado.recencia.faixa] || 'text-orange-600') : '';
            badgeRetornoHtml = `
                <span class="inline-block px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${cli.recencia.badgeClass}">${escapeHtml(cli.recencia.label)}</span>
                ${cli.diasSemVir !== null ? `<span class="block text-[9px] text-gray-400 uppercase mt-0.5">${escapeHtml(cli.recencia.curto)}</span>` : ''}
                ${outroAtrasado ? `<span class="block text-[9px] font-bold ${corOutro} mt-0.5 truncate max-w-[150px] mx-auto" title="Outro veículo deste cliente precisa de atenção">⚠ ${escapeHtml(cli.veiculoMaisAtrasado.nome)}: ${cli.veiculoMaisAtrasado.diasSemLavar}d</span>` : ''}
            `;
        }

        const resumoGastoHtml = `
            <span class="font-bold text-gray-900 block text-xs">${formatarNumeroParaMoeda(cli.totalInvestido)}</span>
            <span class="text-[10px] text-gray-500 block">${cli.qtdServicos} ${cli.qtdServicos === 1 ? 'serviço' : 'serviços'}</span>
            ${cli.pendenciasValor > 0 ? `<span class="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[9px] font-bold">Pendente ${formatarNumeroParaMoeda(cli.pendenciasValor)}</span>` : ''}
        `;

        const veiculoWppPadrao = veiFoco
            ? veiFoco.nome
            : ((cli.veiculoMaisAtrasado && cli.veiculoMaisAtrasado.diasSemLavar >= 15) ? cli.veiculoMaisAtrasado.nome : '');
        const veiculoWppPadraoJs = escapeJsAttr(veiculoWppPadrao);

        html += `
            <tr class="border-b border-gray-100 bg-white hover:bg-gray-50 transition-colors">
                <td class="py-3.5 px-5">
                    <span class="font-bold text-gray-900 block">${escapeHtml(cli.nome)}</span>
                    ${veiculosChips}
                </td>
                <td class="py-3.5 px-5">
                    <span class="text-gray-700 font-medium block text-xs">${escapeHtml(cli.telefone || '-')}</span>
                    ${cli.email ? `<span class="text-[10px] text-gray-400 block truncate max-w-[180px]" title="${escapeHtml(cli.email)}">${escapeHtml(cli.email)}</span>` : ''}
                </td>
                <td class="py-3.5 px-5 text-xs">${ultServicoHtml}</td>
                <td class="py-3.5 px-5 text-center whitespace-nowrap">${badgeRetornoHtml}</td>
                <td class="py-3.5 px-5 whitespace-nowrap">${resumoGastoHtml}</td>
                <td class="py-3.5 px-5 text-center whitespace-nowrap">
                    <button onclick="abrirModalWhatsappCliente('${idJs}', '${veiculoWppPadraoJs}')" class="text-gray-400 hover:text-green-600 mx-1 transition-colors" title="Enviar mensagem de acompanhamento no WhatsApp"><i class="ph ph-whatsapp-logo text-xl"></i></button>
                    <button onclick="editarCliente('${idJs}')" class="text-gray-400 hover:text-blue-600 mx-1 transition-colors" title="Abrir Painel / Editar Cliente"><i class="ph ph-pencil-simple text-xl"></i></button>
                    <button onclick="deletarCliente('${idJs}')" class="text-gray-400 hover:text-red-600 mx-1 transition-colors" title="Apagar"><i class="ph ph-trash text-xl"></i></button>
                </td>
            </tr>
        `;

        htmlMobile += `
            <div class="mobile-list-card bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3">
                <div class="flex items-start justify-between gap-2.5">
                    <div class="min-w-0 flex-1">
                        <h4 class="font-bold text-gray-900 text-sm leading-snug truncate">${escapeHtml(cli.nome)}</h4>
                        <p class="text-xs text-gray-500 mt-0.5">${escapeHtml(cli.telefone || 'Sem telefone')}</p>
                        ${cli.email ? `<p class="text-[11px] text-gray-400 truncate">${escapeHtml(cli.email)}</p>` : ''}
                    </div>
                    <div class="text-right shrink-0">${badgeRetornoHtml}</div>
                </div>

                <div>${veiculosChips}</div>

                <div class="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-gray-100 text-xs">
                    <div class="min-w-0">
                        <span class="block text-[10px] text-gray-400 uppercase font-bold mb-0.5">Último Serviço</span>
                        ${ultServicoHtml}
                    </div>
                    <div class="text-right">
                        <span class="block text-[10px] text-gray-400 uppercase font-bold mb-0.5">Resumo</span>
                        ${resumoGastoHtml}
                    </div>
                </div>

                <div class="flex items-center gap-2 pt-2.5 border-t border-gray-100">
                    <button type="button" onclick="abrirModalWhatsappCliente('${idJs}', '${veiculoWppPadraoJs}')" class="flex-1 py-2 px-3 rounded-xl bg-green-100 text-green-700 hover:bg-green-200 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors">
                        <i class="ph ph-whatsapp-logo text-base"></i> WhatsApp
                    </button>
                    <button type="button" onclick="editarCliente('${idJs}')" class="flex-1 py-2 px-3 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors">
                        <i class="ph ph-pencil-simple text-base"></i> Painel
                    </button>
                    <button type="button" onclick="deletarCliente('${idJs}')" class="py-2 px-3 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-bold flex items-center justify-center transition-colors" title="Apagar">
                        <i class="ph ph-trash text-base"></i>
                    </button>
                </div>
            </div>
        `;
    });

    tbody.innerHTML = html;
    if (mobileBox) mobileBox.innerHTML = htmlMobile;
}

function pesquisarClientes() {
    renderizarClientesFiltrados();
}

// ==========================================
// MODAL / PAINEL 360° DO CLIENTE
// ==========================================
function abrirModalNovoCliente() {
    idEditCliente = null;
    nomeEditClienteAntigo = "";
    document.getElementById('form-cliente').reset();
    document.getElementById('titulo-modal-cliente').innerText = 'Novo Cliente';
    
    document.getElementById('cli-veiculo-categoria').value = "Hatch/Sedan";

    document.getElementById('cli-tabs-nav').classList.add('hidden');
    document.getElementById('cli-modal-resumo-cards').classList.add('hidden');
    document.getElementById('cli-modal-quick-actions').classList.add('hidden');
    document.getElementById('cli-modal-badge-status').classList.add('hidden');
    document.getElementById('cli-veiculos-cadastrados-container').classList.add('hidden');
    document.getElementById('cli-novo-veiculo-form').classList.add('hidden');
    
    switchCliTab('dados');
    document.getElementById('modal-cliente').classList.remove('hidden');
}

function switchCliTab(tab) {
    const abas = [
        { key: 'dados', btn: 'tab-cli-btn-dados', cont: 'tab-cli-dados' },
        { key: 'historico', btn: 'tab-cli-btn-historico', cont: 'tab-cli-historico' },
        { key: 'financeiro', btn: 'tab-cli-btn-financeiro', cont: 'tab-cli-financeiro' }
    ];

    abas.forEach(a => {
        const btn = document.getElementById(a.btn);
        const cont = document.getElementById(a.cont);
        if (!btn || !cont) return;
        if (a.key === tab) {
            btn.className = 'px-4 py-3 text-sm font-bold text-blue-600 border-b-2 border-blue-600 whitespace-nowrap';
            cont.style.display = 'block';
            cont.classList.remove('hidden');
        } else {
            btn.className = 'px-4 py-3 text-sm font-bold text-gray-500 hover:text-gray-700 border-b-2 border-transparent whitespace-nowrap';
            cont.style.display = 'none';
            cont.classList.add('hidden');
        }
    });
}

function toggleNovoVeiculoForm() {
    const formVei = document.getElementById('cli-novo-veiculo-form');
    formVei.classList.toggle('hidden');
}

// ==========================================
// VEÍCULOS VINCULADOS COM RECÊNCIA INDIVIDUAL
// ==========================================
async function carregarVeiculosDoClienteModal(clienteNome) {
    const container = document.getElementById('cli-veiculos-cadastrados-container');
    const lista = document.getElementById('cli-lista-veiculos');
    
    if(!clienteNome) {
        container.classList.add('hidden');
        return;
    }

    const [{ data: todosVeiculos }, { data: agsFin }] = await Promise.all([
        supabaseClient
            .from('veiculos')
            .select('*')
            .eq('apagado', 'N')
            .order('nome', { ascending: true }),
        supabaseClient
            .from('agendamentos')
            .select('veiculo, servicos, descricao, data_agendamento, horario')
            .eq('cliente_nome', clienteNome)
            .eq('status', 'Finalizado')
            .eq('apagado', 'N')
            .order('data_agendamento', { ascending: false })
            .order('horario', { ascending: false })
    ]);

    const chaveClienteAlvo = normalizarChaveNome(clienteNome);
    const data = (todosVeiculos || []).filter(v => normalizarChaveNome(v.cliente_nome) === chaveClienteAlvo);

    const ultPorVei = {};
    (agsFin || []).forEach(ag => {
        const chaveVei = normalizarChaveNome(ag.veiculo);
        if (chaveVei && !ultPorVei[chaveVei]) ultPorVei[chaveVei] = ag;
    });
    
    if (data && data.length > 0) {
        container.classList.remove('hidden');
        lista.innerHTML = '';
        
        data.forEach(v => {
            const catAtual = (v.categoria === 'Outros') ? 'Geral' : (v.categoria || "Hatch/Sedan");
            
            const catOptions = `
                <option value="Hatch/Sedan" ${catAtual === 'Hatch/Sedan' ? 'selected' : ''}>Hatch/Sedan</option>
                <option value="SUV/Caminhonete" ${catAtual === 'SUV/Caminhonete' ? 'selected' : ''}>SUV/Camin</option>
                <option value="Moto Baixa Cilindrada" ${catAtual === 'Moto Baixa Cilindrada' ? 'selected' : ''}>Moto Baixa</option>
                <option value="Moto Média Cilindrada" ${catAtual === 'Moto Média Cilindrada' ? 'selected' : ''}>Moto Média</option>
                <option value="Moto Alta Cilindrada" ${catAtual === 'Moto Alta Cilindrada' ? 'selected' : ''}>Moto Alta</option>
                <option value="Biz" ${catAtual === 'Biz' ? 'selected' : ''}>Biz</option>
                <option value="Geral" ${catAtual === 'Geral' ? 'selected' : ''}>Geral</option>
            `;

            const ultV = ultPorVei[normalizarChaveNome(v.nome)];
            const dataUltV = ultV ? ultV.data_agendamento : (v.ultimo_data || null);
            const diasV = calcularDiasDesde(dataUltV);
            const recV = classificarRecencia(diasV);
            const dataFmtV = dataUltV ? dataUltV.split('-').reverse().join('/') : null;
            const nomeServV = ultV ? ((ultV.servicos && ultV.servicos.trim()) ? ultV.servicos.trim() : (ultV.descricao || '')) : (v.ultimo_nome || '');
            const infoLavagemHtml = dataFmtV
                ? `<span class="text-[10px] text-gray-500 truncate">Último: <strong class="text-gray-700">${escapeHtml(nomeServV || 'Serviço')}</strong> em ${escapeHtml(dataFmtV)}</span>`
                : `<span class="text-[10px] text-gray-400">Nenhuma lavagem finalizada ainda</span>`;

            const nomeVeiEsc = escapeHtml(v.nome || '');
            const corVeiEsc = escapeHtml(v.cor || '');
            const anoVeiEsc = escapeHtml(v.ano || '');
            const vIdHtml = escapeHtml(v.id);
            const vIdJs = escapeJsAttr(v.id);
            const cliNomeJs = escapeJsAttr(clienteNome);

            lista.innerHTML += `
                <div data-veiculo-id="${vIdHtml}" data-veiculo-nome-antigo="${nomeVeiEsc}" class="cli-veiculo-card bg-white border border-gray-200 rounded-lg p-3 shadow-sm relative transition-all hover:border-blue-300 mb-2">
                    <div class="flex flex-wrap items-center justify-between gap-2 pb-2 mb-2 border-b border-gray-100">
                        ${infoLavagemHtml}
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${recV.badgeClass}">${escapeHtml(recV.label)}</span>
                    </div>
                    <div class="grid grid-cols-12 gap-2 items-end">
                        <div class="col-span-6">
                            <label class="block text-[10px] text-gray-500 uppercase font-bold mb-0.5">Modelo</label>
                            <input type="text" id="cli-edit-vei-nome-${vIdHtml}" value="${nomeVeiEsc}" class="w-full border border-gray-200 rounded px-2 py-1.5 text-xs focus:border-blue-500 outline-none font-medium text-gray-800">
                        </div>
                        <div class="col-span-6">
                            <label class="block text-[10px] text-gray-500 uppercase font-bold mb-0.5">Categoria</label>
                            <select id="cli-edit-vei-categoria-${vIdHtml}" class="w-full border border-gray-200 rounded px-2 py-1.5 text-xs focus:border-blue-500 outline-none font-medium text-gray-800">
                                ${catOptions}
                            </select>
                        </div>
                        <div class="col-span-4">
                            <label class="block text-[10px] text-gray-500 uppercase font-bold mb-0.5">Cor</label>
                            <input type="text" id="cli-edit-vei-cor-${vIdHtml}" value="${corVeiEsc}" class="w-full border border-gray-200 rounded px-2 py-1.5 text-xs focus:border-blue-500 outline-none font-medium text-gray-800">
                        </div>
                        <div class="col-span-4">
                            <label class="block text-[10px] text-gray-500 uppercase font-bold mb-0.5">Ano</label>
                            <input type="text" id="cli-edit-vei-ano-${vIdHtml}" value="${anoVeiEsc}" class="w-full border border-gray-200 rounded px-2 py-1.5 text-xs focus:border-blue-500 outline-none font-medium text-gray-800">
                        </div>
                        <div class="col-span-4 flex justify-end gap-1">
                            <button type="button" onclick="atualizarVeiculoMini('${vIdJs}')" id="btn-salvar-vei-${vIdHtml}" class="bg-blue-50 text-blue-600 hover:bg-blue-100 px-2 py-1.5 rounded transition-colors flex-1 flex justify-center items-center gap-1 border border-blue-100" title="Salvar Alterações">
                                <i class="ph ph-check font-bold text-sm"></i>
                            </button>
                            <button type="button" onclick="deletarVeiculoMini('${vIdJs}', '${cliNomeJs}')" class="bg-red-50 text-red-600 hover:bg-red-100 px-2 py-1.5 rounded transition-colors flex justify-center items-center border border-red-100 w-10" title="Excluir Veículo">
                                <i class="ph ph-trash font-bold text-sm"></i>
                            </button>
                        </div>
                    </div>
                </div>
            `;
        });
    } else {
        container.classList.add('hidden');
        lista.innerHTML = '';
    }
}

async function atualizarVeiculoMini(id) {
    const nome = document.getElementById(`cli-edit-vei-nome-${id}`).value;
    const categoria = document.getElementById(`cli-edit-vei-categoria-${id}`).value;
    const cor = document.getElementById(`cli-edit-vei-cor-${id}`).value;
    const ano = document.getElementById(`cli-edit-vei-ano-${id}`).value;

    if(!nome) {
        await igbAlert('O modelo do veículo é obrigatório.', { titulo: 'Campo obrigatório', tipo: 'warning' });
        return;
    }

    const { error } = await supabaseClient.from('veiculos').update({ nome, categoria, cor, ano }).eq('id', id);

    if (error) {
        console.error(error);
        await igbAlert('Não foi possível atualizar o veículo. Tente novamente.', { titulo: 'Erro ao salvar', tipo: 'danger' });
    } else {
        const btn = document.getElementById(`btn-salvar-vei-${id}`);
        if(btn) {
            btn.classList.remove('bg-blue-50', 'text-blue-600', 'border-blue-100');
            btn.classList.add('bg-green-500', 'text-white', 'border-green-600');
            setTimeout(() => {
                btn.classList.add('bg-blue-50', 'text-blue-600', 'border-blue-100');
                btn.classList.remove('bg-green-500', 'text-white', 'border-green-600');
            }, 1500);
        }
        
        if(typeof loadVeiculos === 'function') loadVeiculos();
        loadClientes();
    }
}

async function deletarVeiculoMini(id, clienteNome) {
    const ok = await igbConfirm('Tem certeza que deseja apagar este veículo do cadastro do cliente?', {
        titulo: 'Excluir veículo',
        tipo: 'danger',
        textoConfirmar: 'Sim, apagar'
    });
    if (ok) {
        await supabaseClient.from('veiculos').update({ apagado: 'S' }).eq('id', id);
        carregarVeiculosDoClienteModal(clienteNome); 
        if(typeof loadVeiculos === 'function') loadVeiculos();
        loadClientes();
    }
}

// ==========================================
// SALVAR, EDITAR, RESUMO KPI, HISTÓRICO E FINANCEIRO
// ==========================================
async function salvarCliente(event) {
    event.preventDefault();

    const telefoneInput = document.getElementById('cli-telefone');
    const telefoneVal = telefoneInput.value;
    const apenasNumeros = telefoneVal.replace(/\D/g, '');

    if (apenasNumeros.length !== 11) {
        await igbAlert('Preencha o telefone corretamente contendo exatos 11 números (DDD + 9 dígitos).\nExemplo: (11) 99999-9999', {
            titulo: 'Telefone inválido',
            tipo: 'warning'
        });
        telefoneInput.focus();
        return;
    }

    const nomeNovo = document.getElementById('cli-nome').value.trim();
    const cliente = {
        nome: nomeNovo,
        telefone: telefoneVal,
        email: document.getElementById('cli-email').value,
        endereco: document.getElementById('cli-endereco').value,
        apagado: 'N'
    };

    if (idEditCliente) {
        await supabaseClient.from('clientes').update(cliente).eq('id', idEditCliente);

        if (nomeEditClienteAntigo && nomeEditClienteAntigo !== nomeNovo) {
            await supabaseClient.from('veiculos').update({ cliente_nome: nomeNovo }).eq('cliente_nome', nomeEditClienteAntigo);
            await supabaseClient.from('agendamentos').update({ cliente_nome: nomeNovo }).eq('cliente_nome', nomeEditClienteAntigo);
            await supabaseClient.from('financeiro').update({ cliente: nomeNovo }).eq('cliente', nomeEditClienteAntigo);
        }

        // Salva automaticamente quaisquer alterações feitas nos veículos vinculados
        const cardsVeiculos = document.querySelectorAll('#cli-lista-veiculos .cli-veiculo-card[data-veiculo-id]');
        for (const card of cardsVeiculos) {
            const vId = card.getAttribute('data-veiculo-id');
            const nomeAntigoVei = card.getAttribute('data-veiculo-nome-antigo') || '';
            const vNome = (document.getElementById(`cli-edit-vei-nome-${vId}`)?.value || '').trim();
            const vCategoria = document.getElementById(`cli-edit-vei-categoria-${vId}`)?.value || 'Hatch/Sedan';
            const vCor = (document.getElementById(`cli-edit-vei-cor-${vId}`)?.value || '').trim();
            const vAno = (document.getElementById(`cli-edit-vei-ano-${vId}`)?.value || '').trim();

            if (vId && vNome) {
                await supabaseClient
                    .from('veiculos')
                    .update({ nome: vNome, categoria: vCategoria, cor: vCor, ano: vAno })
                    .eq('id', vId);

                if (nomeAntigoVei && nomeAntigoVei !== vNome) {
                    await supabaseClient
                        .from('agendamentos')
                        .update({ veiculo: vNome })
                        .eq('cliente_nome', nomeNovo)
                        .eq('veiculo', nomeAntigoVei);
                }
            }
        }

        const novoVeiModelo = document.getElementById('cli-veiculo-modelo').value.trim();
        if(novoVeiModelo) {
            await supabaseClient.from('veiculos').insert([{
                nome: novoVeiModelo,
                categoria: document.getElementById('cli-veiculo-categoria').value,
                cliente_nome: nomeNovo,
                cor: document.getElementById('cli-veiculo-cor').value,
                ano: document.getElementById('cli-veiculo-ano').value,
                status: 'Ativo',
                apagado: 'N'
            }]);
            
            document.getElementById('cli-veiculo-modelo').value = "";
            document.getElementById('cli-veiculo-categoria').value = "Hatch/Sedan";
            document.getElementById('cli-veiculo-cor').value = "";
            document.getElementById('cli-veiculo-ano').value = "";
            document.getElementById('cli-novo-veiculo-form').classList.add('hidden');
        }

    } else {
        await supabaseClient.from('clientes').insert([cliente]);
        
        const novoVeiModelo = document.getElementById('cli-veiculo-modelo').value.trim();
        if(novoVeiModelo) {
            await supabaseClient.from('veiculos').insert([{
                nome: novoVeiModelo,
                categoria: document.getElementById('cli-veiculo-categoria').value,
                cliente_nome: nomeNovo,
                cor: document.getElementById('cli-veiculo-cor').value,
                ano: document.getElementById('cli-veiculo-ano').value,
                status: 'Ativo',
                apagado: 'N'
            }]);
        }
    }

    closeModal('modal-cliente');
    loadClientes();
    if(typeof loadVeiculos === 'function') loadVeiculos();
    if(typeof loadFinanceiro === 'function') loadFinanceiro();
    if(typeof loadAgendamentos === 'function') loadAgendamentos();
}

function preencherResumoPanelCliente(cliResumo) {
    const badgeStatus = document.getElementById('cli-modal-badge-status');
    const resumoCards = document.getElementById('cli-modal-resumo-cards');
    const quickActions = document.getElementById('cli-modal-quick-actions');

    if (!cliResumo) return;
    if (resumoCards) resumoCards.classList.remove('hidden');
    if (quickActions) quickActions.classList.remove('hidden');

    if (badgeStatus) {
        badgeStatus.className = `px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${cliResumo.recencia.badgeClass}`;
        badgeStatus.innerText = cliResumo.recencia.label;
        badgeStatus.classList.remove('hidden');
    }

    const elDias = document.getElementById('cli-kpi-dias');
    const elUltData = document.getElementById('cli-kpi-ultima-data');
    if (elDias) elDias.innerText = cliResumo.recencia.label;
    if (elUltData) {
        if (cliResumo.ultimoAgendamento && cliResumo.ultimoAgendamento.data_agendamento) {
            const dataFmt = cliResumo.ultimoAgendamento.data_agendamento.split('-').reverse().join('/');
            elUltData.innerText = `Em ${dataFmt}`;
        } else {
            elUltData.innerText = 'Nenhum serviço finalizado';
        }
    }

    const elQtd = document.getElementById('cli-kpi-qtd-servicos');
    const elFreq = document.getElementById('cli-kpi-frequencia');
    if (elQtd) elQtd.innerText = `${cliResumo.qtdServicos}`;
    if (elFreq) {
        elFreq.innerText = cliResumo.frequenciaMediaDias
            ? `Retorna a cada ~${cliResumo.frequenciaMediaDias}d`
            : (cliResumo.qtdServicos === 1 ? '1ª visita registrada' : 'Sem histórico');
    }

    const elTotal = document.getElementById('cli-kpi-total-gasto');
    const elTicket = document.getElementById('cli-kpi-ticket');
    if (elTotal) elTotal.innerText = formatarNumeroParaMoeda(cliResumo.totalInvestido || 0);
    if (elTicket) elTicket.innerText = `Ticket médio: ${formatarNumeroParaMoeda(cliResumo.ticketMedio || 0)}`;

    const elPend = document.getElementById('cli-kpi-pendencias');
    const elPendQtd = document.getElementById('cli-kpi-pendencias-qtd');
    if (elPend && elPendQtd) {
        if (cliResumo.pendenciasValor > 0) {
            elPend.innerText = formatarNumeroParaMoeda(cliResumo.pendenciasValor);
            elPend.className = 'block text-sm font-bold text-red-600 mt-0.5';
            elPendQtd.innerText = `${cliResumo.pendenciasQtd} ${cliResumo.pendenciasQtd === 1 ? 'conta em aberto' : 'contas em aberto'}`;
        } else {
            elPend.innerText = 'Em dia';
            elPend.className = 'block text-sm font-bold text-green-600 mt-0.5';
            elPendQtd.innerText = 'Nenhuma conta em aberto';
        }
    }
}

async function editarCliente(id) {
    const { data } = await supabaseClient.from('clientes').select('*').eq('id', id).single();
    
    if (data) {
        idEditCliente = id;
        nomeEditClienteAntigo = data.nome;
        document.getElementById('titulo-modal-cliente').innerText = data.nome || 'Painel do Cliente';
        
        document.getElementById('cli-nome').value = data.nome;
        document.getElementById('cli-telefone').value = data.telefone;
        document.getElementById('cli-email').value = data.email || '';
        document.getElementById('cli-endereco').value = data.endereco || '';
        
        document.getElementById('cli-veiculo-modelo').value = "";
        document.getElementById('cli-veiculo-categoria').value = "Hatch/Sedan";
        document.getElementById('cli-veiculo-cor').value = "";
        document.getElementById('cli-veiculo-ano').value = "";
        document.getElementById('cli-novo-veiculo-form').classList.add('hidden');

        document.getElementById('cli-tabs-nav').classList.remove('hidden');
        switchCliTab('dados');

        const cliCache = clientesEnriquecidosCache.find(c => String(c.id) === String(id)) || {
            ...data,
            veiculos: [],
            ultimoAgendamento: null,
            diasSemVir: null,
            recencia: classificarRecencia(null),
            qtdServicos: 0,
            totalInvestido: 0,
            ticketMedio: 0,
            frequenciaMediaDias: null,
            pendenciasValor: 0,
            pendenciasQtd: 0
        };
        preencherResumoPanelCliente(cliCache);
        
        await carregarVeiculosDoClienteModal(data.nome);
        carregarHistoricoCliente(data.nome);
        carregarFinanceiroCliente(data.nome);

        document.getElementById('modal-cliente').classList.remove('hidden');
    }
}

async function carregarHistoricoCliente(clienteNome) {
    const lista = document.getElementById('cli-lista-agendamentos');
    lista.innerHTML = '<div class="flex justify-center p-4"><i class="ph ph-spinner animate-spin text-2xl text-gray-400"></i></div>';
    
    const { data } = await supabaseClient
        .from('agendamentos')
        .select('*')
        .eq('cliente_nome', clienteNome)
        .eq('apagado', 'N')
        .order('data_agendamento', { ascending: false })
        .order('horario', { ascending: false });
        
    if(data && data.length > 0) {
        lista.innerHTML = '';
        data.forEach(ag => {
            let dataFormatada = ag.data_agendamento ? ag.data_agendamento.split('-').reverse().join('/') : '-';
            let badgeClass = "bg-gray-100 text-gray-600";
            if(ag.status === 'Finalizado') badgeClass = "bg-[#ebf8ee] text-[#4ade80]";
            else if(ag.status === 'Cancelado') badgeClass = "bg-[#faeaea] text-[#b95756]";
            else if(ag.status === 'Em Andamento') badgeClass = "bg-[#fcf8e3] text-[#c0ca33]";
            else if(ag.status === 'Orçamento') badgeClass = "bg-[#f3e8ff] text-purple-600";
            else badgeClass = "bg-[#eaeffc] text-[#6185eb]"; 
            
            const agIdJs = escapeJsAttr(ag.id);
            const agDataJs = escapeJsAttr(ag.data_agendamento || '');
            const agStatusJs = escapeJsAttr(ag.status || '');
            
            lista.innerHTML += `
                <div onclick="abrirLancamentoAgendamentoDoCliente('${agIdJs}', '${agDataJs}', '${agStatusJs}')" title="Clique para abrir e editar em Agendamentos" class="cli-lancamento-card flex justify-between items-center gap-3 p-4 bg-white border border-gray-100 hover:border-blue-300 hover:shadow-md rounded-xl shadow-sm mb-3 cursor-pointer transition-all group">
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2 mb-1">
                            <span class="text-sm font-bold text-gray-900 group-hover:text-blue-600 transition-colors">${escapeHtml(dataFormatada)}</span>
                            <span class="text-xs text-gray-400 font-medium">${escapeHtml((ag.horario || '--:--').substring(0,5))}</span>
                            <i class="ph ph-arrow-square-out text-xs text-gray-300 group-hover:text-blue-500 transition-colors"></i>
                        </div>
                        <p class="text-sm font-bold text-gray-700">${escapeHtml(ag.descricao || '-')}</p>
                        ${ag.servicos ? `<p class="text-[11px] text-gray-500 mt-0.5"><i class="ph ph-wrench text-gray-400"></i> ${escapeHtml(ag.servicos)}</p>` : ''}
                        <p class="text-xs text-gray-500 mt-1"><i class="ph ph-car text-gray-400"></i> ${escapeHtml(ag.veiculo || 'Sem veículo')} &nbsp;|&nbsp; <strong class="text-gray-800">${formatarNumeroParaMoeda(ag.valor_total || 0)}</strong></p>
                    </div>
                    <div class="flex items-center gap-2 shrink-0">
                        <button type="button" onclick="event.stopPropagation(); abrirReciboAgendamento('${agIdJs}')" class="p-1.5 rounded-lg text-gray-400 hover:text-purple-600 hover:bg-gray-50 transition-colors" title="Gerar Recibo"><i class="ph ph-receipt text-lg"></i></button>
                        <span class="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider ${badgeClass}">${escapeHtml(ag.status || '')}</span>
                    </div>
                </div>
            `;
        });
    } else {
        lista.innerHTML = `
            <div class="text-center py-8">
                <i class="ph ph-calendar-blank text-4xl text-gray-300 mb-2 block"></i>
                <p class="text-xs text-gray-500">Nenhum serviço ou orçamento no histórico.</p>
            </div>`;
    }
}

async function carregarFinanceiroCliente(clienteNome) {
    const lista = document.getElementById('cli-lista-financeiro');
    if (!lista) return;
    lista.innerHTML = '<div class="flex justify-center p-4"><i class="ph ph-spinner animate-spin text-2xl text-gray-400"></i></div>';

    const { data } = await supabaseClient
        .from('financeiro')
        .select('*')
        .eq('cliente', clienteNome)
        .eq('apagado', 'N')
        .order('vencimento', { ascending: false });

    if (!data || data.length === 0) {
        lista.innerHTML = `
            <div class="text-center py-8">
                <i class="ph ph-currency-dollar text-4xl text-gray-300 mb-2 block"></i>
                <p class="text-xs text-gray-500">Nenhum lançamento financeiro registrado para este cliente.</p>
            </div>`;
        return;
    }

    let totalPagoOuBaixado = 0;
    let totalPendente = 0;
    data.forEach(f => {
        if (f.tipo === 'pagar') return;
        const vt = parseFloat(f.valor_total || 0);
        const vp = parseFloat(f.valor_pago || 0);
        if (f.baixado === 'S' || f.status === 'Pago') {
            totalPagoOuBaixado += vp > 0 ? vp : vt;
        } else {
            totalPendente += Math.max(0, vt - vp);
        }
    });

    let html = `
        <div class="grid grid-cols-2 gap-3 mb-3">
            <div class="bg-white border border-gray-200 rounded-xl p-3 flex items-center justify-between">
                <span class="text-xs text-gray-500">Recebido / Baixado</span>
                <span class="text-sm font-bold text-green-600">${formatarNumeroParaMoeda(totalPagoOuBaixado)}</span>
            </div>
            <div class="bg-white border border-gray-200 rounded-xl p-3 flex items-center justify-between">
                <span class="text-xs text-gray-500">Em Aberto</span>
                <span class="text-sm font-bold ${totalPendente > 0 ? 'text-red-600' : 'text-gray-700'}">${formatarNumeroParaMoeda(totalPendente)}</span>
            </div>
        </div>
    `;

    data.forEach(f => {
        const vencFmt = f.vencimento ? f.vencimento.split('-').reverse().join('/') : '-';
        let statusLbl = f.status || 'Pendente';
        let badge = statusLbl === 'Pago' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700';
        if (f.baixado === 'S') {
            statusLbl = 'Baixado';
            badge = 'bg-blue-100 text-blue-700';
        }
        const corValor = f.tipo === 'pagar' ? 'text-red-600' : 'text-green-600';

        const fIdJs = escapeJsAttr(f.id);
        const fTipoJs = escapeJsAttr(f.tipo || 'receber');
        const fBaixadoJs = escapeJsAttr(f.baixado || 'N');
        const fAgenIdJs = escapeJsAttr(f.agendamento_id || '');
        const tituloCliqueFin = f.agendamento_id
            ? 'Clique para abrir e editar no Financeiro (ou use o ícone de calendário para ir ao Agendamento)'
            : 'Clique para abrir e editar no Financeiro';

        html += `
            <div onclick="abrirLancamentoFinanceiroDoCliente('${fIdJs}', '${fTipoJs}', '${fBaixadoJs}')" title="${tituloCliqueFin}" class="cli-lancamento-card flex justify-between items-center gap-3 p-4 bg-white border border-gray-100 hover:border-blue-300 hover:shadow-md rounded-xl shadow-sm cursor-pointer transition-all group">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2 mb-0.5">
                        <span class="text-xs font-bold text-gray-900 group-hover:text-blue-600 transition-colors">${escapeHtml(vencFmt)}</span>
                        <span class="px-1.5 py-0.5 rounded bg-gray-100 text-[10px] text-gray-600 font-bold">${escapeHtml(f.categoria || 'Avulso')}</span>
                        ${f.parcela && f.parcela !== '1/1' ? `<span class="text-[10px] text-gray-400">Parc. ${escapeHtml(f.parcela)}</span>` : ''}
                        <i class="ph ph-arrow-square-out text-xs text-gray-300 group-hover:text-blue-500 transition-colors"></i>
                    </div>
                    <p class="text-sm font-bold text-gray-800 truncate">${escapeHtml(f.descricao || '-')}</p>
                    <p class="text-[11px] text-gray-500 mt-0.5">${escapeHtml(f.forma_pagamento || 'A Combinar')} &nbsp;|&nbsp; Pago: ${formatarNumeroParaMoeda(f.valor_pago || 0)}</p>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                    <span class="text-sm font-bold ${corValor}">${formatarNumeroParaMoeda(f.valor_total || 0)}</span>
                    <span class="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider ${badge}">${escapeHtml(statusLbl)}</span>
                    ${f.agendamento_id ? `<button type="button" onclick="event.stopPropagation(); abrirLancamentoAgendamentoDoCliente('${fAgenIdJs}', '', '')" class="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-gray-50 transition-colors" title="Abrir Agendamento vinculado"><i class="ph ph-calendar-check text-lg"></i></button>` : ''}
                    <button type="button" onclick="event.stopPropagation(); abrirRecibo('${fIdJs}')" class="p-1.5 rounded-lg text-gray-400 hover:text-purple-600 hover:bg-gray-50 transition-colors" title="Gerar Recibo"><i class="ph ph-receipt text-lg"></i></button>
                </div>
            </div>
        `;
    });

    lista.innerHTML = html;
}

async function deletarCliente(id) {
    const ok = await igbConfirm('Tem certeza que deseja apagar este cliente?', {
        titulo: 'Excluir cliente',
        tipo: 'danger',
        textoConfirmar: 'Sim, apagar'
    });
    if (ok) {
        await supabaseClient.from('clientes').update({ apagado: 'S' }).eq('id', id);
        loadClientes();
    }
}

// ==========================================
// AÇÕES RÁPIDAS: WHATSAPP PERSONALIZADO, MODELOS EDITÁVEIS E NOVO AGENDAMENTO
// ==========================================
const STORAGE_KEY_WPP_TEMPLATES = 'igb_whatsapp_templates_v1';
var wppTemplateAtivoId = 'auto';

const WPP_FAIXAS_AUTO_META = [
    { key: 'sem_servicos', label: 'Sem histórico', badgeClass: 'bg-gray-100 text-gray-600' },
    { key: 'em_dia', label: 'Em Dia (<15d)', badgeClass: 'bg-green-100 text-green-700' },
    { key: '15', label: '+15 Dias (15–29d)', badgeClass: 'bg-sky-100 text-sky-700' },
    { key: '30', label: '+30 Dias (30–44d)', badgeClass: 'bg-yellow-100 text-yellow-700' },
    { key: '45', label: '+45 Dias (45–59d)', badgeClass: 'bg-orange-100 text-orange-700' },
    { key: '60', label: '+60 Dias', badgeClass: 'bg-red-100 text-red-700' }
];

const WPP_CORES_BOTAO = {
    green: 'bg-green-100 text-green-700 hover:bg-green-200',
    blue: 'bg-blue-100 text-blue-700 hover:bg-blue-200',
    yellow: 'bg-yellow-100 text-yellow-700 hover:bg-yellow-200',
    purple: 'bg-purple-100 text-purple-700 hover:bg-purple-200',
    orange: 'bg-orange-100 text-orange-700 hover:bg-orange-200',
    red: 'bg-red-100 text-red-700 hover:bg-red-200',
    gray: 'bg-gray-100 text-gray-700 hover:bg-gray-200'
};

function obterTemplatesPadraoWhatsapp() {
    return {
        auto: {
            sem_servicos: 'Olá {nome}, tudo bem? Aqui é da IGB Estética Automotiva! Estamos à disposição para cuidar do {veiculo} e montar um orçamento ou agendamento para você.',
            em_dia: 'Olá {nome}, tudo bem? Passando para saber se está tudo certo com o {veiculo} após o último serviço aqui na IGB Estética Automotiva! Qualquer coisa é só chamar.',
            '15': 'Olá {nome}, tudo bem? Já faz {dias} dias desde o último cuidado com o {veiculo} aqui na IGB Estética Automotiva! Que tal agendarmos uma lavagem de manutenção essa semana?',
            '30': 'Olá {nome}, tudo bem? Já se passaram {dias} dias desde o último serviço no {veiculo}! Vamos agendar um horário na IGB Estética Automotiva para deixá-lo renovado de novo?',
            '45': 'Olá {nome}, tudo bem? Faz {dias} dias desde a última vez que cuidamos do {veiculo} aqui na IGB Estética Automotiva! Temos horários disponíveis essa semana — quer reservar o seu?',
            '60': 'Olá {nome}, tudo bem? Faz um tempinho ({dias} dias) desde o último serviço no {veiculo} aqui na IGB Estética Automotiva! Sentimos sua falta por aqui — vamos agendar o retorno do {veiculo}?'
        },
        atalhos: [
            {
                id: 'pos',
                nome: 'Pós-serviço',
                cor: 'blue',
                texto: 'Olá {nome}, tudo bem? Passando para saber o que achou do último serviço no {veiculo} aqui na IGB Estética Automotiva! Qualquer detalhe, estamos à disposição.'
            },
            {
                id: 'retorno',
                nome: 'Retorno',
                cor: 'yellow',
                texto: 'Olá {nome}, tudo bem? Estamos com horários disponíveis essa semana na IGB Estética Automotiva! Vamos agendar um cuidado especial para o {veiculo}?'
            }
        ]
    };
}

function carregarTemplatesWhatsapp() {
    const padrao = obterTemplatesPadraoWhatsapp();
    try {
        const salvo = localStorage.getItem(STORAGE_KEY_WPP_TEMPLATES);
        if (!salvo) return padrao;
        const parsed = JSON.parse(salvo);
        return {
            auto: { ...padrao.auto, ...(parsed.auto || {}) },
            atalhos: Array.isArray(parsed.atalhos) ? parsed.atalhos : padrao.atalhos
        };
    } catch (e) {
        console.warn('Não foi possível ler modelos de WhatsApp salvos:', e);
        return padrao;
    }
}

function salvarTemplatesWhatsappStorage(dados) {
    try {
        localStorage.setItem(STORAGE_KEY_WPP_TEMPLATES, JSON.stringify(dados));
    } catch (e) {
        console.error('Erro ao salvar modelos de WhatsApp:', e);
    }
}

function interpolarTemplateWhatsapp(templateTexto, dadosCtx) {
    const { primeiroNome, nomeCompleto, refVeiculo, modeloLimpo, dias } = dadosCtx;
    const diasStr = (dias !== null && dias !== undefined) ? String(dias) : 'alguns';
    return String(templateTexto || '')
        .replace(/\{nome_completo\}/gi, nomeCompleto)
        .replace(/\{nome\}/gi, primeiroNome)
        .replace(/\{veiculo\}/gi, refVeiculo)
        .replace(/\{modelo\}/gi, modeloLimpo)
        .replace(/\{dias\}/gi, diasStr);
}

function obterContextoDinamicoWhatsapp(ctx) {
    const nomeCompleto = (ctx.nome || 'Cliente').trim();
    const primeiroNome = nomeCompleto.split(/\s+/)[0] || 'Cliente';
    const selVei = document.getElementById('wpp-veiculo-select');
    const temSelectVei = selVei && !document.getElementById('wpp-veiculo-wrapper')?.classList.contains('hidden') && selVei.value;
    const veiculoEscolhido = temSelectVei ? selVei.value : (ctx.veiculoPadrao || 'seu veículo');
    const refVeiculo = veiculoEscolhido === 'seu veículo' ? 'seu veículo' : `seu ${veiculoEscolhido}`;

    const veiObj = temSelectVei
        ? (ctx.veiculos || []).find(v => normalizarChaveNome(v.nome) === normalizarChaveNome(selVei.value))
        : null;
    const dias = veiObj ? veiObj.diasSemLavar : ctx.diasSemVir;

    const recAtiva = veiObj ? veiObj.recencia : ctx.recencia;
    const badge = document.getElementById('wpp-cli-badge');
    if (badge && recAtiva) {
        badge.className = `px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${recAtiva.badgeClass}`;
        badge.innerText = recAtiva.label;
    }

    return {
        primeiroNome,
        nomeCompleto,
        refVeiculo,
        modeloLimpo: veiculoEscolhido,
        dias,
        faixa: recAtiva ? recAtiva.faixa : classificarRecencia(dias).faixa
    };
}

function gerarMensagemWhatsapp(ctx, modo = 'auto') {
    const dadosCtx = obterContextoDinamicoWhatsapp(ctx);
    const modelos = carregarTemplatesWhatsapp();

    if (modo === 'auto' || !modo) {
        const textoAuto = modelos.auto[dadosCtx.faixa] || modelos.auto.sem_servicos;
        return interpolarTemplateWhatsapp(textoAuto, dadosCtx);
    }

    if (String(modo).startsWith('auto:')) {
        const faixaChave = String(modo).slice(5);
        const textoFaixa = modelos.auto[faixaChave] || modelos.auto.sem_servicos;
        return interpolarTemplateWhatsapp(textoFaixa, dadosCtx);
    }

    const atalho = (modelos.atalhos || []).find(t => String(t.id) === String(modo));
    if (atalho) {
        return interpolarTemplateWhatsapp(atalho.texto, dadosCtx);
    }

    const textoFallback = modelos.auto[dadosCtx.faixa] || modelos.auto.sem_servicos;
    return interpolarTemplateWhatsapp(textoFallback, dadosCtx);
}

function renderizarBotoesTemplatesWhatsapp() {
    const container = document.getElementById('wpp-templates-botoes');
    if (!container) return;

    const modelos = carregarTemplatesWhatsapp();
    const ringAtivo = 'ring-2 ring-offset-1 ring-green-500';

    let html = `
        <button type="button" onclick="aplicarTemplateWhatsapp('auto')" class="text-[11px] px-2.5 py-1 rounded-lg bg-green-100 text-green-700 hover:bg-green-200 font-bold transition-all flex items-center gap-1 ${wppTemplateAtivoId === 'auto' ? ringAtivo : ''}" title="Escolhe automaticamente o modelo pela faixa de dias sem retorno">
            <i class="ph ph-sparkle text-xs"></i> Automática
        </button>
    `;

    (modelos.atalhos || []).forEach(tpl => {
        const corCls = WPP_CORES_BOTAO[tpl.cor] || WPP_CORES_BOTAO.blue;
        const isAtivo = String(wppTemplateAtivoId) === String(tpl.id);
        const idJs = escapeJsAttr(tpl.id);
        html += `
            <button type="button" onclick="aplicarTemplateWhatsapp('${idJs}')" class="text-[11px] px-2.5 py-1 rounded-lg ${corCls} font-bold transition-all ${isAtivo ? 'ring-2 ring-offset-1 ring-blue-500' : ''}">
                ${escapeHtml(tpl.nome)}
            </button>
        `;
    });

    container.innerHTML = html;
}

function renderizarListaGerenciarTemplatesWhatsapp() {
    const container = document.getElementById('wpp-lista-templates-gerenciar');
    if (!container) return;

    const modelos = carregarTemplatesWhatsapp();
    const padrao = obterTemplatesPadraoWhatsapp();

    let htmlAtalhos = '';
    if (!modelos.atalhos || modelos.atalhos.length === 0) {
        htmlAtalhos = `<div class="text-center py-4 bg-gray-50 border border-dashed border-gray-200 rounded-xl text-xs text-gray-400">Nenhuma mensagem pronta cadastrada. Clique em <strong>+ Nova Mensagem</strong> para criar.</div>`;
    } else {
        modelos.atalhos.forEach(tpl => {
            const corCls = WPP_CORES_BOTAO[tpl.cor] || WPP_CORES_BOTAO.blue;
            const idJs = escapeJsAttr(tpl.id);
            htmlAtalhos += `
                <div class="bg-white border border-gray-200 rounded-xl p-3 flex items-start justify-between gap-3">
                    <div class="min-w-0 flex-1">
                        <div class="flex items-center gap-2 mb-1">
                            <span class="px-2 py-0.5 rounded-md text-[10px] font-bold ${corCls}">${escapeHtml(tpl.nome)}</span>
                        </div>
                        <p class="text-xs text-gray-600 leading-relaxed whitespace-pre-wrap break-words">${escapeHtml(tpl.texto)}</p>
                    </div>
                    <div class="flex items-center gap-1 shrink-0">
                        <button type="button" onclick="usarTemplateDoGerenciador('${idJs}')" class="p-1.5 rounded-lg text-gray-400 hover:text-green-600 hover:bg-gray-50 transition-colors" title="Usar esta mensagem"><i class="ph ph-paper-plane-right text-base"></i></button>
                        <button type="button" onclick="abrirFormTemplateWhatsapp('${idJs}')" class="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-gray-50 transition-colors" title="Editar modelo"><i class="ph ph-pencil-simple text-base"></i></button>
                        <button type="button" onclick="excluirTemplateWhatsapp('${idJs}')" class="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-gray-50 transition-colors" title="Excluir modelo"><i class="ph ph-trash text-base"></i></button>
                    </div>
                </div>
            `;
        });
    }

    let htmlAuto = '';
    WPP_FAIXAS_AUTO_META.forEach(meta => {
        const textoAtual = modelos.auto[meta.key] || padrao.auto[meta.key] || '';
        const foiEditado = textoAtual.trim() !== (padrao.auto[meta.key] || '').trim();
        const keyJs = escapeJsAttr(`auto:${meta.key}`);
        const rawKeyJs = escapeJsAttr(meta.key);
        htmlAuto += `
            <div class="bg-white border border-gray-200 rounded-xl p-3 flex items-start justify-between gap-3">
                <div class="min-w-0 flex-1">
                    <div class="flex items-center gap-2 mb-1">
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${meta.badgeClass}">${escapeHtml(meta.label)}</span>
                        ${foiEditado ? '<span class="text-[10px] text-blue-600 font-bold">Editada</span>' : ''}
                    </div>
                    <p class="text-xs text-gray-600 leading-relaxed whitespace-pre-wrap break-words">${escapeHtml(textoAtual)}</p>
                </div>
                <div class="flex items-center gap-1 shrink-0">
                    ${foiEditado ? `<button type="button" onclick="restaurarFaixaAutoWhatsapp('${rawKeyJs}')" class="p-1.5 rounded-lg text-gray-400 hover:text-orange-600 hover:bg-gray-50 transition-colors" title="Restaurar texto original desta faixa"><i class="ph ph-arrow-counter-clockwise text-base"></i></button>` : ''}
                    <button type="button" onclick="abrirFormTemplateWhatsapp('${keyJs}')" class="p-1.5 rounded-lg text-gray-400 hover:text-blue-600 hover:bg-gray-50 transition-colors" title="Editar pré-definição"><i class="ph ph-pencil-simple text-base"></i></button>
                </div>
            </div>
        `;
    });

    container.innerHTML = `
        <div>
            <p class="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-2">Mensagens Prontas (Atalhos)</p>
            <div class="space-y-2">${htmlAtalhos}</div>
        </div>
        <div>
            <p class="text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-2">Pré-definições da Mensagem Automática (por faixa de retorno)</p>
            <div class="space-y-2">${htmlAuto}</div>
        </div>
    `;
}

window.alternarTelaTemplatesWhatsapp = function(abrirGerenciar) {
    const viewEnvio = document.getElementById('wpp-view-envio');
    const viewGerenciar = document.getElementById('wpp-view-gerenciar');
    const footerEnvio = document.getElementById('wpp-footer-envio');
    const titulo = document.getElementById('wpp-modal-titulo');
    const btnToggle = document.getElementById('btn-wpp-toggle-gerenciar');

    if (!viewEnvio || !viewGerenciar) return;

    const estaEmGerenciar = !viewGerenciar.classList.contains('hidden');
    const mostrarGerenciar = typeof abrirGerenciar === 'boolean' ? abrirGerenciar : !estaEmGerenciar;

    if (mostrarGerenciar) {
        viewEnvio.classList.add('hidden');
        if (footerEnvio) footerEnvio.classList.add('hidden');
        viewGerenciar.classList.remove('hidden');
        if (titulo) titulo.innerText = 'Gerenciar Mensagens Prontas';
        if (btnToggle) btnToggle.innerHTML = '<i class="ph ph-arrow-left text-sm"></i><span>Envio</span>';
        renderizarListaGerenciarTemplatesWhatsapp();
    } else {
        fecharFormTemplateWhatsapp();
        viewGerenciar.classList.add('hidden');
        viewEnvio.classList.remove('hidden');
        if (footerEnvio) footerEnvio.classList.remove('hidden');
        if (titulo) titulo.innerText = 'Mensagem de Acompanhamento';
        if (btnToggle) btnToggle.innerHTML = '<i class="ph ph-sliders-horizontal text-sm"></i><span>Modelos</span>';
        renderizarBotoesTemplatesWhatsapp();
    }
};

window.abrirFormTemplateWhatsapp = function(editId = '', textoInicial = '') {
    const box = document.getElementById('wpp-form-template-box');
    const titulo = document.getElementById('wpp-tpl-form-titulo');
    const inputId = document.getElementById('wpp-tpl-edit-id');
    const inputNome = document.getElementById('wpp-tpl-nome');
    const selectCor = document.getElementById('wpp-tpl-cor');
    const inputTexto = document.getElementById('wpp-tpl-texto');
    const nomeWrap = document.getElementById('wpp-tpl-nome-wrap');
    const corWrap = document.getElementById('wpp-tpl-cor-wrap');

    if (!box) return;
    const modelos = carregarTemplatesWhatsapp();

    if (editId && String(editId).startsWith('auto:')) {
        const faixaKey = String(editId).slice(5);
        const meta = WPP_FAIXAS_AUTO_META.find(m => m.key === faixaKey);
        inputId.value = editId;
        titulo.innerText = `Editar Pré-definição Automática — ${meta ? meta.label : faixaKey}`;
        inputNome.value = meta ? `Automática (${meta.label})` : 'Automática';
        inputNome.disabled = true;
        if (nomeWrap) nomeWrap.className = 'col-span-12';
        if (corWrap) corWrap.classList.add('hidden');
        inputTexto.value = modelos.auto[faixaKey] || '';
    } else if (editId) {
        const tpl = (modelos.atalhos || []).find(t => String(t.id) === String(editId));
        if (!tpl) return;
        inputId.value = tpl.id;
        titulo.innerText = 'Editar Mensagem Pronta';
        inputNome.value = tpl.nome || '';
        inputNome.disabled = false;
        if (nomeWrap) nomeWrap.className = 'col-span-8';
        if (corWrap) corWrap.classList.remove('hidden');
        selectCor.value = tpl.cor || 'blue';
        inputTexto.value = tpl.texto || '';
    } else {
        inputId.value = '';
        titulo.innerText = 'Nova Mensagem Pronta';
        inputNome.value = '';
        inputNome.disabled = false;
        if (nomeWrap) nomeWrap.className = 'col-span-8';
        if (corWrap) corWrap.classList.remove('hidden');
        selectCor.value = 'purple';
        inputTexto.value = textoInicial || 'Olá {nome}, tudo bem? ';
    }

    box.classList.remove('hidden');
    if (inputNome.disabled) inputTexto.focus();
    else inputNome.focus();
    box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

window.fecharFormTemplateWhatsapp = function() {
    const box = document.getElementById('wpp-form-template-box');
    if (box) box.classList.add('hidden');
};

window.inserirVariavelTemplateWhatsapp = function(token) {
    const textarea = document.getElementById('wpp-tpl-texto');
    if (!textarea) return;
    const inicio = textarea.selectionStart ?? textarea.value.length;
    const fim = textarea.selectionEnd ?? textarea.value.length;
    const antes = textarea.value.slice(0, inicio);
    const depois = textarea.value.slice(fim);
    textarea.value = antes + token + depois;
    const novaPos = inicio + token.length;
    textarea.focus();
    textarea.setSelectionRange(novaPos, novaPos);
};

window.salvarTemplateWhatsapp = async function() {
    const editId = (document.getElementById('wpp-tpl-edit-id')?.value || '').trim();
    const nome = (document.getElementById('wpp-tpl-nome')?.value || '').trim();
    const cor = document.getElementById('wpp-tpl-cor')?.value || 'blue';
    const texto = (document.getElementById('wpp-tpl-texto')?.value || '').trim();

    if (!texto) {
        await igbAlert('Digite o texto da mensagem antes de salvar.', { titulo: 'Texto obrigatório', tipo: 'warning' });
        document.getElementById('wpp-tpl-texto')?.focus();
        return;
    }

    const modelos = carregarTemplatesWhatsapp();

    if (editId && editId.startsWith('auto:')) {
        const faixaKey = editId.slice(5);
        modelos.auto[faixaKey] = texto;
        salvarTemplatesWhatsappStorage(modelos);
        fecharFormTemplateWhatsapp();
        renderizarListaGerenciarTemplatesWhatsapp();
        renderizarBotoesTemplatesWhatsapp();
        if (wppTemplateAtivoId === 'auto' && wppContextoAtual) {
            aplicarTemplateWhatsapp('auto');
        }
        return;
    }

    if (!nome) {
        await igbAlert('Informe um nome para este modelo de mensagem.', { titulo: 'Nome obrigatório', tipo: 'warning' });
        document.getElementById('wpp-tpl-nome')?.focus();
        return;
    }

    if (editId) {
        const idx = modelos.atalhos.findIndex(t => String(t.id) === String(editId));
        if (idx >= 0) {
            modelos.atalhos[idx] = { ...modelos.atalhos[idx], nome, cor, texto };
        }
    } else {
        const novoId = `custom_${Date.now()}`;
        modelos.atalhos.push({ id: novoId, nome, cor, texto });
        wppTemplateAtivoId = novoId;
    }

    salvarTemplatesWhatsappStorage(modelos);
    fecharFormTemplateWhatsapp();
    renderizarListaGerenciarTemplatesWhatsapp();
    renderizarBotoesTemplatesWhatsapp();
    if (wppContextoAtual) {
        aplicarTemplateWhatsapp(wppTemplateAtivoId);
    }
};

window.excluirTemplateWhatsapp = async function(id) {
    const ok = await igbConfirm('Deseja excluir esta mensagem pronta?', {
        titulo: 'Excluir modelo',
        tipo: 'danger',
        textoConfirmar: 'Excluir'
    });
    if (!ok) return;
    const modelos = carregarTemplatesWhatsapp();
    modelos.atalhos = (modelos.atalhos || []).filter(t => String(t.id) !== String(id));
    salvarTemplatesWhatsappStorage(modelos);
    if (String(wppTemplateAtivoId) === String(id)) {
        wppTemplateAtivoId = 'auto';
        if (wppContextoAtual) aplicarTemplateWhatsapp('auto');
    }
    renderizarListaGerenciarTemplatesWhatsapp();
    renderizarBotoesTemplatesWhatsapp();
};

window.restaurarFaixaAutoWhatsapp = function(faixaKey) {
    const padrao = obterTemplatesPadraoWhatsapp();
    const modelos = carregarTemplatesWhatsapp();
    if (padrao.auto[faixaKey]) {
        modelos.auto[faixaKey] = padrao.auto[faixaKey];
        salvarTemplatesWhatsappStorage(modelos);
        renderizarListaGerenciarTemplatesWhatsapp();
        if (wppTemplateAtivoId === 'auto' && wppContextoAtual) {
            aplicarTemplateWhatsapp('auto');
        }
    }
};

window.restaurarTemplatesPadraoWhatsapp = async function() {
    const ok = await igbConfirm('Deseja restaurar todas as pré-definições originais? As mensagens personalizadas criadas por você serão removidas.', {
        titulo: 'Restaurar padrões',
        tipo: 'danger',
        textoConfirmar: 'Sim, restaurar'
    });
    if (!ok) return;
    const padrao = obterTemplatesPadraoWhatsapp();
    salvarTemplatesWhatsappStorage(padrao);
    wppTemplateAtivoId = 'auto';
    fecharFormTemplateWhatsapp();
    renderizarListaGerenciarTemplatesWhatsapp();
    renderizarBotoesTemplatesWhatsapp();
    if (wppContextoAtual) aplicarTemplateWhatsapp('auto');
};

window.usarTemplateDoGerenciador = function(id) {
    alternarTelaTemplatesWhatsapp(false);
    aplicarTemplateWhatsapp(id);
};

window.salvarTextoAtualComoTemplateWhatsapp = async function() {
    let texto = (document.getElementById('wpp-mensagem-texto')?.value || '').trim();
    if (!texto) {
        await igbAlert('Digite uma mensagem antes de salvar como modelo.', { titulo: 'Mensagem vazia', tipo: 'warning' });
        return;
    }
    if (wppContextoAtual) {
        const dadosCtx = obterContextoDinamicoWhatsapp(wppContextoAtual);
        if (dadosCtx.refVeiculo && dadosCtx.refVeiculo !== 'seu veículo') {
            texto = texto.split(dadosCtx.refVeiculo).join('{veiculo}');
        }
        if (dadosCtx.primeiroNome && dadosCtx.primeiroNome.length >= 2) {
            const escNome = dadosCtx.primeiroNome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            texto = texto.replace(new RegExp(`\\b${escNome}\\b`, 'g'), '{nome}');
        }
    }
    alternarTelaTemplatesWhatsapp(true);
    abrirFormTemplateWhatsapp('', texto);
};

window.abrirModalWhatsappCliente = async function(clienteId, veiculoPreferido = '') {
    const cli = clientesEnriquecidosCache.find(c => String(c.id) === String(clienteId));
    if (!cli) return;

    const telLimpo = (cli.telefone || '').replace(/\D/g, '');
    if (telLimpo.length < 10) {
        await igbAlert('Este cliente não possui um número de telefone válido cadastrado.', { titulo: 'Telefone ausente', tipo: 'warning' });
        return;
    }

    const veiculoUltimo = veiculoPreferido || cli.ultimoAgendamento?.veiculo || (cli.veiculos[0]?.nome || '');
    wppContextoAtual = {
        nome: cli.nome,
        telefone: cli.telefone,
        telLimpo,
        diasSemVir: cli.diasSemVir,
        recencia: cli.recencia,
        veiculoPadrao: veiculoUltimo,
        veiculos: cli.veiculos || []
    };

    document.getElementById('wpp-cli-nome').innerText = cli.nome;
    document.getElementById('wpp-cli-telefone').innerText = cli.telefone;

    const badge = document.getElementById('wpp-cli-badge');
    if (badge) {
        badge.className = `px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider shrink-0 ${cli.recencia.badgeClass}`;
        badge.innerText = cli.recencia.label;
    }

    const wrapVei = document.getElementById('wpp-veiculo-wrapper');
    const selVei = document.getElementById('wpp-veiculo-select');
    if (wrapVei && selVei) {
        if (wppContextoAtual.veiculos.length > 0) {
            const alvoNorm = normalizarChaveNome(veiculoUltimo);
            selVei.innerHTML = wppContextoAtual.veiculos.map(v => {
                const diasTxt = v.diasSemLavar !== null ? ` (${v.recencia.label})` : ' (Sem lavagem)';
                const isSel = normalizarChaveNome(v.nome) === alvoNorm ? 'selected' : '';
                return `<option value="${escapeHtml(v.nome)}" ${isSel}>${escapeHtml(v.nome)}${escapeHtml(diasTxt)}</option>`;
            }).join('');
            wrapVei.classList.remove('hidden');
        } else {
            selVei.innerHTML = '';
            wrapVei.classList.add('hidden');
        }
    }

    wppTemplateAtivoId = 'auto';
    alternarTelaTemplatesWhatsapp(false);
    aplicarTemplateWhatsapp('auto');
    document.getElementById('modal-whatsapp-cliente').classList.remove('hidden');
};

window.abrirModalWhatsappClienteAtual = function() {
    if (idEditCliente && clientesEnriquecidosCache.some(c => String(c.id) === String(idEditCliente))) {
        window.abrirModalWhatsappCliente(idEditCliente);
        return;
    }
    chamarWhatsappModal();
};

window.aplicarTemplateWhatsapp = function(modo) {
    if (!wppContextoAtual) return;
    wppTemplateAtivoId = modo || 'auto';
    const textarea = document.getElementById('wpp-mensagem-texto');
    if (textarea) {
        textarea.value = gerarMensagemWhatsapp(wppContextoAtual, wppTemplateAtivoId);
    }
    renderizarBotoesTemplatesWhatsapp();
};

window.reaplicarTemplateWhatsappAtivo = function() {
    aplicarTemplateWhatsapp(wppTemplateAtivoId || 'auto');
};

window.fecharModalWhatsappCliente = function() {
    fecharFormTemplateWhatsapp();
    document.getElementById('modal-whatsapp-cliente').classList.add('hidden');
};

window.enviarWhatsappPersonalizado = function() {
    if (!wppContextoAtual || !wppContextoAtual.telLimpo) return;
    const texto = (document.getElementById('wpp-mensagem-texto')?.value || '').trim();
    const url = texto
        ? `https://api.whatsapp.com/send?phone=55${wppContextoAtual.telLimpo}&text=${encodeURIComponent(texto)}`
        : `https://api.whatsapp.com/send?phone=55${wppContextoAtual.telLimpo}`;
    window.open(url, '_blank');
    fecharModalWhatsappCliente();
};

async function chamarWhatsappModal() {
    if (idEditCliente && clientesEnriquecidosCache.some(c => String(c.id) === String(idEditCliente))) {
        window.abrirModalWhatsappCliente(idEditCliente);
        return;
    }
    const telefone = document.getElementById('cli-telefone').value.replace(/\D/g, '');
    if(telefone.length >= 10) {
        window.open(`https://api.whatsapp.com/send?phone=55${telefone}`, '_blank');
    } else {
        await igbAlert('Preencha um número de telefone válido com DDD.', { titulo: 'Telefone inválido', tipo: 'warning' });
    }
}

window.agendarParaClienteAtual = async function() {
    const nomeCliente = (document.getElementById('cli-nome')?.value || nomeEditClienteAntigo || '').trim();
    if (!nomeCliente) return;

    closeModal('modal-cliente');
    if (typeof switchTab === 'function') {
        switchTab('agendamentos', 'AGENDAMENTOS');
    }
    if (typeof openModalAgendamento === 'function') {
        if (typeof idEditAgendamento !== 'undefined') idEditAgendamento = null;
        await openModalAgendamento();
        const selCli = document.getElementById('agen-cliente');
        if (selCli) {
            if (Array.from(selCli.options).some(opt => opt.value === nomeCliente)) {
                selCli.value = nomeCliente;
            }
            if (typeof carregarVeiculosDoCliente === 'function') {
                await carregarVeiculosDoCliente(nomeCliente);
            }
        }
    }
};

window.abrirLancamentoAgendamentoDoCliente = async function(agendamentoId, dataAgendamento, status) {
    if (!agendamentoId) return;

    let dataAlvo = dataAgendamento || '';
    let statusAlvo = status || '';

    // Se chamado via vínculo financeiro (sem data/status), busca os dados para posicionar a tela corretamente
    if (!dataAlvo && !statusAlvo && typeof supabaseClient !== 'undefined' && supabaseClient) {
        const { data: agInfo } = await supabaseClient
            .from('agendamentos')
            .select('data_agendamento, status')
            .eq('id', agendamentoId)
            .maybeSingle();
        if (agInfo) {
            dataAlvo = agInfo.data_agendamento || '';
            statusAlvo = agInfo.status || '';
        }
    }

    closeModal('modal-cliente');

    if (typeof agendamentosInicializado !== 'undefined') agendamentosInicializado = true;
    if (typeof filtroCardAtivo !== 'undefined') filtroCardAtivo = null;

    if (statusAlvo === 'Orçamento' || statusAlvo === 'Orçamento Recusado') {
        if (typeof switchTab === 'function') {
            switchTab('orcamentos', 'ORÇAMENTOS');
        }
        if (typeof editarAgendamento === 'function') {
            await editarAgendamento(agendamentoId);
        }
        return;
    }

    if (typeof currentAgenTab !== 'undefined' && currentAgenTab !== 'lista' && currentAgenTab !== 'grade') currentAgenTab = 'lista';
    if (dataAlvo && dataAlvo.includes('-')) {
        const partes = dataAlvo.split('-').map(Number);
        if (partes.length === 3 && !partes.some(isNaN) && typeof dataAtualFiltro !== 'undefined') {
            dataAtualFiltro = new Date(partes[0], partes[1] - 1, partes[2]);
        }
    }

    if (typeof switchTab === 'function') {
        switchTab('agendamentos', 'AGENDAMENTOS');
    }
    if (typeof atualizarVisualCardsFiltro === 'function') {
        atualizarVisualCardsFiltro();
    }
    if (typeof editarAgendamento === 'function') {
        await editarAgendamento(agendamentoId);
    }
};

window.abrirLancamentoFinanceiroDoCliente = async function(finId, tipo, baixado) {
    if (!finId) return;

    closeModal('modal-cliente');

    const abaAlvo = baixado === 'S' ? 'baixas' : (tipo === 'pagar' ? 'pagar' : 'receber');
    if (typeof tipoFinanceiroAtual !== 'undefined') {
        tipoFinanceiroAtual = abaAlvo;
    }

    if (typeof switchTab === 'function') {
        switchTab('financeiro', 'FINANCEIRO');
    }
    if (typeof switchFinTab === 'function') {
        switchFinTab(abaAlvo);
    }
    if (typeof editarFinanceiro === 'function') {
        await editarFinanceiro(finId);
    }
};
