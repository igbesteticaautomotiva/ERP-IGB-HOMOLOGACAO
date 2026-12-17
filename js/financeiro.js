// ==========================================
// MÓDULO FINANCEIRO
// ==========================================
var baixarAoSalvarFinanceiro = false;
var finServicosSelecionados = [];
const FIN_SERVICOS_DETALHE_KEY = 'igb_fin_servicos_detalhe';

function salvarDetalhesServicosFinanceiroLocal(chave, itens) {
    if (!chave) return;
    try {
        const mapa = JSON.parse(localStorage.getItem(FIN_SERVICOS_DETALHE_KEY) || '{}');
        if (itens && itens.length > 0) {
            mapa[String(chave)] = itens.map(i => ({ nome: i.nome, preco: i.preco, categoria: i.categoria || '' }));
        } else {
            delete mapa[String(chave)];
        }
        localStorage.setItem(FIN_SERVICOS_DETALHE_KEY, JSON.stringify(mapa));
    } catch (e) {}
}

function obterDetalhesServicosFinanceiroLocal(chave) {
    if (!chave) return null;
    try {
        const mapa = JSON.parse(localStorage.getItem(FIN_SERVICOS_DETALHE_KEY) || '{}');
        return mapa[String(chave)] || null;
    } catch (e) {
        return null;
    }
}

window.buscarServicosDetalhados = async function(servicosStr, categoriaHint = null, valorAlvo = 0, itensPreSalvos = null) {
    if (Array.isArray(itensPreSalvos) && itensPreSalvos.length > 0) {
        return itensPreSalvos.map(it => ({
            nome: it.nome,
            preco: (it.preco !== null && it.preco !== undefined && it.preco !== '' && !isNaN(parseFloat(it.preco)))
                ? parseFloat(it.preco)
                : null,
            categoria: it.categoria || categoriaHint || ''
        }));
    }

    if (!servicosStr || !servicosStr.trim()) return [];
    const nomes = servicosStr.split(',').map(s => s.trim()).filter(Boolean);
    if (nomes.length === 0) return [];

    let servicosDb = [];
    if (supabaseClient) {
        try {
            const { data } = await supabaseClient
                .from('servicos')
                .select('nome, preco, categoria')
                .eq('apagado', 'N')
                .in('nome', nomes);
            if (data) servicosDb = data;
        } catch (e) {}
    }

    let categoriaFinal = categoriaHint === 'Outros' ? 'Geral' : categoriaHint;
    if (!categoriaFinal && servicosDb.length > 0) {
        const porCat = {};
        servicosDb.forEach(s => {
            const cat = s.categoria === 'Outros' ? 'Geral' : (s.categoria || 'Geral');
            if (!porCat[cat]) porCat[cat] = { nomes: new Set(), soma: 0 };
            if (!porCat[cat].nomes.has(s.nome)) {
                porCat[cat].nomes.add(s.nome);
                porCat[cat].soma += parseFloat(s.preco || 0);
            }
        });

        let melhorCat = null;
        let melhorQtd = -1;
        let menorDiff = Infinity;
        Object.keys(porCat).forEach(cat => {
            const qtd = porCat[cat].nomes.size;
            const diff = Math.abs(porCat[cat].soma - parseFloat(valorAlvo || 0));
            if (qtd > melhorQtd || (qtd === melhorQtd && diff < menorDiff)) {
                melhorQtd = qtd;
                menorDiff = diff;
                melhorCat = cat;
            }
        });
        categoriaFinal = melhorCat;
    }

    return nomes.map(nome => {
        const encontrado = (categoriaFinal
            ? servicosDb.find(s => s.nome === nome && (s.categoria === categoriaFinal || (categoriaFinal === 'Geral' && s.categoria === 'Outros')))
            : null) || servicosDb.find(s => s.nome === nome);

        return {
            nome,
            preco: encontrado ? parseFloat(encontrado.preco || 0) : null,
            categoria: encontrado ? (encontrado.categoria === 'Outros' ? 'Geral' : encontrado.categoria) : (categoriaFinal || '')
        };
    });
};

function renderResumoServicosFinanceiro() {
    const resumo = document.getElementById('fin-servicos-selecionados-resumo');
    if (!resumo) return;

    if (finServicosSelecionados.length === 0) {
        resumo.classList.add('hidden');
        resumo.innerHTML = '';
        return;
    }

    resumo.classList.remove('hidden');
    resumo.innerHTML = finServicosSelecionados.map((s, idx) => {
        const precoTxt = (s.preco !== null && s.preco !== undefined && !isNaN(s.preco))
            ? ` (${formatarNumeroParaMoeda(s.preco)})`
            : '';
        return `
            <span class="inline-flex items-center gap-1.5 bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold px-2.5 py-1 rounded-full">
                <span>${escapeHtml(s.nome)}${escapeHtml(precoTxt)}</span>
                <button type="button" onclick="removerServicoFinanceiro(${idx})" class="text-blue-500 hover:text-red-600 leading-none" title="Remover serviço">
                    <i class="ph ph-x text-xs"></i>
                </button>
            </span>
        `;
    }).join('');
}

function recalcularValorTotalFinanceiroPorServicos() {
    const total = finServicosSelecionados.reduce((acc, s) => acc + parseFloat(s.preco || 0), 0);
    const inputTotal = document.getElementById('fin-valor-total');
    if (inputTotal) {
        inputTotal.value = formatarNumeroParaMoeda(total);
        if (typeof verificarStatusAutomatico === 'function') verificarStatusAutomatico();
    }
}

window.toggleServicoFinanceiro = function(chk) {
    const nome = chk.value;
    const preco = parseFloat(chk.getAttribute('data-preco') || 0);
    const categoria = chk.getAttribute('data-categoria') || '';

    if (chk.checked) {
        if (!finServicosSelecionados.some(s => s.nome === nome)) {
            finServicosSelecionados.push({ nome, preco, categoria });
        }
    } else {
        finServicosSelecionados = finServicosSelecionados.filter(s => s.nome !== nome);
    }

    renderResumoServicosFinanceiro();
    recalcularValorTotalFinanceiroPorServicos();
};

window.removerServicoFinanceiro = function(idx) {
    const removido = finServicosSelecionados[idx];
    finServicosSelecionados.splice(idx, 1);

    if (removido) {
        document.querySelectorAll('.chk-servico-fin').forEach(chk => {
            if (chk.value === removido.nome) chk.checked = false;
        });
    }

    renderResumoServicosFinanceiro();
    recalcularValorTotalFinanceiroPorServicos();
};

window.carregarServicosFinanceiro = async function(categoria) {
    const listaServicos = document.getElementById('fin-lista-servicos');
    if (!listaServicos) return;

    if (categoria === 'Outros') categoria = 'Geral';
    if (!categoria) {
        listaServicos.innerHTML = '<span class="text-xs text-gray-400">Selecione uma categoria acima para incluir serviços neste lançamento.</span>';
        return;
    }

    listaServicos.innerHTML = '<span class="text-xs text-gray-400">Carregando serviços...</span>';

    const { data: servicos } = await supabaseClient
        .from('servicos')
        .select('nome, preco, categoria')
        .eq('apagado', 'N')
        .eq('status', 'Ativo')
        .eq('categoria', categoria)
        .order('nome');

    if (!servicos || servicos.length === 0) {
        listaServicos.innerHTML = `<span class="text-xs text-gray-400">Nenhum serviço ativo para a categoria: ${categoria}.</span>`;
        return;
    }

    listaServicos.innerHTML = '';
    servicos.forEach(srv => {
        const isChecked = finServicosSelecionados.some(s => s.nome === srv.nome) ? 'checked' : '';
        const nomeEsc = escapeHtml(srv.nome);
        const catEsc = escapeHtml(srv.categoria || categoria);
        listaServicos.innerHTML += `
            <label class="flex items-center gap-2 bg-white border border-gray-200 px-3 py-1.5 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors text-xs w-full md:w-auto">
                <input type="checkbox" class="chk-servico-fin rounded border-gray-300 text-blue-600 focus:ring-blue-500" value="${nomeEsc}" data-preco="${srv.preco}" data-categoria="${catEsc}" onchange="toggleServicoFinanceiro(this)" ${isChecked}>
                <span>${nomeEsc} <span class="text-gray-400">(${formatarNumeroParaMoeda(srv.preco)})</span></span>
            </label>
        `;
    });
};

window.toggleServicosPorCategoriaFinanceiro = function() {
    const selTipo = document.getElementById('fin-categoria');
    const contServicos = document.getElementById('fin-servicos-container');
    if (!selTipo || !contServicos) return;

    if (selTipo.value === 'Agendamento') {
        contServicos.classList.remove('hidden');
    } else {
        contServicos.classList.add('hidden');
    }
};

async function carregarServicosExistentesFinanceiro(registro) {
    finServicosSelecionados = [];
    const selCat = document.getElementById('fin-servicos-categoria');
    const listaServicos = document.getElementById('fin-lista-servicos');

    let catVeiculoHint = null;
    if (registro.agendamento_id && supabaseClient) {
        try {
            const { data: agen } = await supabaseClient
                .from('agendamentos')
                .select('veiculo, cliente_nome')
                .eq('id', registro.agendamento_id)
                .maybeSingle();
            if (agen && agen.veiculo && agen.cliente_nome) {
                const { data: vei } = await supabaseClient
                    .from('veiculos')
                    .select('categoria')
                    .eq('nome', agen.veiculo)
                    .eq('cliente_nome', agen.cliente_nome)
                    .eq('apagado', 'N')
                    .maybeSingle();
                if (vei && vei.categoria) {
                    catVeiculoHint = vei.categoria === 'Outros' ? 'Geral' : vei.categoria;
                }
            }
        } catch (e) {}
    }

    const detalhesLocais = obterDetalhesServicosFinanceiroLocal(registro.id) || obterDetalhesServicosFinanceiroLocal(registro.grupo_id);
    if (registro.servicos && registro.servicos.trim() !== '') {
        const itens = await window.buscarServicosDetalhados(
            registro.servicos,
            catVeiculoHint || detalhesLocais?.[0]?.categoria || null,
            registro.valor_total || 0,
            detalhesLocais
        );
        finServicosSelecionados = itens;
        renderResumoServicosFinanceiro();

        const catInicial = catVeiculoHint || itens.find(i => i.categoria)?.categoria || '';
        if (selCat) selCat.value = catInicial;
        if (catInicial) {
            await window.carregarServicosFinanceiro(catInicial);
        } else if (listaServicos) {
            listaServicos.innerHTML = '<span class="text-xs text-gray-400">Selecione uma categoria acima para adicionar mais serviços.</span>';
        }
    } else {
        renderResumoServicosFinanceiro();
        if (selCat) selCat.value = catVeiculoHint || '';
        if (catVeiculoHint) {
            await window.carregarServicosFinanceiro(catVeiculoHint);
        } else if (listaServicos) {
            listaServicos.innerHTML = '<span class="text-xs text-gray-400">Selecione uma categoria acima para incluir serviços neste lançamento.</span>';
        }
    }
}

function abrirModalNovoFinanceiro() {
    modalActionContext = 'novo';
    baixarAoSalvarFinanceiro = false;
    finServicosSelecionados = [];
    document.getElementById('btn-baixar-fin').classList.add('hidden');
    const selTipoFin = document.getElementById('fin-categoria');
    if (selTipoFin) selTipoFin.value = 'Avulso';
    const selCat = document.getElementById('fin-servicos-categoria');
    if (selCat) selCat.value = '';
    renderResumoServicosFinanceiro();
    const listaServicos = document.getElementById('fin-lista-servicos');
    if (listaServicos) {
        listaServicos.innerHTML = '<span class="text-xs text-gray-400">Selecione uma categoria acima para incluir serviços neste lançamento.</span>';
    }
    toggleServicosPorCategoriaFinanceiro();
    openModal('modal-financeiro');
}

function switchFinTab(tipo) {
    tipoFinanceiroAtual = tipo;
    const tabRec = document.getElementById('tab-receber');
    const tabPag = document.getElementById('tab-pagar');
    const tabBaixas = document.getElementById('tab-baixas');
    const badge = document.getElementById('badge-fin-tipo');
    const btnNovo = document.getElementById('btn-novo-fin');

    tabRec.className = `px-6 py-2 rounded-t-lg text-xs transition-colors ${tipo === 'receber' ? 'tab-active-receber' : 'bg-gray-200 text-gray-600 hover:bg-gray-300'}`;
    tabPag.className = `px-6 py-2 rounded-t-lg text-xs transition-colors ${tipo === 'pagar' ? 'tab-active-pagar' : 'bg-gray-200 text-gray-600 hover:bg-gray-300'}`;
    tabBaixas.className = `px-6 py-2 rounded-t-lg text-xs transition-colors ${tipo === 'baixas' ? 'tab-active-baixas' : 'bg-gray-200 text-gray-600 hover:bg-gray-300'}`;
    
    if (tipo === 'receber') {
        badge.className = 'text-white text-[10px] px-2 py-1 rounded bg-green-500';
        badge.innerText = 'CONTAS A RECEBER';
        btnNovo.classList.remove('hidden');
    } else if (tipo === 'pagar') {
        badge.className = 'text-white text-[10px] px-2 py-1 rounded bg-red-500';
        badge.innerText = 'CONTAS A PAGAR';
        btnNovo.classList.remove('hidden');
    } else {
        badge.className = 'text-white text-[10px] px-2 py-1 rounded bg-blue-500';
        badge.innerText = 'BAIXAS REALIZADAS';
        btnNovo.classList.add('hidden');
    }

    if (typeof supabaseClient !== 'undefined' && supabaseClient) loadFinanceiro(); 
}

function toggleParcelas() {
    const checkbox = document.getElementById('fin-tem-parcelas');
    const inputParcelas = document.getElementById('fin-parcelas');
    const inputIntervalo = document.getElementById('fin-intervalo');
    const selectFormaPagamento = document.getElementById('fin-forma-pagamento');

    if (checkbox.checked) {
        inputParcelas.disabled = false;
        inputParcelas.classList.remove('bg-gray-100', 'text-gray-400');
        inputParcelas.classList.add('bg-white');
        inputParcelas.value = 2; 
        inputParcelas.min = 2;
        
        inputIntervalo.disabled = false;
        inputIntervalo.classList.remove('bg-gray-100', 'text-gray-400');
        inputIntervalo.classList.add('bg-white');

        selectFormaPagamento.value = 'Cartão de Crédito'; 
    } else {
        inputParcelas.disabled = true;
        inputParcelas.classList.add('bg-gray-100', 'text-gray-400');
        inputParcelas.classList.remove('bg-white');
        inputParcelas.value = 1;
        inputParcelas.min = 1;

        inputIntervalo.disabled = true;
        inputIntervalo.classList.add('bg-gray-100', 'text-gray-400');
        inputIntervalo.classList.remove('bg-white');
        inputIntervalo.value = 30;
    }
}

function toggleGrupo(gId) {
    const rows = document.querySelectorAll(`.grupo-child-${gId}`);
    const icon = document.getElementById(`icon-${gId}`);
    let isHidden = false;
    
    rows.forEach(row => {
        if(row.classList.contains('hidden')) {
            row.classList.remove('hidden');
            isHidden = true;
        } else {
            row.classList.add('hidden');
        }
    });
    
    if(isHidden) {
        if (icon) icon.classList.replace('ph-caret-right', 'ph-caret-down');
    } else {
        if (icon) icon.classList.replace('ph-caret-down', 'ph-caret-right');
    }
}

window.toggleGrupoMobile = function(gId) {
    const box = document.getElementById(`mob-grupo-child-${gId}`);
    const icon = document.getElementById(`mob-icon-${gId}`);
    if (!box) return;
    const vaiAbrir = box.classList.contains('hidden');
    if (vaiAbrir) {
        box.classList.remove('hidden');
        if (icon) icon.classList.replace('ph-caret-right', 'ph-caret-down');
    } else {
        box.classList.add('hidden');
        if (icon) icon.classList.replace('ph-caret-down', 'ph-caret-right');
    }
};

async function darBaixa(id, novoStatusBaixa, valorTotalStr) {
    let updateData = { baixado: novoStatusBaixa };
    if (novoStatusBaixa === 'S') {
        updateData.status = 'Pago';
        updateData.valor_pago = parseFloat(valorTotalStr);
    }
    await supabaseClient.from('financeiro').update(updateData).eq('id', id);
    loadFinanceiro();
}

async function darBaixaGrupo(gId, novoStatusBaixa) {
    const { data } = await supabaseClient.from('financeiro').select('id, valor_total').eq('grupo_id', gId).eq('apagado', 'N');
    if (data) {
        for (let p of data) {
            let updateData = { baixado: novoStatusBaixa };
            if (novoStatusBaixa === 'S') {
                updateData.status = 'Pago';
                updateData.valor_pago = p.valor_total;
            }
            await supabaseClient.from('financeiro').update(updateData).eq('id', p.id);
        }
        loadFinanceiro();
    }
}

async function loadFinanceiro() {
    if (!supabaseClient) return;
    const { data: todos, error: errAll } = await supabaseClient.from('financeiro').select('*').eq('apagado', 'N');
    if (!errAll && todos) atualizarResumos(todos);

    let query = supabaseClient.from('financeiro').select('*').eq('apagado', 'N').order('vencimento', { ascending: true });
    
    if (tipoFinanceiroAtual === 'baixas') {
        query = query.eq('baixado', 'S');
    } else {
        query = query.eq('tipo', tipoFinanceiroAtual).eq('baixado', 'N');
    }

    const { data, error } = await query;
    if (error) return console.error('Erro', error);

    const tbody = document.getElementById('tabela-financeiro-body');
    const mobileBox = document.getElementById('cards-financeiro-mobile');
    tbody.innerHTML = '';
    if (mobileBox) mobileBox.innerHTML = '';
    document.getElementById('pesquisa-financeiro').value = '';

    if (data.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="10" class="py-12 text-center text-gray-400">
                    <div class="flex flex-col items-center justify-center">
                        <i class="ph ph-folder-open text-4xl mb-3 text-gray-300"></i>
                        <p>Nenhuma informação cadastrada.</p>
                    </div>
                </td>
            </tr>
        `;
        if (mobileBox) {
            mobileBox.innerHTML = `<div class="bg-white rounded-2xl border border-gray-100 p-8 text-center text-gray-400 shadow-sm"><i class="ph ph-folder-open text-4xl mb-2 text-gray-300 block"></i><p class="text-sm">Nenhuma informação cadastrada.</p></div>`;
        }
        return;
    }

    const grupos = {};
    data.forEach(item => {
        const gId = item.grupo_id || item.id;
        if(!grupos[gId]) grupos[gId] = [];
        grupos[gId].push(item);
    });

    let htmlMobile = '';

    Object.keys(grupos).forEach(gId => {
        const itens = grupos[gId];
        itens.sort((a, b) => new Date(a.vencimento) - new Date(b.vencimento));
        
        const numParcelas = itens.length;
        const baseItem = itens[0];

        if (numParcelas === 1) {
            const item = baseItem;
            let displayStatus = item.status;
            let badgeCor = item.status === 'Pago' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700';
            let corValor = item.tipo === 'receber' ? 'text-green-600' : 'text-red-600';
            let iconeTipo = item.tipo === 'receber' ? '<i class="ph ph-arrow-circle-up text-green-500 mr-1"></i>' : '<i class="ph ph-arrow-circle-down text-red-500 mr-1"></i>';
            
            if (item.baixado === 'S') {
                displayStatus = 'Baixado';
                badgeCor = 'bg-blue-100 text-blue-700';
            }

            let servicosRow = item.servicos ? `<span class="block text-[10px] text-gray-500 uppercase mt-0.5 truncate max-w-[200px]" title="${escapeHtml(item.servicos)}">${escapeHtml(item.servicos)}</span>` : '';
            const itemIdJs = escapeJsAttr(item.id);
            const vencFmt = escapeHtml(item.vencimento ? item.vencimento.split('-').reverse().join('/') : '-');
            const valTotFmt = `R$ ${parseFloat(item.valor_total || 0).toFixed(2).replace('.', ',')}`;
            const valPagoFmt = `R$ ${parseFloat(item.valor_pago || 0).toFixed(2).replace('.', ',')}`;

            tbody.innerHTML += `
                <tr class="border-b border-gray-50 hover:bg-gray-50 transition-colors">
                    <td class="py-3 px-4 text-center"></td>
                    <td class="py-3 px-4 text-gray-900">${vencFmt}</td>
                    <td class="py-3 px-4 text-center">
                        <span class="px-2 py-1 rounded bg-gray-100 text-[10px] font-bold text-gray-600 border border-gray-200 whitespace-nowrap">
                            ${escapeHtml(item.categoria || 'Avulso')}
                        </span>
                    </td>
                    <td class="py-3 px-4">
                        <span class="font-medium text-gray-900 block">${escapeHtml(item.descricao || '-')}</span>
                        ${servicosRow}
                    </td>
                    <td class="py-3 px-4 text-gray-500">${escapeHtml(item.cliente || '-')}</td>
                    <td class="py-3 px-2 text-gray-500 text-center">${escapeHtml(item.parcela || '1/1')}</td>
                    <td class="py-3 px-4 font-bold ${corValor} flex items-center">${tipoFinanceiroAtual === 'baixas' ? iconeTipo : ''} ${valTotFmt}</td>
                    <td class="py-3 px-4 text-gray-500">${valPagoFmt}</td>
                    <td class="py-3 px-4"><span class="px-2 py-1 rounded text-[10px] ${badgeCor} font-bold tracking-wide">${escapeHtml(displayStatus)}</span></td>
                    <td class="py-3 px-4 text-center whitespace-nowrap">
                        <button onclick="abrirRecibo('${itemIdJs}')" title="Gerar Recibo" class="mx-1 text-gray-400 hover:text-purple-600 transition-colors"><i class="ph ph-receipt text-lg"></i></button>
                        <button onclick="darBaixa('${itemIdJs}', '${item.baixado === 'S' ? 'N' : 'S'}', '${escapeJsAttr(item.valor_total)}')" title="${item.baixado === 'S' ? 'Estornar Baixa' : 'Dar Baixa (Receber/Pagar)'}" class="mx-1 ${item.baixado === 'S' ? 'text-blue-500 hover:text-blue-700' : 'text-green-500 hover:text-green-700'} transition-colors"><i class="ph ${item.baixado === 'S' ? 'ph-arrow-u-up-left' : 'ph-check-circle'} text-lg"></i></button>
                        <button onclick="editarFinanceiro('${itemIdJs}')" title="Editar" class="text-gray-400 hover:text-blue-600 mx-1 transition-colors"><i class="ph ph-pencil-simple text-lg"></i></button>
                        <button onclick="deletarFinanceiro('${itemIdJs}')" title="Apagar" class="text-gray-400 hover:text-red-600 mx-1 transition-colors"><i class="ph ph-trash text-lg"></i></button>
                    </td>
                </tr>
            `;

            htmlMobile += `
                <div class="mobile-list-card bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="text-xs font-bold text-gray-900">${vencFmt}</span>
                            <span class="px-2 py-0.5 rounded bg-gray-100 text-[10px] font-bold text-gray-600">${escapeHtml(item.categoria || 'Avulso')}</span>
                            ${item.parcela && item.parcela !== '1/1' ? `<span class="text-[10px] text-gray-400 font-bold">Parc. ${escapeHtml(item.parcela)}</span>` : ''}
                        </div>
                        <span class="px-2.5 py-0.5 rounded-lg text-[10px] ${badgeCor} font-bold uppercase tracking-wide shrink-0">${escapeHtml(displayStatus)}</span>
                    </div>

                    <div>
                        <h4 class="font-bold text-gray-900 text-sm">${escapeHtml(item.descricao || '-')}</h4>
                        <p class="text-xs text-gray-500 mt-0.5">${escapeHtml(item.cliente || 'Sem cliente/fornecedor')}</p>
                        ${item.servicos ? `<p class="text-[11px] text-gray-400 mt-0.5">${escapeHtml(item.servicos)}</p>` : ''}
                    </div>

                    <div class="flex items-center justify-between pt-2 border-t border-gray-100">
                        <div>
                            <span class="block text-[10px] text-gray-400 uppercase font-bold">Valor Total</span>
                            <span class="text-base font-bold ${corValor} inline-flex items-center">${tipoFinanceiroAtual === 'baixas' ? iconeTipo : ''}${valTotFmt}</span>
                        </div>
                        <div class="text-right">
                            <span class="block text-[10px] text-gray-400 uppercase font-bold">Pago</span>
                            <span class="text-xs font-bold text-gray-700">${valPagoFmt}</span>
                        </div>
                    </div>

                    <div class="flex items-center gap-1.5 pt-2.5 border-t border-gray-100">
                        <button type="button" onclick="darBaixa('${itemIdJs}', '${item.baixado === 'S' ? 'N' : 'S'}', '${escapeJsAttr(item.valor_total)}')" class="flex-1 py-2 px-2.5 rounded-xl ${item.baixado === 'S' ? 'bg-blue-50 text-blue-600 hover:bg-blue-100' : 'bg-green-100 text-green-700 hover:bg-green-200'} text-xs font-bold flex items-center justify-center gap-1 transition-colors">
                            <i class="ph ${item.baixado === 'S' ? 'ph-arrow-u-up-left' : 'ph-check-circle'} text-base"></i> ${item.baixado === 'S' ? 'Estornar' : 'Baixar'}
                        </button>
                        <button type="button" onclick="abrirRecibo('${itemIdJs}')" class="py-2 px-2.5 rounded-xl bg-purple-50 text-purple-600 hover:bg-purple-100 text-xs font-bold flex items-center justify-center gap-1 transition-colors" title="Gerar Recibo">
                            <i class="ph ph-receipt text-base"></i>
                        </button>
                        <button type="button" onclick="editarFinanceiro('${itemIdJs}')" class="py-2 px-3 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 text-xs font-bold flex items-center justify-center gap-1 transition-colors">
                            <i class="ph ph-pencil-simple text-base"></i> Editar
                        </button>
                        <button type="button" onclick="deletarFinanceiro('${itemIdJs}')" class="py-2 px-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-bold flex items-center justify-center transition-colors" title="Apagar">
                            <i class="ph ph-trash text-base"></i>
                        </button>
                    </div>
                </div>
            `;
        } else {
            const totalValor = itens.reduce((acc, curr) => acc + parseFloat(curr.valor_total), 0);
            const totalPago = itens.reduce((acc, curr) => acc + parseFloat(curr.valor_pago || 0), 0);
            const isGroupBaixado = itens.every(i => i.baixado === 'S');
            
            let statusGrupo = 'Pendente';
            let badgeMaster = 'bg-yellow-100 text-yellow-700';
            let corValorGrupo = baseItem.tipo === 'receber' ? 'text-green-600' : 'text-red-600';
            let iconeTipoGrupo = baseItem.tipo === 'receber' ? '<i class="ph ph-arrow-circle-up text-green-500 mr-1"></i>' : '<i class="ph ph-arrow-circle-down text-red-500 mr-1"></i>';
            
            if (isGroupBaixado) {
                statusGrupo = 'Baixado';
                badgeMaster = 'bg-blue-100 text-blue-700';
            } else if (totalPago >= totalValor) {
                statusGrupo = 'Pago';
                badgeMaster = 'bg-green-100 text-green-700';
            }

            const descMaster = (baseItem.descricao || '-').replace(/ \(Parc\. \d+\/\d+\)$/, '');
            let proxVenc = itens.find(i => i.status !== 'Pago' && i.baixado !== 'S') || itens[itens.length - 1];

            let servicosMasterRow = baseItem.servicos ? `<span class="block text-[10px] text-gray-500 uppercase mt-0.5 truncate max-w-[200px]" title="${escapeHtml(baseItem.servicos)}">${escapeHtml(baseItem.servicos)}</span>` : '';
            const gIdHtml = escapeHtml(gId);
            const gIdJs = escapeJsAttr(gId);
            const proxVencFmt = escapeHtml(proxVenc.vencimento ? proxVenc.vencimento.split('-').reverse().join('/') : '-');
            const totValFmt = `R$ ${totalValor.toFixed(2).replace('.', ',')}`;
            const totPagoFmt = `R$ ${totalPago.toFixed(2).replace('.', ',')}`;

            tbody.innerHTML += `
                <tr class="border-b border-gray-100 bg-gray-100/60 hover:bg-gray-100 transition-colors cursor-pointer" onclick="toggleGrupo('${gIdJs}')">
                    <td class="py-3 px-4 text-center"><i id="icon-${gIdHtml}" class="ph ph-caret-right text-gray-500 text-lg transition-transform"></i></td>
                    <td class="py-3 px-4 text-gray-900 font-bold">${proxVencFmt}</td>
                    <td class="py-3 px-4 text-center">
                        <span class="px-2 py-1 rounded bg-gray-200 text-[10px] font-bold text-gray-700 whitespace-nowrap">
                            ${escapeHtml(baseItem.categoria || 'Avulso')}
                        </span>
                    </td>
                    <td class="py-3 px-4">
                        <span class="font-bold text-gray-900 block">${escapeHtml(descMaster)}</span>
                        ${servicosMasterRow}
                    </td>
                    <td class="py-3 px-4 text-gray-700">${escapeHtml(baseItem.cliente || '-')}</td>
                    <td class="py-3 px-2 text-gray-700 text-center font-bold">${numParcelas}x</td>
                    <td class="py-3 px-4 font-bold ${corValorGrupo} flex items-center">${tipoFinanceiroAtual === 'baixas' ? iconeTipoGrupo : ''} ${totValFmt}</td>
                    <td class="py-3 px-4 text-gray-700 font-bold">${totPagoFmt}</td>
                    <td class="py-3 px-4"><span class="px-2 py-1 rounded text-[10px] ${badgeMaster} font-bold tracking-wide">${escapeHtml(statusGrupo)}</span></td>
                    <td class="py-3 px-4 text-center whitespace-nowrap" onclick="event.stopPropagation()">
                        <button onclick="abrirReciboGrupo('${gIdJs}')" title="Gerar Recibo do Grupo" class="mx-1 text-gray-400 hover:text-purple-600 transition-colors"><i class="ph ph-receipt text-lg"></i></button>
                        <button onclick="darBaixaGrupo('${gIdJs}', '${isGroupBaixado ? 'N' : 'S'}')" title="${isGroupBaixado ? 'Estornar Baixa do Grupo' : 'Dar Baixa em todas as parcelas listadas'}" class="mx-1 ${isGroupBaixado ? 'text-blue-500 hover:text-blue-700' : 'text-green-500 hover:text-green-700'} transition-colors"><i class="ph ${isGroupBaixado ? 'ph-arrow-u-up-left' : 'ph-check-circle'} text-lg"></i></button>
                        <button onclick="editarGrupo('${gIdJs}')" title="Editar informações do grupo" class="text-gray-400 hover:text-blue-600 mx-1 transition-colors"><i class="ph ph-pencil-simple text-lg"></i></button>
                        <button onclick="deletarGrupo('${gIdJs}')" title="Apagar lançamento completo" class="text-gray-400 hover:text-red-600 mx-1 transition-colors"><i class="ph ph-trash text-lg"></i></button>
                    </td>
                </tr>
            `;

            let htmlParcelasMob = '';
            itens.forEach(item => {
                let displayStatusP = item.status;
                let badgeCorP = item.status === 'Pago' ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700';
                let corValorP = item.tipo === 'receber' ? 'text-green-600' : 'text-red-600';
                
                if (item.baixado === 'S') {
                    displayStatusP = 'Baixado';
                    badgeCorP = 'bg-blue-100 text-blue-700';
                }

                const numParcelaText = item.parcela ? item.parcela.split('/')[0] : '1';
                const descParcela = `Parcela ${numParcelaText}`;
                const subIdJs = escapeJsAttr(item.id);
                const subVencFmt = escapeHtml(item.vencimento ? item.vencimento.split('-').reverse().join('/') : '-');
                const subValFmt = `R$ ${parseFloat(item.valor_total || 0).toFixed(2).replace('.', ',')}`;

                tbody.innerHTML += `
                    <tr class="border-b border-gray-50 bg-white hidden grupo-child-${gIdHtml} hover:bg-gray-50 transition-colors">
                        <td class="py-2 px-4 text-right"><i class="ph ph-arrow-elbow-down-right text-gray-300 text-lg"></i></td>
                        <td class="py-2 px-4 text-gray-500 text-sm">${subVencFmt}</td>
                        <td class="py-2 px-4 text-center text-gray-400">-</td>
                        <td class="py-2 px-4 text-gray-600 font-medium text-sm pl-8">${escapeHtml(descParcela)}</td>
                        <td class="py-2 px-4 text-gray-400 text-sm">-</td>
                        <td class="py-2 px-2 text-gray-500 text-sm text-center">${escapeHtml(item.parcela || '')}</td>
                        <td class="py-2 px-4 font-medium ${corValorP} text-sm">${subValFmt}</td>
                        <td class="py-2 px-4 text-gray-600 text-sm">R$ ${parseFloat(item.valor_pago || 0).toFixed(2).replace('.', ',')}</td>
                        <td class="py-2 px-4"><span class="px-2 py-0.5 rounded text-[10px] ${badgeCorP} font-bold">${escapeHtml(displayStatusP)}</span></td>
                        <td class="py-2 px-4 text-center whitespace-nowrap">
                            <button onclick="abrirRecibo('${subIdJs}')" title="Gerar Recibo" class="mx-1 text-gray-400 hover:text-purple-600 transition-colors"><i class="ph ph-receipt text-sm"></i></button>
                            <button onclick="darBaixa('${subIdJs}', '${item.baixado === 'S' ? 'N' : 'S'}', '${escapeJsAttr(item.valor_total)}')" title="${item.baixado === 'S' ? 'Estornar Baixa' : 'Dar Baixa'}" class="mx-1 ${item.baixado === 'S' ? 'text-blue-500 hover:text-blue-700' : 'text-green-500 hover:text-green-700'} transition-colors"><i class="ph ${item.baixado === 'S' ? 'ph-arrow-u-up-left' : 'ph-check-circle'} text-sm"></i></button>
                            <button onclick="editarFinanceiro('${subIdJs}')" title="Editar parcela" class="text-gray-400 hover:text-blue-600 mx-1 transition-colors"><i class="ph ph-pencil-simple text-sm"></i></button>
                            <button onclick="deletarFinanceiro('${subIdJs}')" title="Apagar parcela" class="text-gray-400 hover:text-red-600 mx-1 transition-colors"><i class="ph ph-trash text-sm"></i></button>
                        </td>
                    </tr>
                `;

                htmlParcelasMob += `
                    <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-100">
                        <div class="min-w-0">
                            <div class="flex items-center gap-1.5">
                                <span class="text-xs font-bold text-gray-800">${escapeHtml(item.parcela || descParcela)}</span>
                                <span class="text-[11px] text-gray-500">${subVencFmt}</span>
                                <span class="px-1.5 py-0.5 rounded text-[9px] font-bold ${badgeCorP}">${escapeHtml(displayStatusP)}</span>
                            </div>
                            <span class="text-xs font-bold ${corValorP} block mt-0.5">${subValFmt}</span>
                        </div>
                        <div class="flex items-center gap-1 shrink-0">
                            <button type="button" onclick="darBaixa('${subIdJs}', '${item.baixado === 'S' ? 'N' : 'S'}', '${escapeJsAttr(item.valor_total)}')" class="p-1.5 rounded-lg ${item.baixado === 'S' ? 'text-blue-600 bg-blue-50' : 'text-green-600 bg-green-100'}" title="${item.baixado === 'S' ? 'Estornar' : 'Dar Baixa'}"><i class="ph ${item.baixado === 'S' ? 'ph-arrow-u-up-left' : 'ph-check-circle'} text-base"></i></button>
                            <button type="button" onclick="abrirRecibo('${subIdJs}')" class="p-1.5 rounded-lg text-purple-600 bg-purple-50" title="Recibo"><i class="ph ph-receipt text-base"></i></button>
                            <button type="button" onclick="editarFinanceiro('${subIdJs}')" class="p-1.5 rounded-lg text-blue-600 bg-blue-50" title="Editar"><i class="ph ph-pencil-simple text-base"></i></button>
                            <button type="button" onclick="deletarFinanceiro('${subIdJs}')" class="p-1.5 rounded-lg text-red-600 bg-red-50" title="Apagar"><i class="ph ph-trash text-base"></i></button>
                        </div>
                    </div>
                `;
            });

            htmlMobile += `
                <div class="mobile-list-card bg-white rounded-2xl border border-gray-200 shadow-sm p-4 space-y-2.5">
                    <div class="flex items-center justify-between gap-2">
                        <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="text-xs font-bold text-gray-900">${proxVencFmt}</span>
                            <span class="px-2 py-0.5 rounded bg-gray-100 text-[10px] font-bold text-gray-600">${escapeHtml(baseItem.categoria || 'Avulso')}</span>
                            <span class="px-2 py-0.5 rounded bg-blue-50 text-blue-600 text-[10px] font-bold">${numParcelas}x</span>
                        </div>
                        <span class="px-2.5 py-0.5 rounded-lg text-[10px] ${badgeMaster} font-bold uppercase tracking-wide shrink-0">${escapeHtml(statusGrupo)}</span>
                    </div>

                    <div>
                        <h4 class="font-bold text-gray-900 text-sm">${escapeHtml(descMaster)}</h4>
                        <p class="text-xs text-gray-500 mt-0.5">${escapeHtml(baseItem.cliente || 'Sem cliente/fornecedor')}</p>
                        ${baseItem.servicos ? `<p class="text-[11px] text-gray-400 mt-0.5">${escapeHtml(baseItem.servicos)}</p>` : ''}
                    </div>

                    <div class="flex items-center justify-between pt-2 border-t border-gray-100">
                        <div>
                            <span class="block text-[10px] text-gray-400 uppercase font-bold">Total (${numParcelas}x)</span>
                            <span class="text-base font-bold ${corValorGrupo} inline-flex items-center">${tipoFinanceiroAtual === 'baixas' ? iconeTipoGrupo : ''}${totValFmt}</span>
                        </div>
                        <div class="text-right">
                            <span class="block text-[10px] text-gray-400 uppercase font-bold">Pago</span>
                            <span class="text-xs font-bold text-gray-700">${totPagoFmt}</span>
                        </div>
                    </div>

                    <button type="button" onclick="toggleGrupoMobile('${gIdJs}')" class="w-full py-1.5 px-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors">
                        <i id="mob-icon-${gIdHtml}" class="ph ph-caret-right text-sm"></i> Ver ${numParcelas} parcelas
                    </button>

                    <div id="mob-grupo-child-${gIdHtml}" class="hidden space-y-2 pt-1">
                        ${htmlParcelasMob}
                    </div>

                    <div class="flex items-center gap-1.5 pt-2.5 border-t border-gray-100">
                        <button type="button" onclick="darBaixaGrupo('${gIdJs}', '${isGroupBaixado ? 'N' : 'S'}')" class="flex-1 py-2 px-2.5 rounded-xl ${isGroupBaixado ? 'bg-blue-50 text-blue-600 hover:bg-blue-100' : 'bg-green-100 text-green-700 hover:bg-green-200'} text-xs font-bold flex items-center justify-center gap-1 transition-colors">
                            <i class="ph ${isGroupBaixado ? 'ph-arrow-u-up-left' : 'ph-check-circle'} text-base"></i> ${isGroupBaixado ? 'Estornar' : 'Baixar Tudo'}
                        </button>
                        <button type="button" onclick="abrirReciboGrupo('${gIdJs}')" class="py-2 px-2.5 rounded-xl bg-purple-50 text-purple-600 hover:bg-purple-100 text-xs font-bold flex items-center justify-center transition-colors" title="Recibo do Grupo">
                            <i class="ph ph-receipt text-base"></i>
                        </button>
                        <button type="button" onclick="editarGrupo('${gIdJs}')" class="py-2 px-3 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 text-xs font-bold flex items-center justify-center gap-1 transition-colors">
                            <i class="ph ph-pencil-simple text-base"></i> Editar
                        </button>
                        <button type="button" onclick="deletarGrupo('${gIdJs}')" class="py-2 px-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-bold flex items-center justify-center transition-colors" title="Apagar Grupo">
                            <i class="ph ph-trash text-base"></i>
                        </button>
                    </div>
                </div>
            `;
        }
    });

    if (mobileBox) mobileBox.innerHTML = htmlMobile;
}

function atualizarResumos(dados) {
    let recBaixado = 0, recPago = 0, recPendente = 0;
    let pagBaixado = 0, pagPago = 0, pagPendente = 0;

    dados.forEach(d => {
        let vTotal = parseFloat(d.valor_total || 0);
        let vPago = parseFloat(d.valor_pago || 0);
        let vPendente = vTotal - vPago;

        if (d.tipo === 'receber') {
            if (d.baixado === 'S') {
                recBaixado += vPago; 
            } else if (d.status === 'Pago') {
                recPago += vPago;
            } else {
                recPendente += vPendente;
            }
        } else {
            if (d.baixado === 'S') {
                pagBaixado += vPago;
            } else if (d.status === 'Pago') {
                pagPago += vPago;
            } else {
                pagPendente += vPendente;
            }
        }
    });

    document.getElementById('resumo-rec-baixado').innerText = formatarNumeroParaMoeda(recBaixado);
    document.getElementById('resumo-rec-pago').innerText = formatarNumeroParaMoeda(recPago);
    document.getElementById('resumo-rec-pendente').innerText = formatarNumeroParaMoeda(recPendente);

    document.getElementById('resumo-pag-baixado').innerText = formatarNumeroParaMoeda(pagBaixado);
    document.getElementById('resumo-pag-pago').innerText = formatarNumeroParaMoeda(pagPago);
    document.getElementById('resumo-pag-pendente').innerText = formatarNumeroParaMoeda(pagPendente);
}

async function sincronizarFinanceiroComAgendamento(agendamentoId, { descricao, servicos, cliente, isParcelaFilha = false, valorTotalForcado = null }) {
    if (!agendamentoId || !supabaseClient) return;

    let valorTotalAgendamento = valorTotalForcado;
    if (valorTotalAgendamento === null || valorTotalAgendamento === undefined) {
        const { data: parcelasAtivas } = await supabaseClient
            .from('financeiro')
            .select('valor_total')
            .eq('agendamento_id', agendamentoId)
            .eq('apagado', 'N');

        if (parcelasAtivas && parcelasAtivas.length > 0) {
            valorTotalAgendamento = Math.round(
                parcelasAtivas.reduce((acc, p) => acc + parseFloat(p.valor_total || 0), 0) * 100
            ) / 100;
        }
    }

    const updateAgendamento = {};
    if (valorTotalAgendamento !== null && valorTotalAgendamento !== undefined) {
        updateAgendamento.valor_total = valorTotalAgendamento;
    }
    if (servicos !== undefined) {
        updateAgendamento.servicos = servicos;
    }
    if (!isParcelaFilha && descricao) {
        updateAgendamento.descricao = descricao;
    }
    if (cliente && cliente.trim() !== '') {
        updateAgendamento.cliente_nome = cliente.trim();
    }

    if (Object.keys(updateAgendamento).length > 0) {
        await supabaseClient.from('agendamentos').update(updateAgendamento).eq('id', agendamentoId);
        if (typeof loadAgendamentos === 'function') loadAgendamentos();
    }
}

async function salvarFinanceiro(event) {
    event.preventDefault();
    const deveBaixar = baixarAoSalvarFinanceiro;
    baixarAoSalvarFinanceiro = false;

    const tipo = document.getElementById('fin-tipo-hidden').value;
    
    const categoria = document.getElementById('fin-categoria').value;
    const descricao = document.getElementById('fin-descricao').value;
    const cliente = document.getElementById('fin-cliente').value;
    const dataBase = document.getElementById('fin-vencimento').value;
    const valorTotalBase = desformatarMoeda(document.getElementById('fin-valor-total').value);
    let valorPagoBase = desformatarMoeda(document.getElementById('fin-valor-pago').value);
    const statusUI = document.getElementById('fin-status').value;
    const forma_pagamento = document.getElementById('fin-forma-pagamento').value;
    const numParcelas = parseInt(document.getElementById('fin-parcelas').value) || 1;
    const intervaloDias = parseInt(document.getElementById('fin-intervalo').value) || 30;

    if ((statusUI === 'Pago' || deveBaixar) && valorPagoBase < valorTotalBase) {
        valorPagoBase = valorTotalBase; 
    }
    const statusFinal = (deveBaixar || valorPagoBase >= valorTotalBase) ? 'Pago' : 'Pendente';

    const servicosAtivos = (categoria === 'Agendamento') ? finServicosSelecionados : [];
    const servicosStr = servicosAtivos.map(s => s.nome).join(', ');

    if (financeiroEmEdicaoId) {
        const isParcelaFilha = modalActionContext === 'editar_parcela';
        const { data: registroAtual } = await supabaseClient
            .from('financeiro')
            .select('agendamento_id')
            .eq('id', financeiroEmEdicaoId)
            .maybeSingle();

        const fin = {
            tipo, categoria, cliente, vencimento: dataBase,
            valor_total: valorTotalBase, valor_pago: valorPagoBase,
            status: statusFinal, forma_pagamento, servicos: servicosStr, apagado: 'N'
        };
        if (deveBaixar) {
            fin.baixado = 'S';
        }
        
        if (!isParcelaFilha) {
            fin.descricao = descricao;
        }

        await supabaseClient.from('financeiro').update(fin).eq('id', financeiroEmEdicaoId);
        salvarDetalhesServicosFinanceiroLocal(financeiroEmEdicaoId, servicosAtivos);

        if (registroAtual && registroAtual.agendamento_id) {
            await sincronizarFinanceiroComAgendamento(registroAtual.agendamento_id, {
                descricao,
                servicos: servicosStr,
                cliente,
                isParcelaFilha
            });
        }
    
    } else if (financeiroEmEdicaoGrupoId) {
        const { data: parcelasAntigas } = await supabaseClient.from('financeiro')
            .select('id, parcela, agendamento_id')
            .eq('grupo_id', financeiroEmEdicaoGrupoId)
            .eq('apagado', 'N')
            .order('vencimento', { ascending: true });
        
        const numParcelasAtuais = parcelasAntigas.length;
        const valorParcela = Math.floor((valorTotalBase / numParcelasAtuais) * 100) / 100;
        const diferenca = Math.round((valorTotalBase - (valorParcela * numParcelasAtuais)) * 100) / 100;

        let [ano, mes, dia] = dataBase.split('-');
        let dataBaseObj = new Date(ano, parseInt(mes) - 1, dia); 
        let saldoRestantePago = Math.round(valorPagoBase * 100) / 100;

        for (let i = 0; i < numParcelasAtuais; i++) {
            let p = parcelasAntigas[i];
            let numIndex = i + 1;
            
            let dataVenc = new Date(dataBaseObj);
            dataVenc.setDate(dataVenc.getDate() + (i * intervaloDias));
            
            let yyyy = dataVenc.getFullYear();
            let mm = String(dataVenc.getMonth() + 1).padStart(2, '0');
            let dd = String(dataVenc.getDate()).padStart(2, '0');
            let vencFormatado = `${yyyy}-${mm}-${dd}`;
            
            let valorAtual = Math.round((valorParcela + (numIndex === 1 ? diferenca : 0)) * 100) / 100;

            let pagoNestaParcela = 0;
            if (saldoRestantePago >= valorAtual) {
                pagoNestaParcela = valorAtual;
                saldoRestantePago = Math.round((saldoRestantePago - valorAtual) * 100) / 100;
            } else if (saldoRestantePago > 0) {
                pagoNestaParcela = saldoRestantePago;
                saldoRestantePago = 0;
            }

            let statusParcela = (deveBaixar || pagoNestaParcela >= valorAtual) ? 'Pago' : 'Pendente';
            let novaDesc = numParcelasAtuais > 1 ? `${descricao} (Parc. ${p.parcela})` : descricao;

            const updateParcela = {
                categoria: categoria,
                descricao: novaDesc,
                servicos: servicosStr,
                cliente: cliente,
                vencimento: vencFormatado,
                valor_total: valorAtual,
                valor_pago: deveBaixar ? valorAtual : pagoNestaParcela,
                status: statusParcela,
                forma_pagamento: forma_pagamento
            };
            if (deveBaixar) {
                updateParcela.baixado = 'S';
            }

            await supabaseClient.from('financeiro').update(updateParcela).eq('id', p.id);
        }
        salvarDetalhesServicosFinanceiroLocal(financeiroEmEdicaoGrupoId, servicosAtivos);

        const agendamentoVinculado = parcelasAntigas.find(p => p.agendamento_id)?.agendamento_id;
        if (agendamentoVinculado) {
            await sincronizarFinanceiroComAgendamento(agendamentoVinculado, {
                descricao,
                servicos: servicosStr,
                cliente,
                isParcelaFilha: false,
                valorTotalForcado: valorTotalBase
            });
        }

    } else {
        const registros = [];
        const grupoId = gerarIdGrupo();
        const valorParcela = Math.floor((valorTotalBase / numParcelas) * 100) / 100;
        const diferenca = Math.round((valorTotalBase - (valorParcela * numParcelas)) * 100) / 100;

        let [ano, mes, dia] = dataBase.split('-');
        let dataBaseObj = new Date(ano, parseInt(mes) - 1, dia);
        let saldoRestantePago = Math.round(valorPagoBase * 100) / 100;

        for(let i = 1; i <= numParcelas; i++) {
            let dataVenc = new Date(dataBaseObj);
            dataVenc.setDate(dataVenc.getDate() + ((i - 1) * intervaloDias));
            
            let yyyy = dataVenc.getFullYear();
            let mm = String(dataVenc.getMonth() + 1).padStart(2, '0');
            let dd = String(dataVenc.getDate()).padStart(2, '0');
            let vencFormatado = `${yyyy}-${mm}-${dd}`;
            
            let valorAtual = Math.round((valorParcela + (i === 1 ? diferenca : 0)) * 100) / 100;

            let pagoNestaParcela = 0;
            if (saldoRestantePago >= valorAtual) {
                pagoNestaParcela = valorAtual;
                saldoRestantePago = Math.round((saldoRestantePago - valorAtual) * 100) / 100;
            } else if (saldoRestantePago > 0) {
                pagoNestaParcela = saldoRestantePago;
                saldoRestantePago = 0;
            }

            let statusParcela = (pagoNestaParcela >= valorAtual) ? 'Pago' : 'Pendente';

            registros.push({
                tipo: tipo,
                categoria: categoria,
                descricao: descricao,
                servicos: servicosStr,
                cliente: cliente,
                vencimento: vencFormatado,
                valor_total: valorAtual,
                valor_pago: pagoNestaParcela, 
                status: statusParcela,
                forma_pagamento: forma_pagamento,
                apagado: 'N',
                baixado: 'N',
                parcela: `${i}/${numParcelas}`,
                grupo_id: grupoId
            });
        }
        const { data: inseridos } = await supabaseClient.from('financeiro').insert(registros).select('id');
        if (servicosAtivos.length > 0) {
            salvarDetalhesServicosFinanceiroLocal(grupoId, servicosAtivos);
            if (inseridos && inseridos.length > 0) {
                inseridos.forEach(reg => salvarDetalhesServicosFinanceiroLocal(reg.id, servicosAtivos));
            }
        }
    }

    closeModal('modal-financeiro');
    loadFinanceiro();
}

async function editarFinanceiro(id) {
    const { data } = await supabaseClient.from('financeiro').select('*').eq('id', id).single();
    if (data) {
        document.getElementById('fin-tipo-hidden').value = data.tipo;
        
        document.getElementById('fin-categoria').value = data.categoria || 'Avulso';
        toggleServicosPorCategoriaFinanceiro();

        const numParcelaText = data.parcela ? data.parcela.split('/')[0] : '1';
        const descInput = document.getElementById('fin-descricao');
        const labelVencimento = document.getElementById('fin-label-vencimento');
        const divParcelamento = document.getElementById('fin-div-parcelamento');

        await carregarServicosExistentesFinanceiro(data);

        if (data.parcela && data.parcela !== '1/1') {
            descInput.value = `Parcela ${numParcelaText}`;
            descInput.disabled = true;
            descInput.classList.add('bg-gray-100', 'text-gray-400');
            
            labelVencimento.innerText = `Vencimento (Parcela ${numParcelaText}) *`;
            divParcelamento.classList.add('hidden');
            
            modalActionContext = 'editar_parcela';
        } else {
            descInput.value = data.descricao;
            descInput.disabled = false;
            descInput.classList.remove('bg-gray-100', 'text-gray-400');
            
            labelVencimento.innerText = 'Vencimento *';
            divParcelamento.classList.remove('hidden');
            
            modalActionContext = 'editar_simples';
        }

        document.getElementById('fin-cliente').value = data.cliente || '';
        document.getElementById('fin-vencimento').value = data.vencimento;
        document.getElementById('fin-valor-total').value = formatarNumeroParaMoeda(data.valor_total);
        document.getElementById('fin-valor-pago').value = formatarNumeroParaMoeda(data.valor_pago || 0);
        
        document.getElementById('fin-status').value = (data.status === 'Baixado' || data.status === 'Pago' || data.baixado === 'S') ? 'Pago' : data.status;
        document.getElementById('fin-forma-pagamento').value = data.forma_pagamento || 'PIX';
        
        document.getElementById('fin-valor-total').disabled = false;
        document.getElementById('fin-valor-pago').disabled = false;
        document.getElementById('fin-vencimento').disabled = false;
        document.getElementById('fin-status').disabled = false;
        document.getElementById('fin-lista-parcelas').classList.add('hidden');
        const btnBaixar = document.getElementById('btn-baixar-fin');
        if (btnBaixar) {
            if (data.baixado === 'S') btnBaixar.classList.add('hidden');
            else btnBaixar.classList.remove('hidden');
        }
        
        financeiroEmEdicaoId = id;
        financeiroEmEdicaoGrupoId = null;
        
        const tituloModal = document.getElementById('titulo-modal-financeiro');
        const isPagar = data.tipo === 'pagar';
        const tipoNome = isPagar ? 'Pagamento' : 'Recebimento';
        const icone = isPagar ? '<i class="ph ph-minus-circle text-2xl text-red-500"></i>' : '<i class="ph ph-plus-circle text-2xl text-green-500"></i>';
        tituloModal.innerHTML = modalActionContext === 'editar_parcela' ? `${icone} Editar Parcela` : `${icone} Editar ${tipoNome}`;
        
        openModal('modal-financeiro');
    }
}

async function editarGrupo(gId) {
    const { data } = await supabaseClient.from('financeiro').select('*').eq('grupo_id', gId).eq('apagado', 'N').order('vencimento', { ascending: true });
    if (data && data.length > 0) {
        const numParcelas = data.length;
        const baseItem = data[0];

        document.getElementById('fin-tipo-hidden').value = baseItem.tipo;
        document.getElementById('fin-categoria').value = baseItem.categoria || 'Avulso';
        toggleServicosPorCategoriaFinanceiro();

        const totalValor = data.reduce((acc, curr) => acc + parseFloat(curr.valor_total), 0);
        const totalPago = data.reduce((acc, curr) => acc + parseFloat(curr.valor_pago || 0), 0);

        const descInput = document.getElementById('fin-descricao');
        descInput.value = baseItem.descricao.replace(/ \(Parc\. \d+\/\d+\)$/, '');
        descInput.disabled = false;
        descInput.classList.remove('bg-gray-100', 'text-gray-400');

        await carregarServicosExistentesFinanceiro({ ...baseItem, valor_total: totalValor });

        document.getElementById('fin-label-vencimento').innerText = 'Vencimento (1ª Parcela) *';
        document.getElementById('fin-div-parcelamento').classList.remove('hidden');

        document.getElementById('fin-cliente').value = baseItem.cliente || '';
        document.getElementById('fin-forma-pagamento').value = baseItem.forma_pagamento || 'PIX';

        document.getElementById('fin-vencimento').value = baseItem.vencimento; 
        document.getElementById('fin-valor-total').value = formatarNumeroParaMoeda(totalValor);
        document.getElementById('fin-valor-pago').value = formatarNumeroParaMoeda(totalPago);
        document.getElementById('fin-status').value = totalPago >= totalValor ? 'Pago' : 'Pendente';

        document.getElementById('fin-valor-total').disabled = false;
        document.getElementById('fin-valor-pago').disabled = false;
        document.getElementById('fin-vencimento').disabled = false;
        document.getElementById('fin-status').disabled = false;

        document.getElementById('fin-tem-parcelas').checked = true;
        document.getElementById('fin-tem-parcelas').disabled = true;
        document.getElementById('fin-parcelas').value = numParcelas;
        document.getElementById('fin-parcelas').disabled = true; 
        
        let intervaloCalc = 30;
        if (data.length > 1) {
            let d1 = new Date(data[0].vencimento + 'T00:00:00'); 
            let d2 = new Date(data[1].vencimento + 'T00:00:00');
            intervaloCalc = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
        }
        document.getElementById('fin-intervalo').value = intervaloCalc;
        document.getElementById('fin-intervalo').disabled = false; 
        document.getElementById('fin-intervalo').classList.remove('bg-gray-100', 'text-gray-400');
        document.getElementById('fin-intervalo').classList.add('bg-white');

        const listaDiv = document.getElementById('fin-lista-parcelas');
        listaDiv.classList.remove('hidden');

        let tableHTML = `<h4 class="text-xs font-bold text-gray-700 mb-2">Parcelas atuais antes de salvar:</h4>
                         <div class="border border-gray-200 rounded overflow-hidden"><table class="w-full text-left text-[11px]">
                         <thead class="bg-gray-50 text-gray-500"><tr><th class="p-2">Parcela</th><th class="p-2">Vencimento</th><th class="p-2">Valor</th><th class="p-2">Status</th></tr></thead><tbody class="divide-y divide-gray-100">`;
        data.forEach(p => {
            let displayStat = p.status;
            let badge = p.status === 'Pago' ? 'text-green-600 bg-green-100' : 'text-yellow-600 bg-yellow-100';
            if (p.baixado === 'S') { displayStat = 'Baixado'; badge = 'text-blue-600 bg-blue-100'; }
            
            tableHTML += `<tr>
                <td class="p-2 font-bold">${p.parcela}</td>
                <td class="p-2">${p.vencimento.split('-').reverse().join('/')}</td>
                <td class="p-2">R$ ${parseFloat(p.valor_total).toFixed(2).replace('.',',')}</td>
                <td class="p-2"><span class="px-1.5 py-0.5 rounded ${badge} font-bold">${displayStat}</span></td>
            </tr>`;
        });
        tableHTML += `</tbody></table></div>`;
        listaDiv.innerHTML = tableHTML;

        financeiroEmEdicaoGrupoId = gId;
        financeiroEmEdicaoId = null;
        modalActionContext = 'editar_mestre';

        const isGroupBaixado = data.every(p => p.baixado === 'S');
        const btnBaixarGrupo = document.getElementById('btn-baixar-fin');
        if (btnBaixarGrupo) {
            if (isGroupBaixado) btnBaixarGrupo.classList.add('hidden');
            else btnBaixarGrupo.classList.remove('hidden');
        }
        
        const tituloModal = document.getElementById('titulo-modal-financeiro');
        const isPagar = baseItem.tipo === 'pagar';
        const tipoNome = isPagar ? 'Pagamento' : 'Recebimento';
        const icone = isPagar ? '<i class="ph ph-minus-circle text-2xl text-red-500"></i>' : '<i class="ph ph-plus-circle text-2xl text-green-500"></i>';
        tituloModal.innerHTML = `${icone} Editar ${tipoNome}`;
        
        openModal('modal-financeiro');
    }
}

async function deletarFinanceiro(id) {
    const ok = await igbConfirm('Tem certeza que deseja apagar esta parcela específica?', {
        titulo: 'Excluir lançamento',
        tipo: 'danger',
        textoConfirmar: 'Sim, apagar'
    });
    if (ok) {
        await supabaseClient.from('financeiro').update({ apagado: 'S' }).eq('id', id);
        loadFinanceiro();
    }
}

async function deletarGrupo(gId) {
    const ok = await igbConfirm('Tem certeza que deseja apagar TODO este lançamento e TODAS as suas parcelas?', {
        titulo: 'Excluir lançamento parcelado',
        tipo: 'danger',
        textoConfirmar: 'Sim, apagar tudo'
    });
    if (ok) {
        await supabaseClient.from('financeiro').update({ apagado: 'S' }).eq('grupo_id', gId);
        loadFinanceiro();
    }
}

function pesquisarFinanceiro() {
    let input = document.getElementById("pesquisa-financeiro").value.toLowerCase();
    let tr = document.getElementById("tabela-financeiro").getElementsByTagName("tr");
    for (let i = 1; i < tr.length; i++) {
        if ((tr[i].textContent || tr[i].innerText).toLowerCase().indexOf(input) > -1) {
            tr[i].style.display = "";
        } else { tr[i].style.display = "none"; }
    }

    document.querySelectorAll('#cards-financeiro-mobile .mobile-list-card').forEach(card => {
        const txt = (card.textContent || card.innerText).toLowerCase();
        card.style.display = txt.indexOf(input) > -1 ? '' : 'none';
    });
}

// -------------------------------------------------------------------------
// FUNÇÕES DO MODAL DE RECIBO (UNIFICADO: FINANCEIRO, AGENDAMENTOS & ORÇAMENTOS)
// -------------------------------------------------------------------------
let reciboNomeArquivo = 'recibo.png';
let reciboTipoAtual = 'receber';
let reciboServicosItens = [];

const RECIBO_PREFS_STORAGE_KEY = 'igb_recibo_campos_prefs';
const RECIBO_LOCAL_STORAGE_KEY = 'igb_recibo_local_padrao';

const RECIBO_CAMPOS_PADRAO = {
    cabecalho: true,
    valor: true,
    cliente: true,
    veiculo: true,
    placa: false,
    descricao: true,
    servicos: true,
    forma: true,
    agendamento: true,
    local: false,
    emissao: true,
    assinatura: true
};

const RECIBO_BLOCOS_MAP = {
    cabecalho: 'rec-bloco-cabecalho',
    valor: 'rec-bloco-valor',
    cliente: 'rec-bloco-cliente',
    veiculo: 'rec-bloco-veiculo',
    placa: 'rec-bloco-placa',
    descricao: 'rec-bloco-descricao',
    servicos: 'rec-linha-servicos',
    forma: 'rec-bloco-forma',
    agendamento: 'rec-bloco-agendamento',
    local: 'rec-bloco-local',
    emissao: 'rec-bloco-emissao',
    assinatura: 'rec-bloco-assinatura'
};

function formatarPrecoItemRecibo(preco) {
    if (preco === null || preco === undefined || preco === '' || isNaN(parseFloat(preco))) {
        return 'Sob Consulta';
    }
    return formatarNumeroParaMoeda(parseFloat(preco));
}

function carregarPreferenciasRecibo() {
    try {
        const salvo = localStorage.getItem(RECIBO_PREFS_STORAGE_KEY);
        if (salvo) return { ...RECIBO_CAMPOS_PADRAO, ...JSON.parse(salvo) };
    } catch (e) {}
    return { ...RECIBO_CAMPOS_PADRAO };
}

function salvarPreferenciasRecibo() {
    try {
        const prefs = carregarPreferenciasRecibo();
        document.querySelectorAll('.chk-recibo-campo').forEach(chk => {
            const campo = chk.getAttribute('data-campo');
            if (campo) {
                prefs[campo] = chk.checked;
            }
        });
        localStorage.setItem(RECIBO_PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch (e) {}
}

function renderServicosPreviewRecibo() {
    const ul = document.getElementById('rec-servicos-lista');
    const tagSem = document.getElementById('tag-sem-servicos');
    if (!ul) return;

    const itensValidos = reciboServicosItens.filter(it => (it.nome || '').trim() !== '');
    if (tagSem) {
        if (itensValidos.length === 0) tagSem.classList.remove('hidden');
        else tagSem.classList.add('hidden');
    }

    if (itensValidos.length === 0) {
        ul.innerHTML = '<li class="text-gray-400 text-xs italic py-1">Nenhum serviço listado.</li>';
        return;
    }

    ul.innerHTML = itensValidos.map(it => {
        const precoStr = formatarPrecoItemRecibo(it.preco);
        return `
            <li class="flex justify-between items-center gap-3 py-1.5 border-b border-gray-200 last:border-0 text-xs">
                <span class="text-gray-800 font-bold leading-snug">• ${escapeHtml(it.nome)}</span>
                <span class="text-gray-900 font-bold whitespace-nowrap shrink-0">${escapeHtml(precoStr)}</span>
            </li>
        `;
    }).join('');
}

function renderServicosEditorRecibo() {
    const editor = document.getElementById('rec-editor-servicos');
    if (!editor) return;

    if (reciboServicosItens.length === 0) {
        editor.innerHTML = '';
        return;
    }

    editor.innerHTML = reciboServicosItens.map((it, idx) => {
        const nomeEsc = escapeHtml(it.nome || '');
        const precoVal = (it.preco !== null && it.preco !== undefined && !isNaN(parseFloat(it.preco)))
            ? formatarNumeroParaMoeda(parseFloat(it.preco))
            : '';
        return `
            <div class="flex items-center gap-1">
                <input type="text" value="${nomeEsc}" placeholder="Serviço" oninput="atualizarServicoRecibo(${idx}, 'nome', this.value)" class="flex-1 min-w-0 border border-gray-200 rounded px-2 py-1 text-[11px] bg-white focus:border-green-600 outline-none">
                <input type="text" value="${precoVal}" placeholder="R$ 0,00" oninput="atualizarServicoRecibo(${idx}, 'preco', this.value, this)" class="w-20 border border-gray-200 rounded px-1.5 py-1 text-[11px] bg-white focus:border-green-600 outline-none">
                <button type="button" onclick="removerServicoRecibo(${idx})" class="text-gray-400 hover:text-red-500 p-0.5 shrink-0" title="Remover item"><i class="ph ph-trash text-xs"></i></button>
            </div>
        `;
    }).join('');
}

window.atualizarServicoRecibo = function(idx, prop, valor, inputEl = null) {
    if (!reciboServicosItens[idx]) return;
    if (prop === 'nome') {
        reciboServicosItens[idx].nome = valor;
    } else if (prop === 'preco') {
        const digitos = String(valor || '').replace(/\D/g, '');
        if (digitos === '') {
            reciboServicosItens[idx].preco = null;
            if (inputEl) inputEl.value = '';
        } else {
            const num = parseFloat(digitos) / 100;
            reciboServicosItens[idx].preco = num;
            if (inputEl) inputEl.value = formatarNumeroParaMoeda(num);
        }
    }
    const chk = document.querySelector('.chk-recibo-campo[data-campo="servicos"]');
    if (chk && !chk.checked && reciboServicosItens.some(i => (i.nome || '').trim() !== '')) {
        chk.checked = true;
    }
    renderServicosPreviewRecibo();
    atualizarVisibilidadeCamposRecibo(false);
};

window.adicionarServicoRecibo = function() {
    reciboServicosItens.push({ nome: '', preco: 0 });
    const chk = document.querySelector('.chk-recibo-campo[data-campo="servicos"]');
    if (chk && !chk.checked) chk.checked = true;
    renderServicosEditorRecibo();
    renderServicosPreviewRecibo();
    atualizarVisibilidadeCamposRecibo(false);
};

window.removerServicoRecibo = function(idx) {
    reciboServicosItens.splice(idx, 1);
    renderServicosEditorRecibo();
    renderServicosPreviewRecibo();
    atualizarVisibilidadeCamposRecibo(false);
};

window.atualizarVisibilidadeCamposRecibo = function(salvar = true) {
    document.querySelectorAll('.chk-recibo-campo').forEach(chk => {
        const campo = chk.getAttribute('data-campo');
        const blocoId = RECIBO_BLOCOS_MAP[campo];
        const blocoEl = blocoId ? document.getElementById(blocoId) : null;
        if (!blocoEl) return;

        if (chk.checked) {
            blocoEl.classList.remove('hidden');
        } else {
            blocoEl.classList.add('hidden');
        }
    });

    if (salvar) salvarPreferenciasRecibo();
};

window.atualizarCampoTextoRecibo = function(campo, valor) {
    const chkCampo = campo === 'titulo' ? 'cabecalho' : campo;
    const chk = document.querySelector(`.chk-recibo-campo[data-campo="${chkCampo}"]`);

    if (campo === 'titulo') {
        const el = document.getElementById('rec-titulo');
        const tituloFallback = reciboTipoAtual === 'orcamento' ? 'ORÇAMENTO' : 'RECIBO DE PAGAMENTO';
        if (el) el.innerText = (valor || '').trim() || tituloFallback;
    } else if (campo === 'valor') {
        const inputEl = document.getElementById('input-rec-valor');
        const digitos = String(valor || '').replace(/\D/g, '');
        const formatado = digitos === '' ? '' : formatarNumeroParaMoeda(parseFloat(digitos) / 100);
        if (inputEl && inputEl.value !== formatado) inputEl.value = formatado;
        const el = document.getElementById('rec-valor');
        if (el) el.innerText = formatado || 'R$ 0,00';
    } else if (campo === 'cliente') {
        const el = document.getElementById('rec-cliente');
        if (el) el.innerText = (valor || '').trim() || 'Não informado';
    } else if (campo === 'veiculo') {
        const el = document.getElementById('rec-veiculo');
        if (el) el.innerText = (valor || '').trim() || '-';
        const tag = document.getElementById('tag-sem-veiculo');
        if (tag) tag.classList.toggle('hidden', (valor || '').trim() !== '');
    } else if (campo === 'placa') {
        const textoLimpo = (valor || '').toUpperCase();
        const inputEl = document.getElementById('input-rec-placa');
        if (inputEl && inputEl.value !== textoLimpo) inputEl.value = textoLimpo;
        const recEl = document.getElementById('rec-placa');
        if (recEl) recEl.innerText = textoLimpo.trim() || '-';
    } else if (campo === 'descricao') {
        const el = document.getElementById('rec-descricao');
        if (el) el.innerText = (valor || '').trim() || '-';
    } else if (campo === 'forma') {
        const el = document.getElementById('rec-forma');
        if (el) el.innerText = (valor || '').trim() || 'PIX / A Combinar';
    } else if (campo === 'agendamento') {
        const el = document.getElementById('rec-agendamento');
        if (el) el.innerText = (valor || '').trim() || '-';
        const tag = document.getElementById('tag-sem-agendamento');
        if (tag) tag.classList.toggle('hidden', (valor || '').trim() !== '');
    } else if (campo === 'local') {
        const recEl = document.getElementById('rec-local');
        if (recEl) recEl.innerText = (valor || '').trim() || '-';
        try {
            localStorage.setItem(RECIBO_LOCAL_STORAGE_KEY, (valor || '').trim());
        } catch (e) {}
    } else if (campo === 'emissao') {
        const el = document.getElementById('rec-data');
        if (el) el.innerText = (valor || '').trim() || '-';
    }

    if (chk && String(valor || '').trim() !== '' && !chk.checked) {
        chk.checked = true;
    }

    atualizarVisibilidadeCamposRecibo(true);
};

window.selecionarTodosCamposRecibo = function() {
    document.querySelectorAll('.chk-recibo-campo').forEach(chk => {
        chk.checked = true;
    });
    atualizarVisibilidadeCamposRecibo(true);
};

window.resetarPadraoCamposRecibo = function() {
    document.querySelectorAll('.chk-recibo-campo').forEach(chk => {
        const campo = chk.getAttribute('data-campo');
        if (campo in RECIBO_CAMPOS_PADRAO) {
            chk.checked = RECIBO_CAMPOS_PADRAO[campo];
        }
    });
    atualizarVisibilidadeCamposRecibo(true);
};

window.preencherEAbrirRecibo = async function(dados) {
    const isPagar = dados.tipo === 'pagar';
    const isOrcamento = dados.tipo === 'orcamento';
    reciboTipoAtual = isOrcamento ? 'orcamento' : (isPagar ? 'pagar' : 'receber');

    const logoImgEl = document.getElementById('rec-logo-img');
    if (logoImgEl && typeof window.IGB_LOGO_BASE64 === 'string') {
        logoImgEl.src = window.IGB_LOGO_BASE64;
    }

    const tituloInicial = dados.titulo || (isOrcamento ? 'ORÇAMENTO' : 'RECIBO DE PAGAMENTO');
    const vTotal = parseFloat(dados.valorTotal || 0);
    const valorFormatado = formatarNumeroParaMoeda(vTotal);
    const clienteInicial = (dados.cliente || '').trim() || 'Não informado';
    const descricaoInicial = (dados.descricao || '').trim() || '-';
    const formaInicial = (dados.formaPagamento || '').trim() || 'PIX / A Combinar';
    const dataEmissaoInicial = dados.dataEmissao || new Date().toLocaleDateString('pt-BR');
    const veiculoTexto = (dados.veiculo || '').trim();
    const agendamentoTexto = (dados.agendamentoDataHora || '').trim();
    const placaInicial = (dados.placa || '').trim().toUpperCase();

    document.getElementById('rec-titulo').innerText = tituloInicial;
    document.getElementById('label-rec-valor').innerText = isOrcamento ? 'Valor Total:' : (isPagar ? 'Valor Pago:' : 'Valor Recebido:');
    document.getElementById('label-rec-cliente').innerText = isOrcamento ? 'Cliente:' : (isPagar ? 'Enviado para:' : 'Recebemos de:');
    document.getElementById('rec-valor').innerText = valorFormatado;
    document.getElementById('rec-cliente').innerText = clienteInicial;
    document.getElementById('rec-descricao').innerText = descricaoInicial;
    document.getElementById('rec-forma').innerText = formaInicial;
    document.getElementById('rec-data').innerText = dataEmissaoInicial;
    document.getElementById('rec-veiculo').innerText = veiculoTexto || '-';
    document.getElementById('rec-agendamento').innerText = agendamentoTexto || '-';
    document.getElementById('rec-placa').innerText = placaInicial || '-';

    // Sincroniza inputs editáveis do painel lateral
    const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setVal('input-rec-titulo', tituloInicial);
    setVal('input-rec-valor', valorFormatado);
    setVal('input-rec-cliente', clienteInicial === 'Não informado' ? '' : clienteInicial);
    setVal('input-rec-veiculo', veiculoTexto);
    setVal('input-rec-placa', placaInicial);
    setVal('input-rec-descricao', descricaoInicial === '-' ? '' : descricaoInicial);
    setVal('input-rec-forma', formaInicial);
    setVal('input-rec-agendamento', agendamentoTexto);
    setVal('input-rec-emissao', dataEmissaoInicial);

    // Local (usa padrão salvo no localStorage ou sugestão enviada, sempre editável no modal)
    let localSalvo = '';
    try {
        localSalvo = localStorage.getItem(RECIBO_LOCAL_STORAGE_KEY) || '';
    } catch (e) {}
    const localInicial = (localSalvo || dados.local || '').trim();
    setVal('input-rec-local', localInicial);
    document.getElementById('rec-local').innerText = localInicial || '-';

    // Carrega serviços detalhados com preço individual filtrado por categoria
    if (Array.isArray(dados.servicosItens) && dados.servicosItens.length > 0) {
        reciboServicosItens = dados.servicosItens.map(it => ({ nome: it.nome, preco: it.preco }));
    } else if (dados.servicos && dados.servicos.trim() !== '') {
        reciboServicosItens = await window.buscarServicosDetalhados(
            dados.servicos,
            dados.categoriaVeiculo || null,
            vTotal
        );
    } else {
        reciboServicosItens = [];
    }

    renderServicosEditorRecibo();
    renderServicosPreviewRecibo();

    // Aplica preferências (nenhum campo fica travado: usuário pode editar e ativar qualquer bloco)
    const prefs = carregarPreferenciasRecibo();
    const temVeiculo = veiculoTexto !== '';
    const temServicos = reciboServicosItens.length > 0;
    const temAgendamento = agendamentoTexto !== '';

    const tagVei = document.getElementById('tag-sem-veiculo');
    if (tagVei) tagVei.classList.toggle('hidden', temVeiculo);
    const tagAgen = document.getElementById('tag-sem-agendamento');
    if (tagAgen) tagAgen.classList.toggle('hidden', temAgendamento);

    document.querySelectorAll('.chk-recibo-campo').forEach(chk => {
        chk.disabled = false;
        const campo = chk.getAttribute('data-campo');
        if (campo === 'veiculo') {
            chk.checked = temVeiculo && (prefs.veiculo !== undefined ? prefs.veiculo : true);
        } else if (campo === 'servicos') {
            chk.checked = temServicos && (prefs.servicos !== undefined ? prefs.servicos : true);
        } else if (campo === 'agendamento') {
            chk.checked = temAgendamento && (prefs.agendamento !== undefined ? prefs.agendamento : true);
        } else if (campo === 'placa') {
            chk.checked = placaInicial !== '' ? true : Boolean(prefs.placa);
        } else {
            chk.checked = prefs[campo] !== undefined ? prefs[campo] : true;
        }
    });

    atualizarVisibilidadeCamposRecibo(false);

    const nomeCliArquivo = (dados.cliente || 'Avulso').replace(/\s+/g, '_');
    reciboNomeArquivo = isOrcamento
        ? `Orcamento_IGB_${nomeCliArquivo}.png`
        : `Recibo_IGB_${nomeCliArquivo}.png`;

    document.getElementById('modal-recibo').classList.remove('hidden');
};

async function montarDadosExtrasReciboFinanceiro(registroBase) {
    let infoVeiculo = '';
    let placaVeiculo = '';
    let categoriaVeiculo = null;
    let dataHoraAgendamento = '';
    let localSugestao = '';
    let servicosTexto = (registroBase.servicos || '').trim();

    if (registroBase.agendamento_id) {
        try {
            const { data: agen } = await supabaseClient
                .from('agendamentos')
                .select('*')
                .eq('id', registroBase.agendamento_id)
                .maybeSingle();

            if (agen) {
                if (!servicosTexto && agen.servicos) servicosTexto = agen.servicos;
                if (agen.data_agendamento) {
                    const dataFmt = agen.data_agendamento.split('-').reverse().join('/');
                    const horaIni = agen.horario ? agen.horario.substring(0, 5) : '';
                    const horaFim = agen.horario_fim ? ` até ${agen.horario_fim.substring(0, 5)}` : '';
                    dataHoraAgendamento = horaIni ? `${dataFmt} às ${horaIni}${horaFim}` : dataFmt;
                }
                if (agen.veiculo) {
                    let partesVei = [agen.veiculo];
                    if (agen.cor_veiculo) partesVei.push(agen.cor_veiculo);
                    if (agen.ano_veiculo) partesVei.push(agen.ano_veiculo);
                    infoVeiculo = partesVei.join(' | ');
                    if (agen.placa_veiculo || agen.placa) {
                        placaVeiculo = agen.placa_veiculo || agen.placa;
                    }
                }
            }
        } catch (e) {}
    }

    if (infoVeiculo && registroBase.cliente) {
        try {
            const modeloBase = infoVeiculo.split(' | ')[0];
            const { data: vei } = await supabaseClient
                .from('veiculos')
                .select('*')
                .eq('nome', modeloBase)
                .eq('cliente_nome', registroBase.cliente)
                .eq('apagado', 'N')
                .maybeSingle();

            if (vei) {
                let partesVei = [vei.nome];
                if (vei.cor) partesVei.push(vei.cor);
                if (vei.ano) partesVei.push(vei.ano);
                if (partesVei.length > infoVeiculo.split(' | ').length) {
                    infoVeiculo = partesVei.join(' | ');
                }
                if (!placaVeiculo && vei.placa) placaVeiculo = vei.placa;
                if (vei.categoria) categoriaVeiculo = vei.categoria === 'Outros' ? 'Geral' : vei.categoria;
            }
        } catch (e) {}
    }

    if (registroBase.cliente) {
        try {
            const { data: cli } = await supabaseClient
                .from('clientes')
                .select('endereco')
                .eq('nome', registroBase.cliente)
                .eq('apagado', 'N')
                .maybeSingle();
            if (cli && cli.endereco) localSugestao = cli.endereco;
        } catch (e) {}
    }

    const detalhesLocais = obterDetalhesServicosFinanceiroLocal(registroBase.id) || obterDetalhesServicosFinanceiroLocal(registroBase.grupo_id);
    if (!categoriaVeiculo && detalhesLocais?.[0]?.categoria) {
        categoriaVeiculo = detalhesLocais[0].categoria;
    }

    return {
        infoVeiculo,
        placaVeiculo,
        categoriaVeiculo,
        dataHoraAgendamento,
        localSugestao,
        servicosTexto,
        detalhesLocais
    };
}

window.abrirRecibo = async function(id) {
    try {
        const { data, error } = await supabaseClient.from('financeiro').select('*').eq('id', id).single();
        
        if (error) {
            console.error("Erro ao buscar recibo no banco:", error);
            await igbAlert('Não foi possível carregar os dados deste recibo.', { titulo: 'Erro ao carregar', tipo: 'danger' });
            return;
        }

        if (data) {
            const extras = await montarDadosExtrasReciboFinanceiro(data);
            await window.preencherEAbrirRecibo({
                tipo: data.tipo || 'receber',
                valorTotal: data.valor_total || 0,
                cliente: data.cliente || 'Não informado',
                descricao: data.descricao || '-',
                servicos: extras.servicosTexto,
                servicosItens: extras.detalhesLocais,
                categoriaVeiculo: extras.categoriaVeiculo,
                formaPagamento: data.forma_pagamento || 'PIX / A Combinar',
                veiculo: extras.infoVeiculo,
                placa: extras.placaVeiculo,
                agendamentoDataHora: extras.dataHoraAgendamento,
                local: extras.localSugestao
            });
        }
    } catch(e) {
        console.error("Erro interno no JavaScript ao abrir recibo:", e);
    }
};

window.abrirReciboGrupo = async function(gId) {
    try {
        const { data, error } = await supabaseClient
            .from('financeiro')
            .select('*')
            .eq('grupo_id', gId)
            .eq('apagado', 'N')
            .order('vencimento', { ascending: true });

        if (error || !data || data.length === 0) {
            console.error("Erro ao buscar grupo para recibo:", error);
            await igbAlert('Não foi possível carregar os dados deste lançamento para o recibo.', { titulo: 'Erro ao carregar', tipo: 'danger' });
            return;
        }

        const baseItem = data[0];
        const totalGrupo = data.reduce((acc, p) => acc + parseFloat(p.valor_total || 0), 0);
        const descLimpa = (baseItem.descricao || '-').replace(/ \(Parc\. \d+\/\d+\)$/, '');
        const formaBase = baseItem.forma_pagamento || 'PIX / A Combinar';
        const formaGrupo = data.length > 1 ? `${formaBase} (${data.length}x)` : formaBase;

        const extras = await montarDadosExtrasReciboFinanceiro(baseItem);
        await window.preencherEAbrirRecibo({
            tipo: baseItem.tipo || 'receber',
            valorTotal: totalGrupo,
            cliente: baseItem.cliente || 'Não informado',
            descricao: descLimpa,
            servicos: extras.servicosTexto,
            servicosItens: extras.detalhesLocais,
            categoriaVeiculo: extras.categoriaVeiculo,
            formaPagamento: formaGrupo,
            veiculo: extras.infoVeiculo,
            placa: extras.placaVeiculo,
            agendamentoDataHora: extras.dataHoraAgendamento,
            local: extras.localSugestao
        });
    } catch (e) {
        console.error("Erro interno ao abrir recibo do grupo:", e);
    }
};

function fecharRecibo() {
    document.getElementById('modal-recibo').classList.add('hidden');
}

function dispararDownloadCanvasPNG(canvas, nomeArquivo) {
    if (canvas.toBlob) {
        canvas.toBlob((blob) => {
            if (!blob) {
                const imgData = canvas.toDataURL('image/png');
                const link = document.createElement('a');
                link.href = imgData;
                link.download = nomeArquivo;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                return;
            }
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = nomeArquivo;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            setTimeout(() => URL.revokeObjectURL(url), 1500);
        }, 'image/png');
    } else {
        const imgData = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = imgData;
        link.download = nomeArquivo;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    }
}

function quebrarLinhasCanvas(ctx, texto, maxLargura) {
    const palavras = String(texto || '').split(/\s+/);
    const linhas = [];
    let linhaAtual = '';
    for (let i = 0; i < palavras.length; i++) {
        const teste = linhaAtual ? `${linhaAtual} ${palavras[i]}` : palavras[i];
        if (ctx.measureText(teste).width > maxLargura && linhaAtual) {
            linhas.push(linhaAtual);
            linhaAtual = palavras[i];
        } else {
            linhaAtual = teste;
        }
    }
    if (linhaAtual) linhas.push(linhaAtual);
    return linhas.length ? linhas : ['-'];
}

function gerarReciboCanvasNativo() {
    return new Promise((resolve) => {
        const scale = 2;
        const width = 400;
        const padX = 32;
        const padTop = 32;
        const contentWidth = width - padX * 2;

        const isVisible = (id) => {
            const el = document.getElementById(id);
            return el && !el.classList.contains('hidden');
        };
        const getText = (id) => {
            const el = document.getElementById(id);
            return el ? el.innerText.trim() : '';
        };

        const medirCanvas = document.createElement('canvas');
        const mCtx = medirCanvas.getContext('2d');

        // Calcula altura necessária com base apenas nos blocos visíveis
        let altura = padTop;
        if (isVisible('rec-bloco-cabecalho')) altura += 132;
        if (isVisible('rec-bloco-valor')) altura += 48;

        const camposAntesServicos = [
            { bloco: 'rec-bloco-cliente', label: getText('label-rec-cliente') || 'Recebemos de:', valor: getText('rec-cliente'), bold: true },
            { bloco: 'rec-bloco-veiculo', label: 'Veículo:', valor: getText('rec-veiculo'), bold: false },
            { bloco: 'rec-bloco-placa', label: 'Placa:', valor: getText('rec-placa').toUpperCase(), bold: true },
            { bloco: 'rec-bloco-descricao', label: 'Referente a:', valor: getText('rec-descricao'), bold: false }
        ];

        const camposDepoisServicos = [
            { bloco: 'rec-bloco-forma', label: 'Forma de Pagamento:', valor: getText('rec-forma'), bold: false },
            { bloco: 'rec-bloco-agendamento', label: 'Data / Horário do Atendimento:', valor: getText('rec-agendamento'), bold: false },
            { bloco: 'rec-bloco-local', label: 'Local:', valor: getText('rec-local'), bold: false }
        ];

        mCtx.font = '700 14px Poppins, sans-serif';
        [...camposAntesServicos, ...camposDepoisServicos].forEach(c => {
            if (isVisible(c.bloco)) {
                c._linhas = quebrarLinhasCanvas(mCtx, c.valor || '-', contentWidth);
                altura += 20 + (c._linhas.length * 20) + 14;
            }
        });

        const servicosVisiveis = isVisible('rec-linha-servicos');
        const itensServicos = reciboServicosItens.filter(it => (it.nome || '').trim() !== '');
        if (servicosVisiveis) {
            const qtdLinhas = Math.max(itensServicos.length, 1);
            altura += 24 + (qtdLinhas * 28) + 22;
        }

        if (isVisible('rec-bloco-emissao')) altura += 46;
        if (isVisible('rec-bloco-assinatura')) altura += 90;
        altura += 28;

        const canvas = document.createElement('canvas');
        canvas.width = width * scale;
        canvas.height = Math.max(altura, 200) * scale;
        const ctx = canvas.getContext('2d');
        ctx.scale(scale, scale);

        // Fundo branco e borda externa
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, canvas.height / scale);
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 1;
        ctx.strokeRect(0.5, 0.5, width - 1, (canvas.height / scale) - 1);

        const desenharCampos = (lista, yAtual) => {
            let y = yAtual;
            ctx.textAlign = 'left';
            lista.forEach(c => {
                if (!isVisible(c.bloco)) return;
                ctx.font = '600 12px Poppins, sans-serif';
                ctx.fillStyle = '#6b7280';
                ctx.fillText(c.label, padX, y + 12);
                y += 20;

                ctx.font = c.bold ? '700 14px Poppins, sans-serif' : '600 14px Poppins, sans-serif';
                ctx.fillStyle = '#1f2937';
                (c._linhas || ['-']).forEach(linha => {
                    ctx.fillText(linha, padX, y + 12);
                    y += 20;
                });
                y += 14;
            });
            return y;
        };

        const desenharRestante = (yInicial) => {
            let y = yInicial;

            if (isVisible('rec-bloco-valor')) {
                ctx.font = '600 13px Poppins, sans-serif';
                ctx.fillStyle = '#6b7280';
                ctx.textAlign = 'left';
                ctx.fillText(getText('label-rec-valor') || 'Valor Recebido:', padX, y + 18);

                ctx.font = '700 20px Poppins, sans-serif';
                ctx.fillStyle = '#111827';
                ctx.textAlign = 'right';
                ctx.fillText(getText('rec-valor') || 'R$ 0,00', width - padX, y + 20);

                ctx.save();
                ctx.setLineDash([4, 4]);
                ctx.strokeStyle = '#e5e7eb';
                ctx.beginPath();
                ctx.moveTo(padX, y + 32);
                ctx.lineTo(width - padX, y + 32);
                ctx.stroke();
                ctx.restore();
                y += 48;
            }

            y = desenharCampos(camposAntesServicos, y);

            if (servicosVisiveis) {
                ctx.textAlign = 'left';
                ctx.font = '600 12px Poppins, sans-serif';
                ctx.fillStyle = '#6b7280';
                ctx.fillText('Serviços Inclusos:', padX, y + 12);
                y += 20;

                const lista = itensServicos.length > 0 ? itensServicos : [{ nome: 'Nenhum serviço listado.', preco: null, _vazio: true }];
                const boxH = lista.length * 28 + 12;

                ctx.fillStyle = '#f9fafb';
                ctx.strokeStyle = '#e5e7eb';
                ctx.lineWidth = 1;
                ctx.fillRect(padX, y, contentWidth, boxH);
                ctx.strokeRect(padX + 0.5, y + 0.5, contentWidth - 1, boxH - 1);

                let yItem = y + 6;
                lista.forEach((it, idx) => {
                    ctx.textAlign = 'left';
                    ctx.font = '700 12px Poppins, sans-serif';
                    ctx.fillStyle = it._vazio ? '#9ca3af' : '#1f2937';
                    ctx.fillText(it._vazio ? it.nome : `• ${it.nome}`, padX + 10, yItem + 16);

                    if (!it._vazio) {
                        ctx.textAlign = 'right';
                        ctx.font = '700 12px Poppins, sans-serif';
                        ctx.fillStyle = '#111827';
                        ctx.fillText(formatarPrecoItemRecibo(it.preco), width - padX - 10, yItem + 16);
                    }

                    if (idx < lista.length - 1) {
                        ctx.strokeStyle = '#e5e7eb';
                        ctx.beginPath();
                        ctx.moveTo(padX + 10, yItem + 26);
                        ctx.lineTo(width - padX - 10, yItem + 26);
                        ctx.stroke();
                    }
                    yItem += 28;
                });

                y += boxH + 16;
            }

            y = desenharCampos(camposDepoisServicos, y);

            if (isVisible('rec-bloco-emissao')) {
                ctx.strokeStyle = '#e5e7eb';
                ctx.beginPath();
                ctx.moveTo(padX, y + 6);
                ctx.lineTo(width - padX, y + 6);
                ctx.stroke();

                ctx.textAlign = 'left';
                ctx.font = '600 13px Poppins, sans-serif';
                ctx.fillStyle = '#6b7280';
                const lblEmissao = 'Data de Emissão: ';
                ctx.fillText(lblEmissao, padX, y + 28);
                const wLbl = ctx.measureText(lblEmissao).width;
                ctx.font = '700 13px Poppins, sans-serif';
                ctx.fillStyle = '#1f2937';
                ctx.fillText(getText('rec-data') || '-', padX + wLbl, y + 28);
                y += 46;
            }

            if (isVisible('rec-bloco-assinatura')) {
                y += 26;
                ctx.strokeStyle = '#9ca3af';
                ctx.beginPath();
                ctx.moveTo((width - 192) / 2, y);
                ctx.lineTo((width + 192) / 2, y);
                ctx.stroke();

                ctx.textAlign = 'center';
                ctx.font = '700 12px Poppins, sans-serif';
                ctx.fillStyle = '#6b7280';
                ctx.fillText('IGB Estética Automotiva', width / 2, y + 18);

                ctx.font = '700 10px Poppins, sans-serif';
                ctx.fillStyle = '#9ca3af';
                ctx.fillText('*** DOCUMENTO NÃO FISCAL ***', width / 2, y + 34);
            }

            resolve(canvas);
        };

        if (isVisible('rec-bloco-cabecalho')) {
            const boxW = 128;
            const boxH = 56;
            const boxX = (width - boxW) / 2;
            const boxY = padTop;

            // Caixa preta arredondada da logo
            ctx.fillStyle = '#0a0a0a';
            const r = 8;
            ctx.beginPath();
            ctx.moveTo(boxX + r, boxY);
            ctx.lineTo(boxX + boxW - r, boxY);
            ctx.quadraticCurveTo(boxX + boxW, boxY, boxX + boxW, boxY + r);
            ctx.lineTo(boxX + boxW, boxY + boxH - r);
            ctx.quadraticCurveTo(boxX + boxW, boxY + boxH, boxX + boxW - r, boxY + boxH);
            ctx.lineTo(boxX + r, boxY + boxH);
            ctx.quadraticCurveTo(boxX, boxY + boxH, boxX, boxY + boxH - r);
            ctx.lineTo(boxX, boxY + r);
            ctx.quadraticCurveTo(boxX, boxY, boxX + r, boxY);
            ctx.closePath();
            ctx.fill();

            const desenharTituloCabecalho = () => {
                ctx.textAlign = 'center';
                ctx.font = '700 19px Poppins, sans-serif';
                ctx.fillStyle = '#111827';
                ctx.fillText(getText('rec-titulo') || 'RECIBO DE PAGAMENTO', width / 2, boxY + boxH + 34);

                ctx.strokeStyle = '#e5e7eb';
                ctx.beginPath();
                ctx.moveTo(padX, boxY + boxH + 54);
                ctx.lineTo(width - padX, boxY + boxH + 54);
                ctx.stroke();

                desenharRestante(boxY + boxH + 74);
            };

            if (typeof window.IGB_LOGO_BASE64 === 'string') {
                const img = new Image();
                img.onload = () => {
                    const maxImgW = boxW - 20;
                    const maxImgH = boxH - 16;
                    const ratio = Math.min(maxImgW / img.width, maxImgH / img.height);
                    const drawW = img.width * ratio;
                    const drawH = img.height * ratio;
                    ctx.drawImage(img, boxX + (boxW - drawW) / 2, boxY + (boxH - drawH) / 2, drawW, drawH);
                    desenharTituloCabecalho();
                };
                img.onerror = desenharTituloCabecalho;
                img.src = window.IGB_LOGO_BASE64;
            } else {
                desenharTituloCabecalho();
            }
        } else {
            desenharRestante(padTop);
        }
    });
}

window.baixarReciboPNG = async function() {
    const elemento = document.getElementById('recibo-content');
    const previewScroll = document.getElementById('recibo-preview-scroll');
    const btn = document.getElementById('btn-baixar-recibo-png');
    const textoOriginalBtn = btn ? btn.innerHTML : '';

    if (!elemento) {
        await igbAlert('Conteúdo do recibo não encontrado.', { titulo: 'Erro na exportação', tipo: 'danger' });
        return;
    }

    // Garante que a logo use Base64 para nunca gerar erro de Tainted Canvas no protocolo file://
    const logoImgEl = document.getElementById('rec-logo-img');
    if (logoImgEl && typeof window.IGB_LOGO_BASE64 === 'string' && logoImgEl.src !== window.IGB_LOGO_BASE64) {
        logoImgEl.src = window.IGB_LOGO_BASE64;
    }

    const nomeCliBruto = (document.getElementById('rec-cliente')?.innerText || 'Avulso').trim();
    const nomeCliLimpo = nomeCliBruto
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_\- ]/g, '')
        .replace(/\s+/g, '_') || 'Avulso';
    const prefixoArq = reciboTipoAtual === 'orcamento' ? 'Orcamento_IGB' : 'Recibo_IGB';
    const nomeArquivo = `${prefixoArq}_${nomeCliLimpo}.png`;

    const scrollAnterior = previewScroll ? previewScroll.scrollTop : 0;

    if (btn) {
        btn.disabled = true;
        btn.innerHTML = '<i class="ph ph-spinner-gap animate-spin text-lg"></i> Gerando...';
    }

    try {
        if (previewScroll) previewScroll.scrollTop = 0;

        if (typeof html2canvas !== 'undefined') {
            const canvas = await html2canvas(elemento, {
                scale: 2,
                useCORS: true,
                allowTaint: false,
                backgroundColor: "#ffffff",
                scrollX: 0,
                scrollY: 0,
                logging: false
            });
            // Testa exportação; se o canvas estiver tainted por algum motivo, cai no catch -> fallback nativo
            canvas.toDataURL('image/png');
            dispararDownloadCanvasPNG(canvas, nomeArquivo);
        } else {
            const canvasFallback = await gerarReciboCanvasNativo();
            dispararDownloadCanvasPNG(canvasFallback, nomeArquivo);
        }
    } catch (erro) {
        console.warn("html2canvas falhou, usando gerador nativo de PNG:", erro);
        try {
            const canvasFallback = await gerarReciboCanvasNativo();
            dispararDownloadCanvasPNG(canvasFallback, nomeArquivo);
        } catch (erroFinal) {
            console.error("Erro ao gerar PNG do recibo:", erroFinal);
            await igbAlert('Não foi possível gerar o PNG do recibo. Verifique o console do navegador.', { titulo: 'Erro na exportação', tipo: 'danger' });
        }
    } finally {
        if (previewScroll) previewScroll.scrollTop = scrollAnterior;
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = textoOriginalBtn;
        }
    }
};

// ==========================================
// FUNÇÃO DE BAIXA RÁPIDA NO MODAL
// ==========================================
function darBaixaFinanceiroModal() {
    const form = document.getElementById('form-financeiro');

    // 1. Altera o status para Pago
    document.getElementById('fin-status').value = 'Pago';
    
    // 2. Copia o valor total para o campo de valor pago
    let valorTotal = document.getElementById('fin-valor-total').value;
    if (valorTotal) {
        document.getElementById('fin-valor-pago').value = valorTotal;
    }

    // Valida antes de ativar a flag de baixa para não ficar presa se faltar algum campo obrigatório
    if (form && typeof form.reportValidity === 'function' && !form.reportValidity()) {
        return;
    }

    // 3. Sinaliza que o salvamento deve efetivar a baixa (baixado = 'S')
    baixarAoSalvarFinanceiro = true;

    // 4. Dispara o envio do formulário para salvar alterações e baixar no banco
    if (form && typeof form.requestSubmit === 'function') {
        form.requestSubmit();
    } else {
        document.querySelector('#form-financeiro button[type="submit"]').click();
    }
}

//function baixarReciboPDF() {
    //const element = document.getElementById('recibo-content');
    
    //const opt = {
    //    margin:       10,
    //    filename:     reciboNomeArquivo,
    //    image:        { type: 'jpeg', quality: 0.98 },
    //    html2canvas:  { scale: 3, useCORS: true }, 
    //    jsPDF:        { unit: 'mm', format: 'a5', orientation: 'portrait' }
//    };
    
    //html2pdf().set(opt).from(element).save();
//}
