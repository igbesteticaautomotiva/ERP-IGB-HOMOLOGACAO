// ==========================================
// MÓDULO AGENDAMENTOS E ORÇAMENTOS
// ==========================================
var dataAtualFiltro = new Date();
var agendamentosInicializado = false;
var loadAgendamentosSeq = 0;
var filtroCardAtivo = null; // null | 'todos' | 'Em Andamento' | 'Finalizado' | 'Cancelado'
var filtroCardOrcAtivo = null; // null | 'todos' | 'aberto' | 'convertido' | 'recusado'
var idEditAgendamento = null;
var idEditOrcamento = null;
var currentAgenTab = 'lista';
var agenModoNovoCliente = false;
var orcModoNovoCliente = false;
var baseClientesAgenCache = [];
var baseVeiculosPorCliCache = {};
const ORC_ORIGEM_STORAGE_KEY = 'igb_orcamentos_origem';

function registrarOrigemOrcamentoLocal(id) {
    if (!id) return;
    try {
        const mapa = JSON.parse(localStorage.getItem(ORC_ORIGEM_STORAGE_KEY) || '{}');
        mapa[String(id)] = true;
        localStorage.setItem(ORC_ORIGEM_STORAGE_KEY, JSON.stringify(mapa));
    } catch (e) {}
}

function ehRegistroOrigemOrcamento(item) {
    if (!item) return false;
    if (item.status === 'Orçamento' || item.status === 'Orçamento Recusado') return true;
    try {
        const mapa = JSON.parse(localStorage.getItem(ORC_ORIGEM_STORAGE_KEY) || '{}');
        if (mapa[String(item.id)]) return true;
    } catch (e) {}
    if (item.telefone_cliente && String(item.telefone_cliente).trim() !== '') return true;
    return false;
}

var cardsDataInicio = '';
var cardsDataFim = '';

function formatarDataParaBanco(data) {
    const yyyy = data.getFullYear();
    const mm = String(data.getMonth() + 1).padStart(2, '0');
    const dd = String(data.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function formatarDataExibicao(data) {
    const dd = String(data.getDate()).padStart(2, '0');
    const mm = String(data.getMonth() + 1).padStart(2, '0');
    const yyyy = data.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
}

function initAgendamentos() {
    if (!agendamentosInicializado) {
        dataAtualFiltro = new Date();
        agendamentosInicializado = true;
    }
    const inputPesquisa = document.getElementById('pesquisa-agendamentos');
    if (inputPesquisa) inputPesquisa.value = '';
    atualizarLabelDataFiltro();
    if (!cardsDataInicio) setarMesAtualCards(false);
    switchAgenTab(currentAgenTab || 'lista');
    loadAgendamentos();
}

function switchAgenTab(tab) {
    currentAgenTab = (tab === 'grade') ? 'grade' : 'lista';
    const btnLista = document.getElementById('tab-agen-lista');
    const btnGrade = document.getElementById('tab-agen-grade');
    
    const contLista = document.getElementById('container-agen-lista');
    const contGrade = document.getElementById('container-agen-grade');
    const contCards = document.getElementById('agen-cards-wrapper');

    if (!btnLista || !btnGrade) return;

    const classBtnAtivo = 'px-5 sm:px-6 py-2 rounded-lg bg-blue-600 text-white text-[11px] font-bold tracking-wider transition-colors shadow-sm whitespace-nowrap';
    const classBtnInativo = 'px-5 sm:px-6 py-2 rounded-lg bg-gray-200 text-gray-600 hover:bg-gray-300 text-[11px] font-bold tracking-wider transition-colors shadow-sm whitespace-nowrap';

    btnLista.className = classBtnInativo;
    btnGrade.className = classBtnInativo;

    if (contLista) { contLista.classList.add('hidden'); contLista.classList.remove('flex'); }
    if (contGrade) contGrade.classList.add('hidden');
    if (contCards) contCards.classList.add('hidden');

    const pageTitle = document.getElementById('page-title');
    const viewAgenVisivel = !document.getElementById('view-agendamentos')?.classList.contains('hidden');

    if (currentAgenTab === 'lista') {
        btnLista.className = classBtnAtivo;
        if (contLista) { contLista.classList.remove('hidden'); contLista.classList.add('flex'); }
        if (contCards) contCards.classList.remove('hidden');
        if (pageTitle && viewAgenVisivel) pageTitle.innerText = 'AGENDAMENTOS';
    } else if (currentAgenTab === 'grade') {
        btnGrade.className = classBtnAtivo;
        if (contGrade) contGrade.classList.remove('hidden');
        if (pageTitle && viewAgenVisivel) pageTitle.innerText = 'AGENDAMENTOS - GRADE';
    }
}

function atualizarVisualCardsOrcamento() {
    const mapa = [
        { id: 'card-orc-wrap-todos', tipo: 'todos', ring: 'ring-purple-600', label: 'Total Orçamentos' },
        { id: 'card-orc-wrap-aberto', tipo: 'aberto', ring: 'ring-[#c0ca33]', label: 'Em Aberto' },
        { id: 'card-orc-wrap-convertido', tipo: 'convertido', ring: 'ring-[#4ade80]', label: 'Viraram Agenda' },
        { id: 'card-orc-wrap-recusado', tipo: 'recusado', ring: 'ring-[#b95756]', label: 'Não Aprovados' }
    ];

    let labelAtivo = '';
    mapa.forEach(c => {
        const el = document.getElementById(c.id);
        if (!el) return;
        el.classList.remove('ring-2', 'ring-offset-1', c.ring);
        if (filtroCardOrcAtivo === c.tipo) {
            el.classList.add('ring-2', 'ring-offset-1', c.ring);
            labelAtivo = c.label;
        }
    });

    const badge = document.getElementById('badge-filtro-orc-ativo');
    const txtBadge = document.getElementById('texto-filtro-orc-ativo');
    if (badge && txtBadge) {
        if (filtroCardOrcAtivo && filtroCardOrcAtivo !== 'todos' && labelAtivo) {
            txtBadge.innerText = labelAtivo;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }
}

window.filtrarPorCardOrcamento = function(tipo) {
    if (tipo === 'todos' || filtroCardOrcAtivo === tipo) {
        filtroCardOrcAtivo = null;
    } else {
        filtroCardOrcAtivo = tipo;
    }
    atualizarVisualCardsOrcamento();
    loadOrcamentos();
};

window.limparFiltroCardOrcamento = function() {
    filtroCardOrcAtivo = null;
    atualizarVisualCardsOrcamento();
    loadOrcamentos();
};

function initOrcamentos() {
    const inputPesqOrc = document.getElementById('pesquisa-orcamentos');
    if (inputPesqOrc) inputPesqOrc.value = '';
    if (!cardsDataInicio) setarMesAtualCards(false);
    atualizarVisualCardsOrcamento();
    loadOrcamentos();
}

async function loadOrcamentos() {
    if (!supabaseClient) return;
    if (!cardsDataInicio || !cardsDataFim) {
        const hoje = new Date();
        cardsDataInicio = formatarDataParaBanco(new Date(hoje.getFullYear(), hoje.getMonth(), 1));
        cardsDataFim = formatarDataParaBanco(new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0));
    }

    try {
        const { data, error } = await supabaseClient
            .from('agendamentos')
            .select('*')
            .eq('apagado', 'N')
            .gte('data_agendamento', cardsDataInicio)
            .lte('data_agendamento', cardsDataFim)
            .order('data_agendamento', { ascending: false })
            .order('horario', { ascending: true });

        if (error) {
            console.error('Erro ao carregar orçamentos:', error);
            return;
        }

        const todosPeriodo = Array.isArray(data) ? data : [];
        const origens = todosPeriodo.filter(item => ehRegistroOrigemOrcamento(item));

        const orcAbertos = origens.filter(i => i.status === 'Orçamento');
        const orcRecusados = origens.filter(i => i.status === 'Orçamento Recusado');
        const orcConvertidos = origens.filter(i => i.status !== 'Orçamento' && i.status !== 'Orçamento Recusado');

        const somaVal = (arr) => arr.reduce((acc, i) => acc + parseFloat(i.valor_total || 0), 0);
        const taxaConv = origens.length > 0 ? Math.round((orcConvertidos.length / origens.length) * 100) : 0;

        const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
        setTxt('card-orc-total', origens.length);
        setTxt('card-orc-total-val', formatarNumeroParaMoeda(somaVal(origens)));
        setTxt('card-orc-aberto', orcAbertos.length);
        setTxt('card-orc-aberto-val', formatarNumeroParaMoeda(somaVal(orcAbertos)));
        setTxt('card-orc-convertido', orcConvertidos.length);
        setTxt('card-orc-conversao-txt', `${taxaConv}% • ${formatarNumeroParaMoeda(somaVal(orcConvertidos))}`);
        setTxt('card-orc-recusado', orcRecusados.length);
        setTxt('card-orc-recusado-val', formatarNumeroParaMoeda(somaVal(orcRecusados)));

        const [aI, mI, dI] = cardsDataInicio.split('-');
        const [aF, mF, dF] = cardsDataFim.split('-');
        setTxt('label-periodo-orc-cards', `${dI}/${mI} a ${dF}/${mF}`);
        atualizarVisualCardsOrcamento();

        let filtrados = origens;
        if (filtroCardOrcAtivo === 'aberto') filtrados = orcAbertos;
        else if (filtroCardOrcAtivo === 'recusado') filtrados = orcRecusados;
        else if (filtroCardOrcAtivo === 'convertido') filtrados = orcConvertidos;

        renderTabelaOrcamentos(filtrados, true);

        const inputPesqOrc = document.getElementById('pesquisa-orcamentos');
        if (inputPesqOrc && inputPesqOrc.value.trim() !== '') {
            pesquisarOrcamentos();
        }
    } catch (e) {
        console.error('Erro inesperado ao carregar orçamentos:', e);
    }
}

function atualizarVisualCardsFiltro() {
    const mapaCards = [
        { id: 'card-wrap-total', tipo: 'todos', ring: 'ring-[#6185eb]', label: 'Total Agendados' },
        { id: 'card-wrap-andamento', tipo: 'Em Andamento', ring: 'ring-[#c0ca33]', label: 'Em Andamento' },
        { id: 'card-wrap-finalizado', tipo: 'Finalizado', ring: 'ring-[#4ade80]', label: 'Finalizados' },
        { id: 'card-wrap-cancelado', tipo: 'Cancelado', ring: 'ring-[#b95756]', label: 'Cancelados' }
    ];

    let labelAtivo = '';
    mapaCards.forEach(c => {
        const el = document.getElementById(c.id);
        if (!el) return;
        el.classList.remove('ring-2', 'ring-offset-1', c.ring);
        if (filtroCardAtivo === c.tipo) {
            el.classList.add('ring-2', 'ring-offset-1', c.ring);
            labelAtivo = c.label;
        }
    });

    const badge = document.getElementById('badge-filtro-card-ativo');
    const txtBadge = document.getElementById('texto-filtro-card-ativo');
    if (badge && txtBadge) {
        if (filtroCardAtivo && labelAtivo) {
            const periodoTxt = document.getElementById('label-periodo-cards')?.innerText || '';
            txtBadge.innerText = periodoTxt ? `${labelAtivo} (${periodoTxt})` : labelAtivo;
            badge.classList.remove('hidden');
        } else {
            badge.classList.add('hidden');
        }
    }
}

function filtrarPorCardAgendamento(tipo) {
    if (filtroCardAtivo === tipo) {
        filtroCardAtivo = null;
    } else {
        filtroCardAtivo = tipo;
        if (currentAgenTab !== 'lista') {
            switchAgenTab('lista');
        }
    }
    const inputPesquisa = document.getElementById('pesquisa-agendamentos');
    if (inputPesquisa) inputPesquisa.value = '';
    atualizarVisualCardsFiltro();
    loadAgendamentos();
}

function limparFiltroCardAgendamento() {
    filtroCardAtivo = null;
    atualizarVisualCardsFiltro();
    loadAgendamentos();
}

function mudarDataFiltro(dias) {
    filtroCardAtivo = null;
    atualizarVisualCardsFiltro();
    dataAtualFiltro.setDate(dataAtualFiltro.getDate() + dias);
    const inputPesquisa = document.getElementById('pesquisa-agendamentos');
    if (inputPesquisa) inputPesquisa.value = '';
    atualizarLabelDataFiltro();
    loadAgendamentos();
}

function irParaHoje() {
    filtroCardAtivo = null;
    atualizarVisualCardsFiltro();
    dataAtualFiltro = new Date();
    const inputPesquisa = document.getElementById('pesquisa-agendamentos');
    if (inputPesquisa) inputPesquisa.value = '';
    atualizarLabelDataFiltro();
    loadAgendamentos();
}

function mudarDataPeloCalendario(dataStr) {
    if (!dataStr) return;
    filtroCardAtivo = null;
    atualizarVisualCardsFiltro();
    const [ano, mes, dia] = dataStr.split('-');
    dataAtualFiltro = new Date(ano, parseInt(mes) - 1, dia);
    const inputPesquisa = document.getElementById('pesquisa-agendamentos');
    if (inputPesquisa) inputPesquisa.value = '';
    atualizarLabelDataFiltro();
    loadAgendamentos();
}

function atualizarLabelDataFiltro() {
    const lbl = document.getElementById('label-data-filtro');
    if(lbl) lbl.innerText = formatarDataExibicao(dataAtualFiltro);
    const inputFiltro = document.getElementById('input-data-filtro');
    if (inputFiltro) inputFiltro.value = formatarDataParaBanco(dataAtualFiltro);
}

function abrirModalFiltroCards() {
    document.getElementById('filtro-card-inicio').value = cardsDataInicio;
    document.getElementById('filtro-card-fim').value = cardsDataFim;
    document.getElementById('modal-filtro-cards').classList.remove('hidden');
}

function fecharModalFiltroCards() {
    document.getElementById('modal-filtro-cards').classList.add('hidden');
}

function setarMesAtualCards(fecharModal = true) {
    const hoje = new Date();
    const primeiroDia = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
    const ultimoDia = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 0);

    cardsDataInicio = formatarDataParaBanco(primeiroDia);
    cardsDataFim = formatarDataParaBanco(ultimoDia);
    document.getElementById('filtro-card-inicio').value = cardsDataInicio;
    document.getElementById('filtro-card-fim').value = cardsDataFim;

    if (fecharModal) fecharModalFiltroCards();
    loadCardsAgendamentos();
    if (filtroCardAtivo) loadAgendamentos();
}

async function aplicarFiltroCards() {
    const i = document.getElementById('filtro-card-inicio').value;
    const f = document.getElementById('filtro-card-fim').value;
    if(!i || !f) {
        await igbAlert('Preencha a data inicial e a data final para aplicar o filtro.', { titulo: 'Datas obrigatórias', tipo: 'warning' });
        return;
    }
    cardsDataInicio = i;
    cardsDataFim = f;
    fecharModalFiltroCards();
    loadCardsAgendamentos();
    if (filtroCardAtivo) loadAgendamentos();
    loadOrcamentos();
}

async function loadCardsAgendamentos() {
    if (!supabaseClient) return;
    const { data, error } = await supabaseClient
        .from('agendamentos')
        .select('id, status, valor_total, telefone_cliente')
        .eq('apagado', 'N')
        .gte('data_agendamento', cardsDataInicio)
        .lte('data_agendamento', cardsDataFim);

    if (error) return console.error('Erro nos cards:', error);

    const todosPeriodo = Array.isArray(data) ? data : [];
    const apenasAgendamentos = todosPeriodo.filter(item => item.status !== 'Orçamento' && item.status !== 'Orçamento Recusado');

    let countAndamento = 0, countFinalizado = 0, countCancelado = 0;
    apenasAgendamentos.forEach(item => {
        if(item.status === 'Em Andamento') countAndamento++;
        if(item.status === 'Finalizado') countFinalizado++;
        if(item.status === 'Cancelado') countCancelado++;
    });

    document.getElementById('card-agen-total').innerText = apenasAgendamentos.length;
    document.getElementById('card-agen-andamento').innerText = countAndamento;
    document.getElementById('card-agen-finalizado').innerText = countFinalizado;
    document.getElementById('card-agen-cancelado').innerText = countCancelado;

    // KPIs exclusivos de Orçamentos no mesmo período
    const registrosOrc = todosPeriodo.filter(item => ehRegistroOrigemOrcamento(item));
    const orcAbertos = registrosOrc.filter(i => i.status === 'Orçamento');
    const orcRecusados = registrosOrc.filter(i => i.status === 'Orçamento Recusado');
    const orcConvertidos = registrosOrc.filter(i => i.status !== 'Orçamento' && i.status !== 'Orçamento Recusado');

    const somaVal = (arr) => arr.reduce((acc, i) => acc + parseFloat(i.valor_total || 0), 0);
    const taxaConv = registrosOrc.length > 0 ? Math.round((orcConvertidos.length / registrosOrc.length) * 100) : 0;

    const setTxt = (id, v) => { const el = document.getElementById(id); if (el) el.innerText = v; };
    setTxt('card-orc-total', registrosOrc.length);
    setTxt('card-orc-total-val', formatarNumeroParaMoeda(somaVal(registrosOrc)));
    setTxt('card-orc-aberto', orcAbertos.length);
    setTxt('card-orc-aberto-val', formatarNumeroParaMoeda(somaVal(orcAbertos)));
    setTxt('card-orc-convertido', orcConvertidos.length);
    setTxt('card-orc-conversao-txt', `${taxaConv}% • ${formatarNumeroParaMoeda(somaVal(orcConvertidos))}`);
    setTxt('card-orc-recusado', orcRecusados.length);
    setTxt('card-orc-recusado-val', formatarNumeroParaMoeda(somaVal(orcRecusados)));

    const [aI, mI, dI] = cardsDataInicio.split('-');
    const [aF, mF, dF] = cardsDataFim.split('-');
    const periodoTxt = `${dI}/${mI} a ${dF}/${mF}`;
    setTxt('label-periodo-cards', periodoTxt);
    setTxt('label-periodo-orc-cards', periodoTxt);
    atualizarVisualCardsFiltro();
    atualizarVisualCardsOrcamento();
}

// ==========================================
// FUNÇÕES DE AGENDAMENTO OFICIAL
// ==========================================
async function carregarVeiculosDoCliente(clienteNome, veiculoPreSelecionado = null, servicosJaSelecionados = '') {
    const selVeiculo = document.getElementById('agen-veiculo');
    selVeiculo.innerHTML = '<option value="" selected>Carregando...</option>';

    if (!clienteNome) {
        selVeiculo.innerHTML = '<option value="" selected>Selecione o cliente primeiro...</option>';
        document.getElementById('agen-servicos-container').innerHTML = '<span class="text-xs text-gray-400 font-bold">Selecione o veículo acima para listar os serviços corretos.</span>';
        return;
    }

    const { data: veiculos } = await supabaseClient.from('veiculos').select('nome, cor, categoria').eq('cliente_nome', clienteNome).eq('apagado', 'N');
    selVeiculo.innerHTML = '<option value="" disabled selected>Selecione um veículo...</option>'; 
    
    let categoriaParaCarregar = null;

    if (veiculos && veiculos.length > 0) {
        veiculos.forEach(v => {
            const desc = v.cor ? `${v.nome} (${v.cor})` : v.nome;
            const catNormalizada = (!v.categoria || v.categoria === 'Outros') ? 'Geral' : v.categoria;
            const isSelected = (v.nome === veiculoPreSelecionado) ? 'selected' : '';
            if (isSelected) categoriaParaCarregar = catNormalizada;
            selVeiculo.innerHTML += `<option value="${escapeHtml(v.nome)}" data-categoria="${escapeHtml(catNormalizada)}" ${isSelected}>${escapeHtml(desc)}</option>`;
        });
    } else {
        selVeiculo.innerHTML = '<option value="" disabled selected>Nenhum veículo cadastrado para este cliente</option>';
    }

    if (veiculoPreSelecionado && !veiculos?.some(v => v.nome === veiculoPreSelecionado)) {
        const preEsc = escapeHtml(veiculoPreSelecionado);
        selVeiculo.innerHTML += `<option value="${preEsc}" data-categoria="Geral" selected>${preEsc} (Não cadastrado)</option>`;
        categoriaParaCarregar = 'Geral';
    }

    // A MÁGICA: Toda vez que o veículo muda, carrega os serviços da categoria dele!
    selVeiculo.onchange = (e) => {
        const opt = e.target.options[e.target.selectedIndex];
        const cat = opt.getAttribute('data-categoria');
        carregarServicosDoAgendamento(cat);
    };

    // Se estiver editando e já tiver veículo, aguarda carregar os serviços antes de liberar o modal
    if (categoriaParaCarregar) {
        await carregarServicosDoAgendamento(categoriaParaCarregar, servicosJaSelecionados);
    } else {
        document.getElementById('agen-servicos-container').innerHTML = '<span class="text-xs text-gray-400 font-bold">Selecione o veículo acima para listar os serviços corretos.</span>';
    }
}

function agenNormTexto(str) {
    return String(str || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

async function carregarBaseClientesEVeiculosAgendamento() {
    if (!supabaseClient) return;
    const [{ data: clientes }, { data: veiculos }] = await Promise.all([
        supabaseClient.from('clientes').select('id, nome, telefone, email, endereco').eq('apagado', 'N').order('nome'),
        supabaseClient.from('veiculos').select('id, nome, cor, ano, categoria, cliente_nome').eq('apagado', 'N').order('nome')
    ]);

    baseClientesAgenCache = clientes || [];
    baseVeiculosPorCliCache = {};
    (veiculos || []).forEach(v => {
        const k = agenNormTexto(v.cliente_nome);
        if (!k) return;
        if (!baseVeiculosPorCliCache[k]) baseVeiculosPorCliCache[k] = [];
        baseVeiculosPorCliCache[k].push(v);
    });
}

async function carregarDadosFormularioAgendamento() {
    if (!supabaseClient) return;
    await carregarBaseClientesEVeiculosAgendamento();
    const selCliente = document.getElementById('agen-cliente');
    selCliente.innerHTML = '<option value="" disabled selected>Selecione um cliente...</option>';
    baseClientesAgenCache.forEach(cli => {
        const nomeEsc = escapeHtml(cli.nome);
        selCliente.innerHTML += `<option value="${nomeEsc}">${nomeEsc}</option>`;
    });

    selCliente.onchange = () => carregarVeiculosDoCliente(selCliente.value);

    // Esvazia os serviços e avisa que precisa do veículo
    document.getElementById('agen-servicos-container').innerHTML = '<span class="text-xs text-gray-400 font-bold">Selecione o veículo acima para listar os serviços corretos.</span>';
}

window.alternarModoClienteAgendamento = function(modo) {
    agenModoNovoCliente = (modo === 'novo');

    const btnCad = document.getElementById('btn-agen-cli-cadastrado');
    const btnNovo = document.getElementById('btn-agen-cli-novo');
    const blocoCad = document.getElementById('agen-bloco-cadastrado');
    const blocoNovo = document.getElementById('agen-bloco-novo-cliente');
    const alertaDup = document.getElementById('agen-alerta-cli-existente');

    const selCli = document.getElementById('agen-cliente');
    const selVei = document.getElementById('agen-veiculo');
    const inpNovoNome = document.getElementById('agen-novo-cli-nome');
    const inpNovoTel = document.getElementById('agen-novo-cli-telefone');
    const selNovaCat = document.getElementById('agen-novo-vei-categoria');
    const inpNovoMod = document.getElementById('agen-novo-vei-modelo');

    const clsAtivo = 'px-3 py-1 rounded-md text-xs font-bold bg-blue-600 text-white shadow-sm transition-colors';
    const clsInativo = 'px-3 py-1 rounded-md text-xs font-bold text-gray-600 hover:text-gray-900 transition-colors';

    if (agenModoNovoCliente) {
        if (btnCad) btnCad.className = clsInativo;
        if (btnNovo) btnNovo.className = clsAtivo;
        if (blocoCad) blocoCad.classList.add('hidden');
        if (blocoNovo) blocoNovo.classList.remove('hidden');

        if (selCli) selCli.required = false;
        if (selVei) selVei.required = false;
        if (inpNovoNome) inpNovoNome.required = true;
        if (inpNovoTel) inpNovoTel.required = true;
        if (selNovaCat) selNovaCat.required = true;
        if (inpNovoMod) inpNovoMod.required = true;

        const catAtual = selNovaCat ? selNovaCat.value : '';
        if (catAtual) {
            carregarServicosDoAgendamento(catAtual);
        } else {
            document.getElementById('agen-servicos-container').innerHTML = '<span class="text-xs text-gray-400 font-bold">Selecione a categoria do veículo acima para listar os serviços corretos.</span>';
        }
        if (inpNovoNome) inpNovoNome.focus();
    } else {
        if (btnCad) btnCad.className = clsAtivo;
        if (btnNovo) btnNovo.className = clsInativo;
        if (blocoCad) blocoCad.classList.remove('hidden');
        if (blocoNovo) blocoNovo.classList.add('hidden');
        if (alertaDup) alertaDup.classList.add('hidden');

        if (selCli) selCli.required = true;
        if (selVei) selVei.required = true;
        if (inpNovoNome) inpNovoNome.required = false;
        if (inpNovoTel) inpNovoTel.required = false;
        if (selNovaCat) selNovaCat.required = false;
        if (inpNovoMod) inpNovoMod.required = false;
    }
};

window.verificarDuplicidadeNovoClienteAgendamento = function() {
    const alertaBox = document.getElementById('agen-alerta-cli-existente');
    const listaBox = document.getElementById('agen-lista-cli-duplicados');
    if (!alertaBox || !listaBox) return;

    const nomeDigitado = agenNormTexto(document.getElementById('agen-novo-cli-nome')?.value || '');
    const telDigitado = (document.getElementById('agen-novo-cli-telefone')?.value || '').replace(/\D/g, '');

    if (nomeDigitado.length < 3 && telDigitado.length < 6) {
        alertaBox.classList.add('hidden');
        listaBox.innerHTML = '';
        return;
    }

    const matches = baseClientesAgenCache.filter(cli => {
        const nCli = agenNormTexto(cli.nome);
        const tCli = (cli.telefone || '').replace(/\D/g, '');
        const matchTel = telDigitado.length >= 6 && tCli.includes(telDigitado);
        const matchNome = nomeDigitado.length >= 3 && (nCli.includes(nomeDigitado) || nomeDigitado.includes(nCli));
        return matchTel || matchNome;
    }).slice(0, 3);

    if (matches.length === 0) {
        alertaBox.classList.add('hidden');
        listaBox.innerHTML = '';
        return;
    }

    listaBox.innerHTML = matches.map(cli => {
        const veis = baseVeiculosPorCliCache[agenNormTexto(cli.nome)] || [];
        const veisStr = veis.length > 0 ? veis.map(v => v.nome).join(', ') : 'Sem veículo';
        const nomeJs = escapeJsAttr(cli.nome);
        return `
            <div class="flex flex-wrap items-center justify-between gap-2 bg-white border border-yellow-200 rounded-lg px-3 py-2">
                <div class="min-w-0 flex-1">
                    <p class="text-xs font-bold text-gray-900 truncate">${escapeHtml(cli.nome)} <span class="font-normal text-gray-500">• ${escapeHtml(cli.telefone || 'Sem tel.')}</span></p>
                    <p class="text-[10px] text-gray-500 truncate"><i class="ph ph-car"></i> ${escapeHtml(veisStr)}</p>
                </div>
                <button type="button" onclick="usarClienteExistenteNoAgendamento('${nomeJs}')" class="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold shrink-0 transition-colors">
                    Usar este cadastro
                </button>
            </div>
        `;
    }).join('');

    alertaBox.classList.remove('hidden');
};

window.usarClienteExistenteNoAgendamento = async function(nomeCliente) {
    alternarModoClienteAgendamento('cadastrado');
    const selCli = document.getElementById('agen-cliente');
    if (selCli) {
        selCli.value = nomeCliente;
        await carregarVeiculosDoCliente(nomeCliente);
        const selVei = document.getElementById('agen-veiculo');
        if (selVei) {
            const opcoesValidas = Array.from(selVei.options).filter(o => o.value);
            if (opcoesValidas.length === 1) {
                selVei.value = opcoesValidas[0].value;
                const cat = opcoesValidas[0].getAttribute('data-categoria');
                if (cat) await carregarServicosDoAgendamento(cat);
            }
        }
    }
};

// NOVA FUNÇÃO: Carrega serviços filtrados pela categoria do Veículo no Agendamento
async function carregarServicosDoAgendamento(categoria, servicosSelecionadosStr = '') {
    const contServicos = document.getElementById('agen-servicos-container');
    if (categoria === 'Outros') categoria = 'Geral';
    if (!categoria) {
        contServicos.innerHTML = '<span class="text-xs text-gray-400 font-bold">Selecione o veículo acima para listar os serviços corretos.</span>';
        return;
    }
    
    contServicos.innerHTML = '<span class="text-xs text-gray-400">Carregando serviços...</span>';

    const { data: servicos } = await supabaseClient.from('servicos')
        .select('nome, preco')
        .eq('apagado', 'N')
        .eq('status', 'Ativo')
        .eq('categoria', categoria)
        .order('nome');

    contServicos.innerHTML = '';
    const servicosArray = servicosSelecionadosStr.split(',').map(s => s.trim()).filter(Boolean);
    const nomesRenderizados = new Set();

    if (servicos && servicos.length > 0) {
        servicos.forEach(srv => {
            nomesRenderizados.add(srv.nome);
            const isChecked = servicosArray.includes(srv.nome) ? 'checked' : '';
            const nomeEsc = escapeHtml(srv.nome);
            contServicos.innerHTML += `
                <label class="flex items-center gap-2 bg-white border border-gray-200 px-3 py-2 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors text-sm w-full md:w-auto">
                    <input type="checkbox" class="chk-servico rounded border-gray-300 text-blue-600 focus:ring-blue-500" value="${nomeEsc}" data-preco="${srv.preco}" onchange="calcularTotalAgendamento()" ${isChecked}>
                    <span>${nomeEsc} <span class="text-gray-400 text-xs">(${formatarNumeroParaMoeda(srv.preco)})</span></span>
                </label>
            `;
        });
    }

    // Preserva serviços já salvos no registro caso tenham sido inativados/movidos de categoria
    const faltantes = servicosArray.filter(nome => !nomesRenderizados.has(nome));
    if (faltantes.length > 0) {
        const { data: srvExtras } = await supabaseClient.from('servicos')
            .select('nome, preco')
            .in('nome', faltantes);
        faltantes.forEach(nome => {
            const extra = srvExtras?.find(s => s.nome === nome);
            const precoExtra = extra ? parseFloat(extra.preco || 0) : 0;
            const nomeEsc = escapeHtml(nome);
            contServicos.innerHTML += `
                <label class="flex items-center gap-2 bg-white border border-blue-200 px-3 py-2 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors text-sm w-full md:w-auto">
                    <input type="checkbox" class="chk-servico rounded border-gray-300 text-blue-600 focus:ring-blue-500" value="${nomeEsc}" data-preco="${precoExtra}" onchange="calcularTotalAgendamento()" checked>
                    <span>${nomeEsc} <span class="text-gray-400 text-xs">(${precoExtra > 0 ? formatarNumeroParaMoeda(precoExtra) : 'Salvo'})</span></span>
                </label>
            `;
        });
    }

    if (contServicos.innerHTML === '') {
        contServicos.innerHTML = `<span class="text-xs text-gray-400">Nenhum serviço ativo para a categoria: ${categoria}.</span>`;
    }
}

function calcularTotalAgendamento() {
    let total = 0;
    document.querySelectorAll('.chk-servico:checked').forEach(chk => {
        total += parseFloat(chk.getAttribute('data-preco') || 0);
    });
    if (typeof formatarNumeroParaMoeda === 'function') {
        document.getElementById('agen-valor').value = formatarNumeroParaMoeda(total);
    } else {
        document.getElementById('agen-valor').value = total.toFixed(2).replace('.', ',');
    }
}

async function openModalAgendamentoMaster() {
    await openModalAgendamento();
}

async function openModalAgendamento() {
    await carregarDadosFormularioAgendamento(); 
    const tituloAgen = document.getElementById('titulo-modal-agendamento');
    if (tituloAgen) tituloAgen.innerText = idEditAgendamento ? 'Editar Agendamento' : 'Novo Agendamento';
    document.getElementById('modal-agendamento').classList.remove('hidden');
    
    const tipoWrap = document.getElementById('agen-tipo-cliente-wrap');
    if (tipoWrap) tipoWrap.classList.toggle('hidden', Boolean(idEditAgendamento));

    if (!idEditAgendamento) {
        document.getElementById('form-agendamento').reset();
        alternarModoClienteAgendamento('cadastrado');
        document.getElementById('agen-data').value = formatarDataParaBanco(dataAtualFiltro);
        document.getElementById('agen-horario').value = "08:00";
        document.getElementById('agen-horario-fim').value = "09:00";
        document.getElementById('agen-status').value = "Agendado";
        document.getElementById('agen-valor').value = "";
        document.getElementById('agen-veiculo').innerHTML = '<option value="" selected>Selecione o cliente primeiro...</option>';
        document.getElementById('agen-servicos-container').innerHTML = '<span class="text-xs text-gray-400 font-bold">Selecione o veículo acima para listar os serviços corretos.</span>';
    } else {
        alternarModoClienteAgendamento('cadastrado');
    }
}

async function abrirModalAgendamentoHorario(hora) {
    idEditAgendamento = null;
    await openModalAgendamento();

    if (hora) {
        document.getElementById('agen-horario').value = hora;
        const [hStr, mStr] = hora.split(':');
        const hFim = parseInt(hStr, 10) + 1;
        if (!isNaN(hFim) && hFim <= 23 && mStr) {
            document.getElementById('agen-horario-fim').value = `${String(hFim).padStart(2, '0')}:${mStr}`;
        }
    }
}

function closeModalAgendamento() {
    document.getElementById('modal-agendamento').classList.add('hidden');
    document.getElementById('form-agendamento').reset();
    alternarModoClienteAgendamento('cadastrado');
    const tipoWrap = document.getElementById('agen-tipo-cliente-wrap');
    if (tipoWrap) tipoWrap.classList.remove('hidden');
    idEditAgendamento = null;
}

// ==========================================
// FUNÇÕES DE ORÇAMENTO
// ==========================================
const ORC_CATEGORIAS_STORAGE_KEY = 'igb_orcamento_categorias';

function salvarCategoriaOrcamentoLocal(id, categoria) {
    if (!id || !categoria) return;
    try {
        const mapa = JSON.parse(localStorage.getItem(ORC_CATEGORIAS_STORAGE_KEY) || '{}');
        mapa[String(id)] = categoria === 'Outros' ? 'Geral' : categoria;
        localStorage.setItem(ORC_CATEGORIAS_STORAGE_KEY, JSON.stringify(mapa));
    } catch (e) {}
}

function obterCategoriaOrcamentoLocal(id) {
    if (!id) return null;
    try {
        const mapa = JSON.parse(localStorage.getItem(ORC_CATEGORIAS_STORAGE_KEY) || '{}');
        return mapa[String(id)] || null;
    } catch (e) {
        return null;
    }
}

async function detectarCategoriaOrcamento(orc) {
    if (!orc) return 'Geral';

    // 1. Categoria salva localmente para este orçamento
    const catLocal = obterCategoriaOrcamentoLocal(orc.id);
    if (catLocal) return catLocal;

    // 2. Se cliente e veículo já existem na tabela veiculos, usa a categoria cadastrada
    if (orc.cliente_nome && orc.veiculo) {
        try {
            const { data: vei } = await supabaseClient
                .from('veiculos')
                .select('categoria')
                .eq('cliente_nome', orc.cliente_nome)
                .eq('nome', orc.veiculo)
                .eq('apagado', 'N')
                .maybeSingle();
            if (vei && vei.categoria) {
                return vei.categoria === 'Outros' ? 'Geral' : vei.categoria;
            }
        } catch (e) {}
    }

    // 3. Infere pela combinação de serviços salvos e valor_total mais próximo
    if (orc.servicos && orc.servicos.trim() !== '') {
        try {
            const servicosArray = orc.servicos.split(',').map(s => s.trim()).filter(Boolean);
            if (servicosArray.length > 0) {
                const { data: servicosDb } = await supabaseClient
                    .from('servicos')
                    .select('nome, categoria, preco')
                    .eq('apagado', 'N')
                    .in('nome', servicosArray);

                if (servicosDb && servicosDb.length > 0) {
                    const porCategoria = {};
                    servicosDb.forEach(s => {
                        const cat = s.categoria === 'Outros' ? 'Geral' : (s.categoria || 'Geral');
                        if (!porCategoria[cat]) porCategoria[cat] = { nomes: new Set(), soma: 0 };
                        if (!porCategoria[cat].nomes.has(s.nome)) {
                            porCategoria[cat].nomes.add(s.nome);
                            porCategoria[cat].soma += parseFloat(s.preco || 0);
                        }
                    });

                    const valorAlvo = parseFloat(orc.valor_total || 0);
                    let melhorCat = null;
                    let melhorQtd = -1;
                    let menorDiff = Infinity;

                    Object.keys(porCategoria).forEach(cat => {
                        const qtd = porCategoria[cat].nomes.size;
                        const diff = Math.abs(porCategoria[cat].soma - valorAlvo);
                        if (qtd > melhorQtd || (qtd === melhorQtd && diff < menorDiff)) {
                            melhorQtd = qtd;
                            menorDiff = diff;
                            melhorCat = cat;
                        }
                    });

                    if (melhorCat) return melhorCat;
                }
            }
        } catch (e) {}
    }

    return 'Geral';
}

// NOVA FUNÇÃO: Carrega serviços filtrados pela categoria escolhida no Select do Orçamento
async function carregarServicosOrcamento(categoria, servicosSelecionadosStr = '') {
    const contServicos = document.getElementById('orc-servicos-container');
    
    if(!categoria) {
        contServicos.innerHTML = '<span class="text-xs text-gray-400 font-bold">Selecione a Categoria acima para listar os serviços corretos.</span>';
        return;
    }

    contServicos.innerHTML = '<span class="text-xs text-gray-400">Carregando serviços...</span>';

    const { data: servicos } = await supabaseClient.from('servicos')
        .select('nome, preco')
        .eq('apagado', 'N')
        .eq('status', 'Ativo')
        .eq('categoria', categoria)
        .order('nome');

    contServicos.innerHTML = '';
    const servicosArray = servicosSelecionadosStr.split(',').map(s => s.trim()).filter(Boolean);
    const nomesRenderizados = new Set();

    if (servicos && servicos.length > 0) {
        servicos.forEach(srv => {
            nomesRenderizados.add(srv.nome);
            const isChecked = servicosArray.includes(srv.nome) ? 'checked' : '';
            const nomeEsc = escapeHtml(srv.nome);
            contServicos.innerHTML += `
                <label class="flex items-center gap-2 bg-white border border-gray-200 px-3 py-2 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors text-sm w-full md:w-auto">
                    <input type="checkbox" class="chk-servico-orc rounded border-purple-300 text-purple-600 focus:ring-purple-500" value="${nomeEsc}" data-preco="${srv.preco}" onchange="calcularTotalOrcamento()" ${isChecked}>
                    <span>${nomeEsc} <span class="text-gray-400 text-xs">(${formatarNumeroParaMoeda(srv.preco)})</span></span>
                </label>
            `;
        });
    }

    const faltantes = servicosArray.filter(nome => !nomesRenderizados.has(nome));
    if (faltantes.length > 0) {
        const { data: srvExtras } = await supabaseClient.from('servicos')
            .select('nome, preco')
            .in('nome', faltantes);
        faltantes.forEach(nome => {
            const extra = srvExtras?.find(s => s.nome === nome);
            const precoExtra = extra ? parseFloat(extra.preco || 0) : 0;
            const nomeEsc = escapeHtml(nome);
            contServicos.innerHTML += `
                <label class="flex items-center gap-2 bg-white border border-purple-200 px-3 py-2 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors text-sm w-full md:w-auto">
                    <input type="checkbox" class="chk-servico-orc rounded border-purple-300 text-purple-600 focus:ring-purple-500" value="${nomeEsc}" data-preco="${precoExtra}" onchange="calcularTotalOrcamento()" checked>
                    <span>${nomeEsc} <span class="text-gray-400 text-xs">(${precoExtra > 0 ? formatarNumeroParaMoeda(precoExtra) : 'Salvo'})</span></span>
                </label>
            `;
        });
    }

    if (contServicos.innerHTML === '') {
        contServicos.innerHTML = `<span class="text-xs text-gray-400">Nenhum serviço ativo para a categoria: ${categoria}.</span>`;
    }
}

function calcularTotalOrcamento() {
    let total = 0;
    document.querySelectorAll('.chk-servico-orc:checked').forEach(chk => {
        total += parseFloat(chk.getAttribute('data-preco') || 0);
    });
    if (typeof formatarNumeroParaMoeda === 'function') {
        document.getElementById('orc-valor').value = formatarNumeroParaMoeda(total);
    } else {
        document.getElementById('orc-valor').value = total.toFixed(2).replace('.', ',');
    }
}

function popularSelectClientesOrcamento() {
    const sel = document.getElementById('orc-cliente-select');
    if (!sel) return;
    sel.innerHTML = '<option value="" disabled selected>Selecione um cliente...</option>';
    baseClientesAgenCache.forEach(cli => {
        const nomeEsc = escapeHtml(cli.nome);
        sel.innerHTML += `<option value="${nomeEsc}">${nomeEsc}</option>`;
    });
}

window.alternarModoClienteOrcamento = function(modo) {
    orcModoNovoCliente = (modo === 'novo');

    const btnCad = document.getElementById('btn-orc-cli-cadastrado');
    const btnNovo = document.getElementById('btn-orc-cli-novo');
    const blocoCad = document.getElementById('orc-bloco-cadastrado');
    const blocoNovo = document.getElementById('orc-bloco-novo-cliente');
    const alertaDup = document.getElementById('orc-alerta-cli-existente');

    const selCli = document.getElementById('orc-cliente-select');
    const selVei = document.getElementById('orc-veiculo-select');
    const inpNome = document.getElementById('orc-cliente');
    const selCat = document.getElementById('orc-veiculo-categoria');
    const inpVei = document.getElementById('orc-veiculo');

    const clsAtivo = 'px-3 py-1 rounded-md text-xs font-bold bg-purple-600 text-white shadow-sm transition-colors';
    const clsInativo = 'px-3 py-1 rounded-md text-xs font-bold text-gray-600 hover:text-gray-900 transition-colors';

    if (orcModoNovoCliente) {
        if (btnCad) btnCad.className = clsInativo;
        if (btnNovo) btnNovo.className = clsAtivo;
        if (blocoCad) blocoCad.classList.add('hidden');
        if (blocoNovo) blocoNovo.classList.remove('hidden');

        if (selCli) selCli.required = false;
        if (selVei) selVei.required = false;
        if (inpNome) inpNome.required = true;
        if (selCat) selCat.required = true;
        if (inpVei) inpVei.required = true;

        const catAtual = selCat ? selCat.value : '';
        if (catAtual) {
            carregarServicosOrcamento(catAtual);
        } else {
            document.getElementById('orc-servicos-container').innerHTML = '<span class="text-xs text-gray-400 font-bold">Selecione a Categoria acima para listar os serviços corretos.</span>';
        }
        if (inpNome) inpNome.focus();
    } else {
        if (btnCad) btnCad.className = clsAtivo;
        if (btnNovo) btnNovo.className = clsInativo;
        if (blocoCad) blocoCad.classList.remove('hidden');
        if (blocoNovo) blocoNovo.classList.add('hidden');
        if (alertaDup) alertaDup.classList.add('hidden');

        if (selCli) selCli.required = true;
        if (selVei) selVei.required = true;
        if (inpNome) inpNome.required = false;
        if (selCat) selCat.required = false;
        if (inpVei) inpVei.required = false;
    }
};

window.selecionarClienteCadastradoOrcamento = async function(clienteNome, veiculoPreSel = null, servicosJaSel = '') {
    const selVei = document.getElementById('orc-veiculo-select');
    if (!selVei) return;

    const cliObj = baseClientesAgenCache.find(c => agenNormTexto(c.nome) === agenNormTexto(clienteNome));
    document.getElementById('orc-cliente').value = cliObj ? cliObj.nome : (clienteNome || '');
    const inpTel = document.getElementById('orc-telefone');
    if (inpTel) {
        inpTel.value = cliObj ? (cliObj.telefone || '') : '';
        if (typeof mascaraTelefone === 'function' && inpTel.value) mascaraTelefone(inpTel);
    }

    const veis = baseVeiculosPorCliCache[agenNormTexto(clienteNome)] || [];
    selVei.innerHTML = '<option value="" disabled selected>Selecione um veículo...</option>';

    let veiculoAlvo = null;
    if (veis.length > 0) {
        veis.forEach(v => {
            const desc = v.cor ? `${v.nome} (${v.cor})` : v.nome;
            const catNorm = (!v.categoria || v.categoria === 'Outros') ? 'Geral' : v.categoria;
            const isSel = veiculoPreSel && agenNormTexto(v.nome) === agenNormTexto(veiculoPreSel);
            if (isSel) veiculoAlvo = v;
            selVei.innerHTML += `<option value="${escapeHtml(v.nome)}" data-categoria="${escapeHtml(catNorm)}" data-cor="${escapeHtml(v.cor || '')}" data-ano="${escapeHtml(v.ano || '')}" ${isSel ? 'selected' : ''}>${escapeHtml(desc)}</option>`;
        });

        // Se só tem 1 veículo cadastrado e nenhum foi pré-selecionado, já escolhe automaticamente!
        if (!veiculoAlvo && !veiculoPreSel && veis.length === 1) {
            veiculoAlvo = veis[0];
            selVei.value = veiculoAlvo.nome;
        }
    } else {
        selVei.innerHTML = '<option value="" disabled selected>Nenhum veículo cadastrado para este cliente</option>';
    }

    if (veiculoPreSel && !veiculoAlvo) {
        const preEsc = escapeHtml(veiculoPreSel);
        selVei.innerHTML += `<option value="${preEsc}" data-categoria="Geral" data-cor="" data-ano="" selected>${preEsc} (Não cadastrado)</option>`;
        selVei.value = veiculoPreSel;
        veiculoAlvo = { nome: veiculoPreSel, categoria: 'Geral', cor: '', ano: '' };
    }

    if (veiculoAlvo) {
        await selecionarVeiculoCadastradoOrcamento(veiculoAlvo.nome, servicosJaSel);
    } else {
        document.getElementById('orc-veiculo').value = '';
        document.getElementById('orc-veiculo-cor').value = '';
        document.getElementById('orc-veiculo-ano').value = '';
        document.getElementById('orc-veiculo-categoria').value = '';
        document.getElementById('orc-servicos-container').innerHTML = '<span class="text-xs text-gray-400 font-bold">Selecione o veículo acima para listar os serviços corretos.</span>';
    }
};

window.selecionarVeiculoCadastradoOrcamento = async function(veiculoNome, servicosJaSel = '') {
    const selVei = document.getElementById('orc-veiculo-select');
    if (!selVei) return;
    const opt = Array.from(selVei.options).find(o => o.value === veiculoNome) || selVei.options[selVei.selectedIndex];
    if (!opt || !opt.value) return;

    const cat = opt.getAttribute('data-categoria') || 'Geral';
    const cor = opt.getAttribute('data-cor') || '';
    const ano = opt.getAttribute('data-ano') || '';

    document.getElementById('orc-veiculo').value = opt.value;
    document.getElementById('orc-veiculo-cor').value = cor;
    document.getElementById('orc-veiculo-ano').value = ano;
    document.getElementById('orc-veiculo-categoria').value = cat;

    await carregarServicosOrcamento(cat, servicosJaSel);
};

window.verificarDuplicidadeNovoClienteOrcamento = function() {
    const alertaBox = document.getElementById('orc-alerta-cli-existente');
    const listaBox = document.getElementById('orc-lista-cli-duplicados');
    if (!alertaBox || !listaBox) return;

    const nomeDigitado = agenNormTexto(document.getElementById('orc-cliente')?.value || '');
    const telDigitado = (document.getElementById('orc-telefone')?.value || '').replace(/\D/g, '');

    if (nomeDigitado.length < 3 && telDigitado.length < 6) {
        alertaBox.classList.add('hidden');
        listaBox.innerHTML = '';
        return;
    }

    const matches = baseClientesAgenCache.filter(cli => {
        const nCli = agenNormTexto(cli.nome);
        const tCli = (cli.telefone || '').replace(/\D/g, '');
        const matchTel = telDigitado.length >= 6 && tCli.includes(telDigitado);
        const matchNome = nomeDigitado.length >= 3 && (nCli.includes(nomeDigitado) || nomeDigitado.includes(nCli));
        return matchTel || matchNome;
    }).slice(0, 3);

    if (matches.length === 0) {
        alertaBox.classList.add('hidden');
        listaBox.innerHTML = '';
        return;
    }

    listaBox.innerHTML = matches.map(cli => {
        const veis = baseVeiculosPorCliCache[agenNormTexto(cli.nome)] || [];
        const veisStr = veis.length > 0 ? veis.map(v => v.nome).join(', ') : 'Sem veículo';
        const nomeJs = escapeJsAttr(cli.nome);
        return `
            <div class="flex flex-wrap items-center justify-between gap-2 bg-white border border-yellow-200 rounded-lg px-3 py-2">
                <div class="min-w-0 flex-1">
                    <p class="text-xs font-bold text-gray-900 truncate">${escapeHtml(cli.nome)} <span class="font-normal text-gray-500">• ${escapeHtml(cli.telefone || 'Sem tel.')}</span></p>
                    <p class="text-[10px] text-gray-500 truncate"><i class="ph ph-car"></i> ${escapeHtml(veisStr)}</p>
                </div>
                <button type="button" onclick="usarClienteExistenteNoOrcamento('${nomeJs}')" class="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-[11px] font-bold shrink-0 transition-colors">
                    Usar este cadastro
                </button>
            </div>
        `;
    }).join('');

    alertaBox.classList.remove('hidden');
};

window.usarClienteExistenteNoOrcamento = async function(nomeCliente) {
    alternarModoClienteOrcamento('cadastrado');
    const selCli = document.getElementById('orc-cliente-select');
    if (selCli) {
        selCli.value = nomeCliente;
        await selecionarClienteCadastradoOrcamento(nomeCliente);
    }
};

async function openModalOrcamento() {
    await carregarBaseClientesEVeiculosAgendamento();
    popularSelectClientesOrcamento();
    const tituloOrc = document.getElementById('titulo-modal-orcamento');
    if (tituloOrc) tituloOrc.innerText = idEditOrcamento ? 'Editar Orçamento' : 'Novo Orçamento';
    document.getElementById('modal-orcamento').classList.remove('hidden');

    if (!idEditOrcamento) {
        document.getElementById('form-orcamento').reset();
        alternarModoClienteOrcamento('cadastrado');
        document.getElementById('orc-data').value = formatarDataParaBanco(dataAtualFiltro);
        document.getElementById('orc-status').value = "Orçamento";
        document.getElementById('orc-is-agendamento').checked = false;
        toggleOrcamentoAgendar();
        document.getElementById('orc-veiculo-select').innerHTML = '<option value="" selected>Selecione o cliente primeiro...</option>';
        document.getElementById('orc-veiculo-categoria').value = "";
        document.getElementById('orc-servicos-container').innerHTML = '<span class="text-xs text-gray-400 font-bold">Selecione o veículo acima para listar os serviços corretos.</span>';
    }
}

function closeModalOrcamento() {
    document.getElementById('modal-orcamento').classList.add('hidden');
    document.getElementById('form-orcamento').reset();
    alternarModoClienteOrcamento('cadastrado');
    idEditOrcamento = null;
}

async function toggleOrcamentoAgendar() {
    const isAgendar = document.getElementById('orc-is-agendamento').checked;
    const section = document.getElementById('orc-agendamento-section');
    const statusField = document.getElementById('orc-status');
    const btnSalvar = document.getElementById('btn-salvar-orc');

    const inpOrcIni = document.getElementById('orc-horario');
    const inpOrcFim = document.getElementById('orc-horario-fim');

    if (isAgendar) {
        section.classList.remove('hidden');
        statusField.value = 'Agendado';
        statusField.disabled = true;
        btnSalvar.innerHTML = 'Aprovar e Agendar';
        btnSalvar.classList.remove('bg-purple-600', 'hover:bg-purple-700');
        btnSalvar.classList.add('bg-blue-600', 'hover:bg-blue-700');
        if (inpOrcIni) inpOrcIni.required = true;
        if (inpOrcFim) inpOrcFim.required = true;
        await carregarMiniGradeOrcamento();
    } else {
        section.classList.add('hidden');
        statusField.disabled = false;
        if (statusField.value === 'Agendado') statusField.value = 'Orçamento';
        btnSalvar.innerHTML = 'Salvar Orçamento';
        btnSalvar.classList.add('bg-purple-600', 'hover:bg-purple-700');
        btnSalvar.classList.remove('bg-blue-600', 'hover:bg-blue-700');
        if (inpOrcIni) { inpOrcIni.required = false; inpOrcIni.value = ''; }
        if (inpOrcFim) { inpOrcFim.required = false; inpOrcFim.value = ''; }
    }
}

async function atualizarMiniGrade() {
    if(document.getElementById('orc-is-agendamento').checked) {
        await carregarMiniGradeOrcamento();
    }
}

async function carregarMiniGradeOrcamento() {
    const dateVal = document.getElementById('orc-data').value;
    const container = document.getElementById('orc-mini-grade');
    if(!dateVal) { container.innerHTML = ''; return; }
    
    container.innerHTML = '<span class="text-xs text-purple-400">Carregando horários ocupados...</span>';
    
    const { data, error } = await supabaseClient
        .from('agendamentos')
        .select('*')
        .eq('apagado', 'N')
        .eq('data_agendamento', dateVal)
        .neq('status', 'Orçamento')
        .neq('status', 'Orçamento Recusado')
        .neq('status', 'Cancelado'); 

    if (error) {
        container.innerHTML = '<span class="text-xs text-red-400">Erro ao carregar a grade.</span>';
        return;
    }

    let horariosBase = [];
    for (let h = 6; h <= 19; h++) {
        let hStr = String(h).padStart(2, '0');
        horariosBase.push(`${hStr}:00`);
        if (h < 19) horariosBase.push(`${hStr}:30`);
    }
    
    data.forEach(item => {
        let hInicio = item.horario.substring(0,5);
        if(!horariosBase.includes(hInicio)) horariosBase.push(hInicio);
        if (item.horario_fim) {
            let hFim = item.horario_fim.substring(0,5);
            if(!horariosBase.includes(hFim)) horariosBase.push(hFim);
        }
    });
    horariosBase = [...new Set(horariosBase)].sort();

    let html = '';
    horariosBase.forEach(hora => {
        let isOcupado = data.some(a => {
            let inicio = a.horario.substring(0,5);
            let fim = a.horario_fim ? a.horario_fim.substring(0,5) : null;
            if (fim) return hora >= inicio && hora < fim; 
            else return hora === inicio;
        });

        if (isOcupado) {
            html += `<div class="bg-gray-100 border border-gray-200 text-gray-400 text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-not-allowed flex items-center gap-1" title="Ocupado">${hora} <i class="ph-fill ph-lock-key"></i></div>`;
        } else {
            html += `<div onclick="selecionarHoraOrcamento('${hora}')" class="bg-purple-50 border border-purple-200 text-purple-700 hover:bg-purple-600 hover:border-purple-600 hover:text-white text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition-colors shadow-sm">${hora}</div>`;
        }
    });

    container.innerHTML = html;
}

window.selecionarHoraOrcamento = function(hora) {
    document.getElementById('orc-horario').value = hora;
    let h = parseInt(hora.split(':')[0]) + 1;
    let fimSugerido = String(h).padStart(2, '0') + ':' + hora.split(':')[1];
    document.getElementById('orc-horario-fim').value = fimSugerido;
}

// SALVA O ORÇAMENTO E FAZ O AUTO-CADASTRO
async function salvarOrcamento(event) {
    event.preventDefault();
    
    const servicosSelecionados = Array.from(document.querySelectorAll('.chk-servico-orc:checked')).map(chk => chk.value).join(', ');
    let valorPuro = document.getElementById('orc-valor').value || '0';
    let valorCalculado = parseFloat(valorPuro.replace('R$', '').replace(/\./g, '').replace(',', '.').trim()) || 0;
    
    const isAgendamento = document.getElementById('orc-is-agendamento').checked;
    let hInicio = isAgendamento ? document.getElementById('orc-horario').value : '08:00';
    let hFim = isAgendamento ? document.getElementById('orc-horario-fim').value : null;

    if (isAgendamento) {
        if (!hInicio || !hFim) {
            await igbAlert('Para transformar o orçamento em agendamento, informe o horário de Início e o horário de Fim.', { titulo: 'Horário obrigatório', tipo: 'warning' });
            return;
        }
        if (hFim <= hInicio) {
            await igbAlert('O horário de Fim precisa ser maior que o horário de Início.', { titulo: 'Horário inválido', tipo: 'warning' });
            document.getElementById('orc-horario-fim')?.focus();
            return;
        }
    }

    let cliNome = orcModoNovoCliente
        ? (document.getElementById('orc-cliente').value || '').trim()
        : (document.getElementById('orc-cliente-select')?.value || document.getElementById('orc-cliente').value || '').trim();
    let cliTel = (document.getElementById('orc-telefone').value || '').trim();
    let veiModelo = orcModoNovoCliente
        ? (document.getElementById('orc-veiculo').value || '').trim()
        : (document.getElementById('orc-veiculo-select')?.value || document.getElementById('orc-veiculo').value || '').trim();
    let veiCor = (document.getElementById('orc-veiculo-cor').value || '').trim();
    let veiAno = (document.getElementById('orc-veiculo-ano').value || '').trim();
    let veiCategoria = document.getElementById('orc-veiculo-categoria').value || 'Geral';

    if (!cliNome) {
        await igbAlert('Selecione um cliente cadastrado ou informe o nome do novo cliente.', { titulo: 'Cliente obrigatório', tipo: 'warning' });
        return;
    }
    if (orcModoNovoCliente && !veiModelo) {
        await igbAlert('Informe o modelo do veículo do cliente.', { titulo: 'Veículo obrigatório', tipo: 'warning' });
        document.getElementById('orc-veiculo')?.focus();
        return;
    }

    // Se for cliente novo e já existir cadastro exato, permite Cancelar (voltar), Vincular ou Criar novo
    if (orcModoNovoCliente && !idEditOrcamento) {
        const telDigitos = cliTel.replace(/\D/g, '');
        const duplicado = baseClientesAgenCache.find(cli => {
            const nIgual = agenNormTexto(cli.nome) === agenNormTexto(cliNome);
            const tCli = (cli.telefone || '').replace(/\D/g, '');
            const tIgual = telDigitos.length >= 10 && tCli === telDigitos;
            return nIgual || tIgual;
        });
        if (duplicado) {
            const escolha = await igbChoice(
                `Já existe um cliente cadastrado com estes dados:\n\n• ${duplicado.nome} (${duplicado.telefone || 'sem telefone'})\n\nComo deseja prosseguir?`,
                {
                    titulo: 'Cliente já cadastrado na base',
                    tipo: 'warning',
                    textoPrimario: 'Vincular ao existente',
                    textoSecundario: 'Criar novo',
                    textoCancelar: 'Cancelar'
                }
            );
            if (escolha === 'cancel') return;
            if (escolha === 'primary') {
                cliNome = duplicado.nome;
                if (!cliTel && duplicado.telefone) cliTel = duplicado.telefone;
            }
        }
    }

    if (isAgendamento) {
        if (cliNome) {
            const { data: cliExistente } = await supabaseClient.from('clientes').select('id').eq('nome', cliNome).eq('apagado', 'N');
            if (!cliExistente || cliExistente.length === 0) {
                await supabaseClient.from('clientes').insert([{ nome: cliNome, telefone: cliTel, apagado: 'N' }]);
            }
            if (veiModelo) {
                const { data: veiExistente } = await supabaseClient.from('veiculos').select('id').eq('nome', veiModelo).eq('cliente_nome', cliNome).eq('apagado', 'N');
                if (!veiExistente || veiExistente.length === 0) {
                    await supabaseClient.from('veiculos').insert([{
                        nome: veiModelo,
                        categoria: veiCategoria || 'Geral',
                        cliente_nome: cliNome,
                        cor: veiCor,
                        ano: veiAno,
                        status: 'Ativo',
                        apagado: 'N'
                    }]);
                }
            }
        }
    }

    const statusFinalOrc = isAgendamento ? 'Agendado' : (document.getElementById('orc-status').value || 'Orçamento');
    const orcamento = {
        data_agendamento: document.getElementById('orc-data').value,
        horario: hInicio || '08:00', 
        horario_fim: hFim ? hFim : null, 
        cliente_nome: cliNome,
        telefone_cliente: cliTel || '-',
        veiculo: veiModelo,
        cor_veiculo: veiCor,   
        ano_veiculo: veiAno,   
        descricao: document.getElementById('orc-descricao').value,
        servicos: servicosSelecionados, 
        valor_total: valorCalculado,
        status: statusFinalOrc,
        apagado: 'N'
    };

    if (!isAgendamento) {
        orcamento.horario_fim = null; 
    }

    if (idEditOrcamento) {
        await supabaseClient.from('agendamentos').update(orcamento).eq('id', idEditOrcamento);
        salvarCategoriaOrcamentoLocal(idEditOrcamento, veiCategoria);
        registrarOrigemOrcamentoLocal(idEditOrcamento);
        if (orcamento.status === 'Agendado' || orcamento.status === 'Em Andamento' || orcamento.status === 'Finalizado') {
            const { data: finData } = await supabaseClient.from('financeiro').select('id').eq('agendamento_id', idEditOrcamento).eq('apagado', 'N').maybeSingle();
            if (!finData) {
                const geradorId = typeof gerarIdGrupo === 'function' ? gerarIdGrupo() : Date.now().toString();
                const novoFinanceiro = { tipo: 'receber', categoria: 'Agendamento', descricao: orcamento.descricao, servicos: orcamento.servicos, cliente: orcamento.cliente_nome, vencimento: orcamento.data_agendamento, valor_total: orcamento.valor_total, valor_pago: 0, status: 'Pendente', forma_pagamento: 'A Combinar', apagado: 'N', baixado: 'N', parcela: '1/1', grupo_id: geradorId, agendamento_id: idEditOrcamento };
                await supabaseClient.from('financeiro').insert([novoFinanceiro]);
            }
        }
    } else {
        const { data: insertedData } = await supabaseClient.from('agendamentos').insert([orcamento]).select();
        if (insertedData && insertedData.length > 0) {
            salvarCategoriaOrcamentoLocal(insertedData[0].id, veiCategoria);
            registrarOrigemOrcamentoLocal(insertedData[0].id);
        }
        if (insertedData && insertedData.length > 0 && orcamento.status !== 'Orçamento' && orcamento.status !== 'Orçamento Recusado' && orcamento.status !== 'Cancelado') {
            const novoId = insertedData[0].id;
            const geradorId = typeof gerarIdGrupo === 'function' ? gerarIdGrupo() : Date.now().toString();
            const novoFinanceiro = { tipo: 'receber', categoria: 'Agendamento', descricao: orcamento.descricao, servicos: orcamento.servicos, cliente: orcamento.cliente_nome, vencimento: orcamento.data_agendamento, valor_total: orcamento.valor_total, valor_pago: 0, status: 'Pendente', forma_pagamento: 'A Combinar', apagado: 'N', baixado: 'N', parcela: '1/1', grupo_id: geradorId, agendamento_id: novoId };
            await supabaseClient.from('financeiro').insert([novoFinanceiro]);
        }
    }
    
    closeModalOrcamento();
    if (orcamento.data_agendamento) {
        const [anoS, mesS, diaS] = orcamento.data_agendamento.split('-');
        if (anoS && mesS && diaS) {
            dataAtualFiltro = new Date(parseInt(anoS, 10), parseInt(mesS, 10) - 1, parseInt(diaS, 10));
            atualizarLabelDataFiltro();
        }
    }
    loadAgendamentos();
    loadOrcamentos();
    if (typeof loadClientes === 'function') loadClientes();
    if (typeof loadVeiculos === 'function') loadVeiculos();
    if (typeof loadFinanceiro === 'function') loadFinanceiro();
}


async function atualizarUltimoServicoClienteEVeiculo(clienteNome, veiculoNome) {
    if (!supabaseClient || !clienteNome) return;

    try {
        // 1. Último serviço finalizado do cliente
        const { data: ultCliList } = await supabaseClient
            .from('agendamentos')
            .select('servicos, descricao, data_agendamento, horario')
            .eq('cliente_nome', clienteNome)
            .eq('status', 'Finalizado')
            .eq('apagado', 'N')
            .order('data_agendamento', { ascending: false })
            .order('horario', { ascending: false })
            .limit(1);

        const ultCli = ultCliList && ultCliList.length > 0 ? ultCliList[0] : null;
        let textoUltimoCli = null;
        if (ultCli) {
            const nomeServ = (ultCli.servicos && ultCli.servicos.trim()) ? ultCli.servicos.trim() : (ultCli.descricao || '');
            const dataFmt = ultCli.data_agendamento ? ultCli.data_agendamento.split('-').reverse().join('/') : '';
            textoUltimoCli = dataFmt ? `${nomeServ} (${dataFmt})` : nomeServ;
        }
        await supabaseClient
            .from('clientes')
            .update({ ultimo_servico: textoUltimoCli })
            .eq('nome', clienteNome)
            .eq('apagado', 'N');

        // 2. Último serviço finalizado do veículo
        if (veiculoNome) {
            const { data: ultVeiList } = await supabaseClient
                .from('agendamentos')
                .select('servicos, descricao, data_agendamento, horario')
                .eq('cliente_nome', clienteNome)
                .eq('veiculo', veiculoNome)
                .eq('status', 'Finalizado')
                .eq('apagado', 'N')
                .order('data_agendamento', { ascending: false })
                .order('horario', { ascending: false })
                .limit(1);

            const ultVei = ultVeiList && ultVeiList.length > 0 ? ultVeiList[0] : null;
            const ultimoNomeVei = ultVei
                ? ((ultVei.servicos && ultVei.servicos.trim()) ? ultVei.servicos.trim() : (ultVei.descricao || null))
                : null;
            const ultimoDataVei = ultVei ? (ultVei.data_agendamento || null) : null;

            await supabaseClient
                .from('veiculos')
                .update({ ultimo_nome: ultimoNomeVei, ultimo_data: ultimoDataVei })
                .eq('cliente_nome', clienteNome)
                .eq('nome', veiculoNome)
                .eq('apagado', 'N');
        }
    } catch (e) {
        console.warn('Aviso ao sincronizar último serviço:', e);
    }
}

async function salvarAgendamento(event) {
    event.preventDefault();
    
    const servicosSelecionados = Array.from(document.querySelectorAll('.chk-servico:checked')).map(chk => chk.value).join(', ');
    let valorPuro = document.getElementById('agen-valor').value || '0';
    let valorCalculado = parseFloat(valorPuro.replace('R$', '').replace(/\./g, '').replace(',', '.').trim()) || 0;
    
    let hInicioAgen = document.getElementById('agen-horario').value;
    let hFim = document.getElementById('agen-horario-fim').value;

    if (!hInicioAgen || !hFim) {
        await igbAlert('Preencha tanto o horário de Início quanto o horário de Fim do agendamento.', { titulo: 'Horário obrigatório', tipo: 'warning' });
        if (!hFim) document.getElementById('agen-horario-fim')?.focus();
        return;
    }
    if (hFim <= hInicioAgen) {
        await igbAlert('O horário de Fim precisa ser maior que o horário de Início.', { titulo: 'Horário inválido', tipo: 'warning' });
        document.getElementById('agen-horario-fim')?.focus();
        return;
    }

    let clienteNomeFinal = document.getElementById('agen-cliente').value;
    let veiculoNomeFinal = document.getElementById('agen-veiculo').value;

    // Fluxo Novo Cliente (Sem Cadastro) dentro do Agendamento
    if (agenModoNovoCliente && !idEditAgendamento) {
        const novoNome = (document.getElementById('agen-novo-cli-nome')?.value || '').trim();
        const novoTel = (document.getElementById('agen-novo-cli-telefone')?.value || '').trim();
        const telDigitos = novoTel.replace(/\D/g, '');
        const novaCat = document.getElementById('agen-novo-vei-categoria')?.value || '';
        const novoModelo = (document.getElementById('agen-novo-vei-modelo')?.value || '').trim();
        const novaCor = (document.getElementById('agen-novo-vei-cor')?.value || '').trim();
        const novoAno = (document.getElementById('agen-novo-vei-ano')?.value || '').trim();

        if (!novoNome) {
            await igbAlert('Informe o nome completo do novo cliente.', { titulo: 'Campo obrigatório', tipo: 'warning' });
            document.getElementById('agen-novo-cli-nome')?.focus();
            return;
        }
        if (telDigitos.length < 10) {
            await igbAlert('Informe um telefone válido com DDD (10 ou 11 números).', { titulo: 'Telefone inválido', tipo: 'warning' });
            document.getElementById('agen-novo-cli-telefone')?.focus();
            return;
        }
        if (!novaCat) {
            await igbAlert('Selecione a categoria do veículo para listar os serviços.', { titulo: 'Categoria obrigatória', tipo: 'warning' });
            document.getElementById('agen-novo-vei-categoria')?.focus();
            return;
        }
        if (!novoModelo) {
            await igbAlert('Informe o modelo do veículo do cliente.', { titulo: 'Veículo obrigatório', tipo: 'warning' });
            document.getElementById('agen-novo-vei-modelo')?.focus();
            return;
        }

        // Valida duplicidade exata de nome ou telefone antes de inserir
        const duplicado = baseClientesAgenCache.find(cli => {
            const nIgual = agenNormTexto(cli.nome) === agenNormTexto(novoNome);
            const tCli = (cli.telefone || '').replace(/\D/g, '');
            const tIgual = telDigitos.length >= 10 && tCli === telDigitos;
            return nIgual || tIgual;
        });

        let escolhaDuplicado = 'secondary';
        if (duplicado) {
            escolhaDuplicado = await igbChoice(
                `Já existe um cliente cadastrado com estes dados:\n\n• ${duplicado.nome} (${duplicado.telefone || 'sem telefone'})\n\nComo deseja prosseguir?`,
                {
                    titulo: 'Cliente já cadastrado na base',
                    tipo: 'warning',
                    textoPrimario: 'Vincular ao existente',
                    textoSecundario: 'Criar novo',
                    textoCancelar: 'Cancelar'
                }
            );
            if (escolhaDuplicado === 'cancel') return;
        }

        if (duplicado && escolhaDuplicado === 'primary') {
            clienteNomeFinal = duplicado.nome;
        } else {
            clienteNomeFinal = novoNome;
            const { error: errCli } = await supabaseClient.from('clientes').insert([{
                nome: clienteNomeFinal,
                telefone: novoTel,
                apagado: 'N'
            }]);
            if (errCli) {
                console.error('Erro ao cadastrar novo cliente no agendamento:', errCli);
                await igbAlert('Não foi possível cadastrar o novo cliente. Tente novamente.', { titulo: 'Erro ao salvar', tipo: 'danger' });
                return;
            }
        }

        veiculoNomeFinal = novoModelo;
        const { data: veiJaExiste } = await supabaseClient
            .from('veiculos')
            .select('id')
            .eq('cliente_nome', clienteNomeFinal)
            .eq('nome', veiculoNomeFinal)
            .eq('apagado', 'N');

        if (!veiJaExiste || veiJaExiste.length === 0) {
            await supabaseClient.from('veiculos').insert([{
                nome: veiculoNomeFinal,
                categoria: novaCat || 'Geral',
                cliente_nome: clienteNomeFinal,
                cor: novaCor,
                ano: novoAno,
                status: 'Ativo',
                apagado: 'N'
            }]);
        }
    }

    const agendamento = {
        data_agendamento: document.getElementById('agen-data').value,
        horario: document.getElementById('agen-horario').value,
        horario_fim: hFim ? hFim : null,
        cliente_nome: clienteNomeFinal,
        veiculo: veiculoNomeFinal,
        descricao: document.getElementById('agen-descricao').value,
        servicos: servicosSelecionados, 
        valor_total: valorCalculado,
        status: document.getElementById('agen-status').value,
        apagado: 'N'
    };

    if (idEditAgendamento) {
        const { data: agenAntigo } = await supabaseClient
            .from('agendamentos')
            .select('cliente_nome, veiculo')
            .eq('id', idEditAgendamento)
            .maybeSingle();

        await supabaseClient.from('agendamentos').update(agendamento).eq('id', idEditAgendamento);
        const { data: finList } = await supabaseClient
            .from('financeiro')
            .select('id, valor_pago, baixado')
            .eq('agendamento_id', idEditAgendamento)
            .eq('apagado', 'N');

        if (finList && finList.length === 1) {
            const finData = finList[0];
            let novoStatus = finData.baixado === 'S' ? 'Pago' : 'Pendente';
            if (parseFloat(finData.valor_pago || 0) >= parseFloat(agendamento.valor_total) && parseFloat(agendamento.valor_total) > 0) {
                novoStatus = 'Pago';
            }
            const updateFin = {
                descricao: agendamento.descricao,
                servicos: agendamento.servicos,
                cliente: agendamento.cliente_nome,
                vencimento: agendamento.data_agendamento,
                valor_total: agendamento.valor_total,
                status: novoStatus
            };
            await supabaseClient.from('financeiro').update(updateFin).eq('id', finData.id);
        } else if (finList && finList.length > 1) {
            // Se o lançamento foi parcelado, mantém parcelas e sincroniza serviços e cliente
            await supabaseClient.from('financeiro')
                .update({ servicos: agendamento.servicos, cliente: agendamento.cliente_nome })
                .eq('agendamento_id', idEditAgendamento)
                .eq('apagado', 'N');
        } else if (agendamento.status !== 'Orçamento' && agendamento.status !== 'Cancelado') {
            const geradorId = typeof gerarIdGrupo === 'function' ? gerarIdGrupo() : Date.now().toString();
            const novoFinanceiro = { tipo: 'receber', categoria: 'Agendamento', descricao: agendamento.descricao, servicos: agendamento.servicos, cliente: agendamento.cliente_nome, vencimento: agendamento.data_agendamento, valor_total: agendamento.valor_total, valor_pago: 0, status: 'Pendente', forma_pagamento: 'A Combinar', apagado: 'N', baixado: 'N', parcela: '1/1', grupo_id: geradorId, agendamento_id: idEditAgendamento };
            await supabaseClient.from('financeiro').insert([novoFinanceiro]);
        }

        await atualizarUltimoServicoClienteEVeiculo(agendamento.cliente_nome, agendamento.veiculo);
        if (agenAntigo && (agenAntigo.cliente_nome !== agendamento.cliente_nome || agenAntigo.veiculo !== agendamento.veiculo)) {
            await atualizarUltimoServicoClienteEVeiculo(agenAntigo.cliente_nome, agenAntigo.veiculo);
        }
        if (typeof loadFinanceiro === 'function') loadFinanceiro();
    } else {
        const { data: insertedData } = await supabaseClient.from('agendamentos').insert([agendamento]).select();
        if (insertedData && insertedData.length > 0 && agendamento.status !== 'Orçamento' && agendamento.status !== 'Cancelado') {
            const novoId = insertedData[0].id;
            const geradorId = typeof gerarIdGrupo === 'function' ? gerarIdGrupo() : Date.now().toString();
            const novoFinanceiro = { tipo: 'receber', categoria: 'Agendamento', descricao: agendamento.descricao, servicos: agendamento.servicos, cliente: agendamento.cliente_nome, vencimento: agendamento.data_agendamento, valor_total: agendamento.valor_total, valor_pago: 0, status: 'Pendente', forma_pagamento: 'A Combinar', apagado: 'N', baixado: 'N', parcela: '1/1', grupo_id: geradorId, agendamento_id: novoId };
            await supabaseClient.from('financeiro').insert([novoFinanceiro]);
            if (typeof loadFinanceiro === 'function') loadFinanceiro();
        }
        await atualizarUltimoServicoClienteEVeiculo(agendamento.cliente_nome, agendamento.veiculo);
    }
    
    closeModalAgendamento();
    if (agendamento.data_agendamento) {
        const [anoS, mesS, diaS] = agendamento.data_agendamento.split('-');
        if (anoS && mesS && diaS) {
            dataAtualFiltro = new Date(parseInt(anoS, 10), parseInt(mesS, 10) - 1, parseInt(diaS, 10));
            atualizarLabelDataFiltro();
        }
    }
    loadAgendamentos();
    if (typeof loadClientes === 'function') loadClientes();
    if (typeof loadVeiculos === 'function') loadVeiculos();
}

async function editarAgendamento(id) {
    const { data } = await supabaseClient.from('agendamentos').select('*').eq('id', id).single();
    if (data) {
        
        if (data.status === 'Orçamento' || data.status === 'Orçamento Recusado') {
            idEditOrcamento = id;
            const tituloOrc = document.getElementById('titulo-modal-orcamento');
            if (tituloOrc) tituloOrc.innerText = 'Editar Orçamento';
            await carregarBaseClientesEVeiculosAgendamento();
            popularSelectClientesOrcamento();

            document.getElementById('orc-data').value = data.data_agendamento;
            document.getElementById('orc-descricao').value = data.descricao || '';
            document.getElementById('orc-valor').value = formatarNumeroParaMoeda(data.valor_total || 0);
            document.getElementById('orc-status').value = data.status;

            document.getElementById('orc-is-agendamento').checked = false;
            toggleOrcamentoAgendar();

            const categoriaDetectada = await detectarCategoriaOrcamento(data);
            const cliEncontrado = baseClientesAgenCache.find(c => agenNormTexto(c.nome) === agenNormTexto(data.cliente_nome));

            if (cliEncontrado) {
                alternarModoClienteOrcamento('cadastrado');
                const selCli = document.getElementById('orc-cliente-select');
                if (selCli) selCli.value = cliEncontrado.nome;
                await selecionarClienteCadastradoOrcamento(cliEncontrado.nome, data.veiculo || null, data.servicos || '');
                document.getElementById('orc-veiculo-categoria').value = categoriaDetectada;
                await carregarServicosOrcamento(categoriaDetectada, data.servicos || '');
            } else {
                alternarModoClienteOrcamento('novo');
                document.getElementById('orc-cliente').value = data.cliente_nome || '';
                const inputOrcTel = document.getElementById('orc-telefone');
                inputOrcTel.value = (data.telefone_cliente && data.telefone_cliente !== '-') ? data.telefone_cliente : '';
                if (typeof mascaraTelefone === 'function' && inputOrcTel.value) mascaraTelefone(inputOrcTel);
                document.getElementById('orc-veiculo').value = data.veiculo || '';
                document.getElementById('orc-veiculo-cor').value = data.cor_veiculo || '';
                document.getElementById('orc-veiculo-ano').value = data.ano_veiculo || '';
                document.getElementById('orc-veiculo-categoria').value = categoriaDetectada;
                await carregarServicosOrcamento(categoriaDetectada, data.servicos || '');
            }

            document.getElementById('modal-orcamento').classList.remove('hidden');

        } else {
            idEditAgendamento = id; 
            const tituloAgen = document.getElementById('titulo-modal-agendamento');
            if (tituloAgen) tituloAgen.innerText = 'Editar Agendamento';
            await carregarDadosFormularioAgendamento();
            alternarModoClienteAgendamento('cadastrado');
            const tipoWrap = document.getElementById('agen-tipo-cliente-wrap');
            if (tipoWrap) tipoWrap.classList.add('hidden');

            document.getElementById('agen-data').value = data.data_agendamento;
            document.getElementById('agen-horario').value = data.horario.substring(0,5);
            document.getElementById('agen-horario-fim').value = data.horario_fim ? data.horario_fim.substring(0,5) : "";
            
            const selCliente = document.getElementById('agen-cliente');
            if(Array.from(selCliente.options).some(opt => opt.value === data.cliente_nome)) {
                selCliente.value = data.cliente_nome;
            } else {
                const cliEsc = escapeHtml(data.cliente_nome);
                selCliente.innerHTML += `<option value="${cliEsc}">${cliEsc} (Não Cadastrado)</option>`;
                selCliente.value = data.cliente_nome;
            }

            // A MÁGICA CONTINUA NA EDIÇÃO: O carregarVeiculos chama a categoria e marca os serviços salvos!
            await carregarVeiculosDoCliente(data.cliente_nome, data.veiculo, data.servicos || '');

            document.getElementById('agen-descricao').value = data.descricao || '';
            document.getElementById('agen-valor').value = formatarNumeroParaMoeda(data.valor_total || 0);
            document.getElementById('agen-status').value = data.status;
            document.getElementById('modal-agendamento').classList.remove('hidden');
        }
    }
}

async function deletarAgendamento(id) {
    const confirmado = await igbConfirm('Tem certeza que deseja apagar este registro? O lançamento financeiro vinculado também será removido.', {
        titulo: 'Excluir registro',
        tipo: 'danger',
        textoConfirmar: 'Sim, apagar',
        textoCancelar: 'Cancelar'
    });
    if (confirmado) {
        const { data: agenAlvo } = await supabaseClient
            .from('agendamentos')
            .select('cliente_nome, veiculo')
            .eq('id', id)
            .maybeSingle();

        await supabaseClient.from('agendamentos').update({ apagado: 'S' }).eq('id', id);
        await supabaseClient.from('financeiro').update({ apagado: 'S' }).eq('agendamento_id', id);

        if (agenAlvo && agenAlvo.cliente_nome) {
            await atualizarUltimoServicoClienteEVeiculo(agenAlvo.cliente_nome, agenAlvo.veiculo);
        }

        loadAgendamentos();
        loadOrcamentos();
        if (typeof loadFinanceiro === 'function') loadFinanceiro();
        if (typeof loadClientes === 'function') loadClientes();
        if (typeof loadVeiculos === 'function') loadVeiculos();
    }
}

// ==========================================
// MÓDULO DE EXPORTAR ORÇAMENTO (PNG - PERSONALIZÁVEL E EDITÁVEL)
// ==========================================
let ultimoOrcamentoImpressaoItens = [];

const ORC_PRINT_BLOCOS_MAP = {
    cabecalho: 'print-orc-bloco-cabecalho',
    cliente: 'print-orc-bloco-cliente',
    veiculo: 'print-orc-bloco-veiculo',
    placa: 'print-orc-bloco-placa',
    descricao: 'print-orc-bloco-descricao',
    servicos: 'print-orc-bloco-servicos',
    total: 'print-orc-bloco-total',
    rodapeData: 'print-orc-bloco-rodape-data',
    assinatura: 'print-orc-bloco-assinatura'
};

const ORC_PRINT_CAMPOS_PADRAO = {
    cabecalho: true,
    cliente: true,
    veiculo: true,
    placa: false,
    descricao: true,
    servicos: true,
    total: true,
    rodapeData: true,
    assinatura: true
};

function formatarPrecoItemOrcPrint(preco) {
    if (preco === null || preco === undefined || preco === '' || isNaN(parseFloat(preco))) {
        return 'Sob Consulta';
    }
    return formatarNumeroParaMoeda(parseFloat(preco));
}

function renderServicosPreviewOrcamentoPrint() {
    const ulServicos = document.getElementById('print-orc-servicos-lista');
    if (!ulServicos) return;

    const validos = ultimoOrcamentoImpressaoItens.filter(it => (it.nome || '').trim() !== '');
    if (validos.length === 0) {
        ulServicos.innerHTML = '<li class="text-gray-400 text-xs italic py-1">Nenhum serviço listado.</li>';
        return;
    }

    ulServicos.innerHTML = validos.map(it => {
        const precoStr = formatarPrecoItemOrcPrint(it.preco);
        return `
            <li class="flex justify-between items-center gap-3 py-1.5 border-b border-gray-200 last:border-0 text-xs">
                <span class="text-gray-800 font-bold leading-snug">• ${escapeHtml(it.nome)}</span>
                <span class="text-gray-900 font-bold whitespace-nowrap shrink-0">${escapeHtml(precoStr)}</span>
            </li>
        `;
    }).join('');
}

function renderServicosEditorOrcamentoPrint() {
    const editor = document.getElementById('print-orc-editor-servicos');
    if (!editor) return;

    if (ultimoOrcamentoImpressaoItens.length === 0) {
        editor.innerHTML = '<span class="text-[10px] text-gray-400 italic block">Nenhum serviço adicionado</span>';
        return;
    }

    editor.innerHTML = ultimoOrcamentoImpressaoItens.map((it, idx) => {
        const nomeEsc = escapeHtml(it.nome || '');
        const precoVal = (it.preco !== null && it.preco !== undefined && !isNaN(parseFloat(it.preco)))
            ? formatarNumeroParaMoeda(parseFloat(it.preco))
            : '';
        return `
            <div class="flex items-center gap-1">
                <input type="text" value="${nomeEsc}" placeholder="Serviço" oninput="atualizarServicoOrcamentoPrint(${idx}, 'nome', this.value)" class="flex-1 min-w-0 border border-gray-200 rounded px-2 py-1 text-[11px] bg-white focus:border-blue-600 outline-none">
                <input type="text" value="${precoVal}" placeholder="R$ 0,00" oninput="atualizarServicoOrcamentoPrint(${idx}, 'preco', this.value, this)" class="w-20 border border-gray-200 rounded px-1.5 py-1 text-[11px] bg-white focus:border-blue-600 outline-none">
                <button type="button" onclick="removerServicoOrcamentoPrint(${idx})" class="text-gray-400 hover:text-red-500 p-0.5 shrink-0" title="Remover item"><i class="ph ph-trash text-xs"></i></button>
            </div>
        `;
    }).join('');
}

window.atualizarServicoOrcamentoPrint = function(idx, prop, valor, inputEl = null) {
    if (!ultimoOrcamentoImpressaoItens[idx]) return;
    if (prop === 'nome') {
        ultimoOrcamentoImpressaoItens[idx].nome = valor;
    } else if (prop === 'preco') {
        const digitos = String(valor || '').replace(/\D/g, '');
        if (digitos === '') {
            ultimoOrcamentoImpressaoItens[idx].preco = null;
            if (inputEl) inputEl.value = '';
        } else {
            const num = parseFloat(digitos) / 100;
            ultimoOrcamentoImpressaoItens[idx].preco = num;
            if (inputEl) inputEl.value = formatarNumeroParaMoeda(num);
        }
    }
    const chk = document.querySelector('.chk-orc-campo[data-campo="servicos"]');
    if (chk && !chk.checked) chk.checked = true;
    renderServicosPreviewOrcamentoPrint();
    atualizarVisibilidadeCamposOrcamento();
};

window.adicionarServicoOrcamentoPrint = function() {
    ultimoOrcamentoImpressaoItens.push({ nome: '', preco: 0 });
    const chk = document.querySelector('.chk-orc-campo[data-campo="servicos"]');
    if (chk && !chk.checked) chk.checked = true;
    renderServicosEditorOrcamentoPrint();
    renderServicosPreviewOrcamentoPrint();
    atualizarVisibilidadeCamposOrcamento();
};

window.removerServicoOrcamentoPrint = function(idx) {
    ultimoOrcamentoImpressaoItens.splice(idx, 1);
    renderServicosEditorOrcamentoPrint();
    renderServicosPreviewOrcamentoPrint();
    atualizarVisibilidadeCamposOrcamento();
};

window.atualizarVisibilidadeCamposOrcamento = function() {
    document.querySelectorAll('.chk-orc-campo').forEach(chk => {
        const campo = chk.getAttribute('data-campo');
        const blocoId = ORC_PRINT_BLOCOS_MAP[campo];
        const blocoEl = blocoId ? document.getElementById(blocoId) : null;
        if (!blocoEl) return;
        blocoEl.classList.toggle('hidden', !chk.checked);
    });
};

window.atualizarCampoTextoOrcamento = function(campo, valor) {
    let chkCampo = campo;
    if (campo === 'titulo') chkCampo = 'cabecalho';
    if (campo === 'validade' || campo === 'data') chkCampo = 'rodapeData';
    const chk = document.querySelector(`.chk-orc-campo[data-campo="${chkCampo}"]`);

    if (campo === 'titulo') {
        document.getElementById('print-orc-titulo').innerText = (valor || '').trim() || 'ORÇAMENTO DE SERVIÇOS';
    } else if (campo === 'cliente') {
        document.getElementById('print-orc-cliente').innerText = (valor || '').trim() || '-';
    } else if (campo === 'veiculo') {
        document.getElementById('print-orc-veiculo').innerText = (valor || '').trim() || '-';
    } else if (campo === 'placa') {
        const limpo = (valor || '').toUpperCase();
        const inp = document.getElementById('input-print-orc-placa');
        if (inp && inp.value !== limpo) inp.value = limpo;
        document.getElementById('print-orc-placa').innerText = limpo.trim() || '-';
    } else if (campo === 'descricao') {
        document.getElementById('print-orc-descricao').innerText = (valor || '').trim() || '-';
    } else if (campo === 'total') {
        const inp = document.getElementById('input-print-orc-total');
        const digitos = String(valor || '').replace(/\D/g, '');
        const fmt = digitos === '' ? '' : formatarNumeroParaMoeda(parseFloat(digitos) / 100);
        if (inp && inp.value !== fmt) inp.value = fmt;
        document.getElementById('print-orc-total').innerText = fmt || 'R$ 0,00';
    } else if (campo === 'validade') {
        document.getElementById('print-orc-validade').innerText = (valor || '').trim() || '15 dias';
    } else if (campo === 'data') {
        document.getElementById('print-orc-data').innerText = (valor || '').trim() || '-';
    }

    if (chk && String(valor || '').trim() !== '' && !chk.checked) {
        chk.checked = true;
    }
    atualizarVisibilidadeCamposOrcamento();
};

window.selecionarTodosCamposOrcamento = function() {
    document.querySelectorAll('.chk-orc-campo').forEach(chk => { chk.checked = true; });
    atualizarVisibilidadeCamposOrcamento();
};

window.resetarPadraoCamposOrcamento = function() {
    document.querySelectorAll('.chk-orc-campo').forEach(chk => {
        const campo = chk.getAttribute('data-campo');
        if (campo in ORC_PRINT_CAMPOS_PADRAO) chk.checked = ORC_PRINT_CAMPOS_PADRAO[campo];
    });
    atualizarVisibilidadeCamposOrcamento();
};

async function abrirModalImprimirOrcamento(id) {
    if (!supabaseClient) return;
    
    const { data: orc } = await supabaseClient.from('agendamentos').select('*').eq('id', id).single();
    if (!orc) return;

    // Garante logo em Base64 para evitar erro de Tainted Canvas no protocolo file://
    const logoImgEl = document.getElementById('print-orc-logo-img');
    if (logoImgEl && typeof window.IGB_LOGO_BASE64 === 'string') {
        logoImgEl.src = window.IGB_LOGO_BASE64;
    }

    const dataFormatada = orc.data_agendamento.split('-').reverse().join('/');
    const clienteTxt = orc.cliente_nome || '-';
    let infoVeiculo = orc.veiculo || '';
    if (orc.cor_veiculo) infoVeiculo += ` | ${orc.cor_veiculo}`;
    if (orc.ano_veiculo) infoVeiculo += ` | ${orc.ano_veiculo}`;
    const placaTxt = (orc.placa_veiculo || orc.placa || '').toUpperCase();
    const descTxt = orc.descricao || '-';
    const totalFmt = formatarNumeroParaMoeda(orc.valor_total || 0);

    document.getElementById('print-orc-titulo').innerText = 'ORÇAMENTO DE SERVIÇOS';
    document.getElementById('print-orc-cliente').innerText = clienteTxt;
    document.getElementById('print-orc-veiculo').innerText = infoVeiculo || '-';
    document.getElementById('print-orc-placa').innerText = placaTxt || '-';
    document.getElementById('print-orc-descricao').innerText = descTxt;
    document.getElementById('print-orc-validade').innerText = '15 dias';
    document.getElementById('print-orc-data').innerText = dataFormatada;
    document.getElementById('print-orc-total').innerText = totalFmt;

    const setVal = (elId, v) => { const el = document.getElementById(elId); if (el) el.value = v; };
    setVal('input-print-orc-titulo', 'ORÇAMENTO DE SERVIÇOS');
    setVal('input-print-orc-cliente', clienteTxt === '-' ? '' : clienteTxt);
    setVal('input-print-orc-veiculo', infoVeiculo);
    setVal('input-print-orc-placa', placaTxt);
    setVal('input-print-orc-descricao', descTxt === '-' ? '' : descTxt);
    setVal('input-print-orc-total', totalFmt);
    setVal('input-print-orc-validade', '15 dias');
    setVal('input-print-orc-data', dataFormatada);

    ultimoOrcamentoImpressaoItens = [];
    if (orc.servicos && orc.servicos.trim() !== '') {
        const categoriaOrc = await detectarCategoriaOrcamento(orc);
        if (typeof window.buscarServicosDetalhados === 'function') {
            ultimoOrcamentoImpressaoItens = await window.buscarServicosDetalhados(orc.servicos, categoriaOrc, orc.valor_total || 0);
        } else {
            const servicosArray = orc.servicos.split(',').map(s => s.trim()).filter(Boolean);
            const { data: servicosDb } = await supabaseClient
                .from('servicos')
                .select('nome, preco, categoria')
                .eq('apagado', 'N')
                .in('nome', servicosArray);
            servicosArray.forEach(srvNome => {
                const srvFound = servicosDb?.find(s => s.nome === srvNome && (s.categoria === categoriaOrc || (categoriaOrc === 'Geral' && s.categoria === 'Outros')))
                    || servicosDb?.find(s => s.nome === srvNome);
                ultimoOrcamentoImpressaoItens.push({ nome: srvNome, preco: srvFound ? parseFloat(srvFound.preco || 0) : null });
            });
        }
    }

    renderServicosEditorOrcamentoPrint();
    renderServicosPreviewOrcamentoPrint();

    document.querySelectorAll('.chk-orc-campo').forEach(chk => {
        const campo = chk.getAttribute('data-campo');
        if (campo === 'placa') {
            chk.checked = placaTxt !== '';
        } else {
            chk.checked = campo in ORC_PRINT_CAMPOS_PADRAO ? ORC_PRINT_CAMPOS_PADRAO[campo] : true;
        }
    });
    atualizarVisibilidadeCamposOrcamento();

    document.getElementById('modal-imprimir-orcamento').classList.remove('hidden');
}

function fecharModalImprimirOrcamento() {
    document.getElementById('modal-imprimir-orcamento').classList.add('hidden');
}

function gerarOrcamentoCanvasNativo() {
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
            return el ? el.innerText.trim() : '-';
        };

        const quebrar = (ctx, texto, maxLargura) => {
            if (typeof quebrarLinhasCanvas === 'function') return quebrarLinhasCanvas(ctx, texto, maxLargura);
            const palavras = String(texto || '').split(/\s+/);
            const linhas = [];
            let atual = '';
            palavras.forEach(p => {
                const teste = atual ? `${atual} ${p}` : p;
                if (ctx.measureText(teste).width > maxLargura && atual) {
                    linhas.push(atual);
                    atual = p;
                } else {
                    atual = teste;
                }
            });
            if (atual) linhas.push(atual);
            return linhas.length ? linhas : ['-'];
        };

        const medirCanvas = document.createElement('canvas');
        const mCtx = medirCanvas.getContext('2d');
        mCtx.font = '700 14px Poppins, sans-serif';

        const campos = [
            { bloco: 'print-orc-bloco-cliente', label: 'Cliente:', valor: getText('print-orc-cliente'), bold: true },
            { bloco: 'print-orc-bloco-veiculo', label: 'Veículo:', valor: getText('print-orc-veiculo'), bold: false },
            { bloco: 'print-orc-bloco-placa', label: 'Placa:', valor: getText('print-orc-placa').toUpperCase(), bold: true },
            { bloco: 'print-orc-bloco-descricao', label: 'Descrição:', valor: getText('print-orc-descricao'), bold: false }
        ];

        let altura = padTop;
        if (isVisible('print-orc-bloco-cabecalho')) altura += 132;
        campos.forEach(c => {
            if (isVisible(c.bloco)) {
                c._linhas = quebrar(mCtx, c.valor || '-', contentWidth);
                altura += 20 + (c._linhas.length * 20) + 12;
            }
        });

        const validos = ultimoOrcamentoImpressaoItens.filter(it => (it.nome || '').trim() !== '');
        const itens = validos.length > 0 ? validos : [{ nome: 'Nenhum serviço listado.', preco: null, _vazio: true }];
        if (isVisible('print-orc-bloco-servicos')) {
            altura += 40 + (itens.length * 28) + 20;
        }
        if (isVisible('print-orc-bloco-total')) altura += 48;
        if (isVisible('print-orc-bloco-rodape-data')) altura += 46;
        if (isVisible('print-orc-bloco-assinatura')) altura += 44;
        altura += 20;

        const canvas = document.createElement('canvas');
        canvas.width = width * scale;
        canvas.height = Math.max(altura, 220) * scale;
        const ctx = canvas.getContext('2d');
        ctx.scale(scale, scale);

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, canvas.height / scale);
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 1;
        ctx.strokeRect(0.5, 0.5, width - 1, (canvas.height / scale) - 1);

        const desenharRestante = (yInicial) => {
            let y = yInicial;
            ctx.textAlign = 'left';

            campos.forEach(c => {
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
                y += 12;
            });

            if (isVisible('print-orc-bloco-servicos')) {
                ctx.save();
                ctx.setLineDash([4, 4]);
                ctx.strokeStyle = '#e5e7eb';
                ctx.beginPath();
                ctx.moveTo(padX, y + 4);
                ctx.lineTo(width - padX, y + 4);
                ctx.stroke();
                ctx.restore();
                y += 20;

                ctx.font = '700 12px Poppins, sans-serif';
                ctx.fillStyle = '#6b7280';
                ctx.fillText('Serviços e Valores:', padX, y + 8);
                y += 18;

                const boxH = itens.length * 28 + 12;
                ctx.fillStyle = '#f9fafb';
                ctx.strokeStyle = '#e5e7eb';
                ctx.lineWidth = 1;
                ctx.fillRect(padX, y, contentWidth, boxH);
                ctx.strokeRect(padX + 0.5, y + 0.5, contentWidth - 1, boxH - 1);

                let yItem = y + 6;
                itens.forEach((it, idx) => {
                    ctx.textAlign = 'left';
                    ctx.font = '700 12px Poppins, sans-serif';
                    ctx.fillStyle = it._vazio ? '#9ca3af' : '#1f2937';
                    ctx.fillText(it._vazio ? it.nome : `• ${it.nome}`, padX + 10, yItem + 16);

                    if (!it._vazio) {
                        ctx.textAlign = 'right';
                        ctx.font = '700 12px Poppins, sans-serif';
                        ctx.fillStyle = '#111827';
                        ctx.fillText(formatarPrecoItemOrcPrint(it.preco), width - padX - 10, yItem + 16);
                    }

                    if (idx < itens.length - 1) {
                        ctx.strokeStyle = '#e5e7eb';
                        ctx.beginPath();
                        ctx.moveTo(padX + 10, yItem + 26);
                        ctx.lineTo(width - padX - 10, yItem + 26);
                        ctx.stroke();
                    }
                    yItem += 28;
                });

                y += boxH + 14;
            }

            if (isVisible('print-orc-bloco-total')) {
                ctx.strokeStyle = '#e5e7eb';
                ctx.beginPath();
                ctx.moveTo(padX, y);
                ctx.lineTo(width - padX, y);
                ctx.stroke();
                y += 26;

                ctx.textAlign = 'left';
                ctx.font = '700 13px Poppins, sans-serif';
                ctx.fillStyle = '#6b7280';
                ctx.fillText('Total do Orçamento:', padX, y);

                ctx.textAlign = 'right';
                ctx.font = '700 20px Poppins, sans-serif';
                ctx.fillStyle = '#111827';
                ctx.fillText(getText('print-orc-total'), width - padX, y + 2);
                y += 22;
            }

            if (isVisible('print-orc-bloco-rodape-data')) {
                ctx.strokeStyle = '#e5e7eb';
                ctx.beginPath();
                ctx.moveTo(padX, y + 4);
                ctx.lineTo(width - padX, y + 4);
                ctx.stroke();
                y += 26;

                ctx.textAlign = 'left';
                ctx.font = '600 12px Poppins, sans-serif';
                ctx.fillStyle = '#6b7280';
                ctx.fillText(`Validade: ${getText('print-orc-validade')}`, padX, y);

                ctx.textAlign = 'right';
                ctx.fillText(`Data: ${getText('print-orc-data')}`, width - padX, y);
                y += 32;
            }

            if (isVisible('print-orc-bloco-assinatura')) {
                ctx.textAlign = 'center';
                ctx.font = '700 10px Poppins, sans-serif';
                ctx.fillStyle = '#9ca3af';
                ctx.fillText('IGB ESTÉTICA AUTOMOTIVA', width / 2, y);
            }

            resolve(canvas);
        };

        if (isVisible('print-orc-bloco-cabecalho')) {
            const boxW = 128;
            const boxH = 56;
            const boxX = (width - boxW) / 2;
            const boxY = padTop;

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

            const desenharTitulo = () => {
                ctx.textAlign = 'center';
                ctx.font = '700 19px Poppins, sans-serif';
                ctx.fillStyle = '#111827';
                ctx.fillText(getText('print-orc-titulo') || 'ORÇAMENTO DE SERVIÇOS', width / 2, boxY + boxH + 34);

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
                    desenharTitulo();
                };
                img.onerror = desenharTitulo;
                img.src = window.IGB_LOGO_BASE64;
            } else {
                desenharTitulo();
            }
        } else {
            desenharRestante(padTop);
        }
    });
}

async function baixarOrcamentoPNG() {
    const elemento = document.getElementById('orcamento-img-content');
    const previewScroll = document.getElementById('orcamento-preview-scroll');
    const btn = document.getElementById('btn-baixar-orc-png');
    const textoOriginalBtn = btn ? btn.innerHTML : '';

    if (!elemento) {
        await igbAlert('Conteúdo do orçamento não encontrado.', { titulo: 'Erro na exportação', tipo: 'danger' });
        return;
    }

    const logoImgEl = document.getElementById('print-orc-logo-img');
    if (logoImgEl && typeof window.IGB_LOGO_BASE64 === 'string' && logoImgEl.src !== window.IGB_LOGO_BASE64) {
        logoImgEl.src = window.IGB_LOGO_BASE64;
    }

    const nomeCliBruto = (document.getElementById('print-orc-cliente')?.innerText || 'Avulso').trim();
    const nomeCliLimpo = nomeCliBruto
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-zA-Z0-9_\- ]/g, '')
        .replace(/\s+/g, '_') || 'Avulso';
    const nomeArquivo = `Orcamento_IGB_${nomeCliLimpo}.png`;

    const baixarCanvas = (canvas) => {
        if (typeof dispararDownloadCanvasPNG === 'function') {
            dispararDownloadCanvasPNG(canvas, nomeArquivo);
            return;
        }
        const imgData = canvas.toDataURL('image/png');
        const link = document.createElement('a');
        link.href = imgData;
        link.download = nomeArquivo;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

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
            canvas.toDataURL('image/png');
            baixarCanvas(canvas);
        } else {
            const canvasFallback = await gerarOrcamentoCanvasNativo();
            baixarCanvas(canvasFallback);
        }
    } catch (erro) {
        console.warn("html2canvas falhou ao exportar orçamento, usando gerador nativo:", erro);
        try {
            const canvasFallback = await gerarOrcamentoCanvasNativo();
            baixarCanvas(canvasFallback);
        } catch (erroFinal) {
            console.error("Erro ao gerar PNG do orçamento:", erroFinal);
            await igbAlert('Não foi possível gerar o PNG do orçamento.', { titulo: 'Erro na exportação', tipo: 'danger' });
        }
    } finally {
        if (previewScroll) previewScroll.scrollTop = scrollAnterior;
        if (btn) {
            btn.disabled = false;
            btn.innerHTML = textoOriginalBtn;
        }
    }
}


// ==========================================
// RECIBO NA TELA DE AGENDAMENTOS
// ==========================================
window.abrirReciboAgendamento = async function(id) {
    if (!supabaseClient) return;
    try {
        const { data: agen, error } = await supabaseClient
            .from('agendamentos')
            .select('*')
            .eq('id', id)
            .single();

        if (error || !agen) {
            console.error("Erro ao buscar agendamento para recibo:", error);
            await igbAlert('Não foi possível carregar os dados deste agendamento para o recibo.', { titulo: 'Erro ao carregar', tipo: 'danger' });
            return;
        }

        // Busca forma de pagamento no lançamento financeiro vinculado (se existir)
        let formaPagamento = 'PIX / A Combinar';
        try {
            const { data: fin } = await supabaseClient
                .from('financeiro')
                .select('forma_pagamento')
                .eq('agendamento_id', id)
                .eq('apagado', 'N')
                .maybeSingle();
            if (fin && fin.forma_pagamento) formaPagamento = fin.forma_pagamento;
        } catch (e) {}

        // Monta veículo (complementando com cor, ano, placa e categoria da tabela veiculos quando disponível)
        let infoVeiculo = '';
        let placaVeiculo = agen.placa_veiculo || agen.placa || '';
        let categoriaVeiculo = null;
        if (agen.veiculo) {
            let cor = agen.cor_veiculo || '';
            let ano = agen.ano_veiculo || '';

            if (agen.cliente_nome) {
                try {
                    const { data: vei } = await supabaseClient
                        .from('veiculos')
                        .select('*')
                        .eq('nome', agen.veiculo)
                        .eq('cliente_nome', agen.cliente_nome)
                        .eq('apagado', 'N')
                        .maybeSingle();
                    if (vei) {
                        if (!cor && vei.cor) cor = vei.cor;
                        if (!ano && vei.ano) ano = vei.ano;
                        if (!placaVeiculo && vei.placa) placaVeiculo = vei.placa;
                        if (vei.categoria) categoriaVeiculo = vei.categoria === 'Outros' ? 'Geral' : vei.categoria;
                    }
                } catch (e) {}
            }

            let partesVei = [agen.veiculo];
            if (cor) partesVei.push(cor);
            if (ano) partesVei.push(ano);
            infoVeiculo = partesVei.join(' | ');
        }

        if (!categoriaVeiculo) {
            categoriaVeiculo = await detectarCategoriaOrcamento(agen);
        }

        // Formata data e horário do agendamento
        let dataHoraAgendamento = '';
        if (agen.data_agendamento) {
            const dataFmt = agen.data_agendamento.split('-').reverse().join('/');
            const horaIni = agen.horario ? agen.horario.substring(0, 5) : '';
            const horaFim = agen.horario_fim ? ` até ${agen.horario_fim.substring(0, 5)}` : '';
            dataHoraAgendamento = horaIni ? `${dataFmt} às ${horaIni}${horaFim}` : dataFmt;
        }

        // Sugere endereço do cliente caso não haja Local padrão salvo
        let localSugestao = '';
        if (agen.cliente_nome) {
            try {
                const { data: cli } = await supabaseClient
                    .from('clientes')
                    .select('endereco')
                    .eq('nome', agen.cliente_nome)
                    .eq('apagado', 'N')
                    .maybeSingle();
                if (cli && cli.endereco) localSugestao = cli.endereco;
            } catch (e) {}
        }

        const isOrcamento = agen.status === 'Orçamento' || agen.status === 'Orçamento Recusado';

        if (typeof window.preencherEAbrirRecibo === 'function') {
            await window.preencherEAbrirRecibo({
                tipo: isOrcamento ? 'orcamento' : 'receber',
                titulo: isOrcamento ? 'ORÇAMENTO' : 'RECIBO DE PAGAMENTO',
                valorTotal: agen.valor_total || 0,
                cliente: agen.cliente_nome || 'Não informado',
                descricao: agen.descricao || '-',
                servicos: agen.servicos || '',
                categoriaVeiculo: categoriaVeiculo,
                formaPagamento: formaPagamento,
                veiculo: infoVeiculo,
                placa: placaVeiculo,
                agendamentoDataHora: dataHoraAgendamento,
                local: localSugestao
            });
        } else {
            await igbAlert('Módulo de recibo não carregado.', { titulo: 'Aviso', tipo: 'warning' });
        }
    } catch (e) {
        console.error("Erro ao abrir recibo do agendamento:", e);
    }
};


// ==========================================
// RENDERIZAÇÃO NA TELA
// ==========================================
async function loadAgendamentos() {
    if (!supabaseClient) return;

    const seqAtual = ++loadAgendamentosSeq;

    if (!cardsDataInicio) setarMesAtualCards(false); 
    else loadCardsAgendamentos();
    
    const dataBanco = formatarDataParaBanco(dataAtualFiltro);
    try {
        const { data, error } = await supabaseClient
            .from('agendamentos')
            .select('*')
            .eq('apagado', 'N')
            .eq('data_agendamento', dataBanco)
            .order('horario', { ascending: true });

        // Ignora respostas antigas caso o usuário tenha mudado de data rapidamente
        if (seqAtual !== loadAgendamentosSeq) return;

        if (error) {
            console.error('Erro ao carregar a lista de agendamentos:', error);
            const tbodyErr = document.getElementById('tabela-agendamentos-body');
            if (tbodyErr) {
                tbodyErr.innerHTML = `<tr><td colspan="7" class="py-12 text-center text-red-500"><div class="flex flex-col items-center justify-center gap-2"><i class="ph ph-warning-circle text-4xl"></i><p>Não foi possível carregar os agendamentos.</p><button type="button" onclick="loadAgendamentos()" class="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700">Tentar novamente</button></div></td></tr>`;
            }
            const mobErr = document.getElementById('cards-agendamentos-mobile');
            if (mobErr) {
                mobErr.innerHTML = `<div class="bg-white rounded-2xl border border-red-100 p-6 text-center text-red-500 shadow-sm space-y-2"><i class="ph ph-warning-circle text-4xl block"></i><p class="text-sm">Não foi possível carregar os agendamentos.</p><button type="button" onclick="loadAgendamentos()" class="px-4 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold hover:bg-blue-700">Tentar novamente</button></div>`;
            }
            return;
        }

        const listaSegura = Array.isArray(data) ? data : [];
        const dataAgendamentosReais = listaSegura.filter(d => d.status !== 'Orçamento' && d.status !== 'Orçamento Recusado');
        const dataOrcamentos = listaSegura.filter(d => d.status === 'Orçamento' || d.status === 'Orçamento Recusado');

        if (filtroCardAtivo && cardsDataInicio && cardsDataFim) {
            let queryPeriodo = supabaseClient
                .from('agendamentos')
                .select('*')
                .eq('apagado', 'N')
                .neq('status', 'Orçamento')
                .neq('status', 'Orçamento Recusado')
                .gte('data_agendamento', cardsDataInicio)
                .lte('data_agendamento', cardsDataFim)
                .order('data_agendamento', { ascending: true })
                .order('horario', { ascending: true });

            if (filtroCardAtivo !== 'todos') {
                queryPeriodo = queryPeriodo.eq('status', filtroCardAtivo);
            }

            const { data: dataPeriodo, error: errPeriodo } = await queryPeriodo;
            if (seqAtual !== loadAgendamentosSeq) return;

            if (!errPeriodo) {
                renderTabelaLista(Array.isArray(dataPeriodo) ? dataPeriodo : [], true);
            } else {
                console.error('Erro ao filtrar agendamentos pelo card:', errPeriodo);
            }
        } else {
            renderTabelaLista(dataAgendamentosReais, false);
        }

        renderGradeVisual(dataAgendamentosReais);

        const inputPesquisa = document.getElementById('pesquisa-agendamentos');
        if (inputPesquisa && inputPesquisa.value.trim() !== '') {
            pesquisarAgendamentos();
        }
    } catch (e) {
        if (seqAtual !== loadAgendamentosSeq) return;
        console.error('Erro inesperado ao carregar agendamentos:', e);
    }
}

function renderTabelaLista(data, mostrarData = false) {
    const tbody = document.getElementById('tabela-agendamentos-body');
    const mobileBox = document.getElementById('cards-agendamentos-mobile');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (mobileBox) mobileBox.innerHTML = '';
    
    if (!data || data.length === 0) {
        const msgVazio = mostrarData
            ? 'Nenhum agendamento encontrado para este filtro no período.'
            : 'Nenhum agendamento para esta data na tabela.';
        tbody.innerHTML = `<tr><td colspan="7" class="py-12 text-center text-gray-400"><div class="flex flex-col items-center justify-center"><i class="ph ph-calendar-blank text-4xl mb-3 text-gray-300"></i><p>${msgVazio}</p></div></td></tr>`;
        if (mobileBox) {
            mobileBox.innerHTML = `<div class="bg-white rounded-2xl border border-gray-100 p-8 text-center text-gray-400 shadow-sm"><i class="ph ph-calendar-blank text-4xl mb-2 text-gray-300 block"></i><p class="text-sm">${msgVazio}</p></div>`;
        }
        return;
    }

    let htmlRows = '';
    let htmlMobile = '';
    data.forEach(item => {
        const statusSeguro = (item.status || 'Agendado').trim();
        let badgeClass = "bg-gray-200 text-gray-700";
        if (statusSeguro === 'Finalizado') badgeClass = "bg-[#4ade80] text-green-900"; 
        else if (statusSeguro === 'Em Andamento') badgeClass = "bg-[#cceb34] text-[#6b7c10]"; 
        else if (statusSeguro === 'Cancelado') badgeClass = "bg-[#f87171] text-red-900"; 
        else if (statusSeguro === 'Agendado') badgeClass = "bg-[#eaeffc] text-[#6185eb]"; 

        let servicosHtml = '-';
        let servicosChipsMobile = '';
        if (item.servicos) {
            let listaServicos = String(item.servicos).split(',').map(s => s.trim()).filter(s => s);
            if (listaServicos.length > 0) {
                servicosHtml = '<div class="grid grid-cols-2 gap-x-2 gap-y-1 text-xs">';
                listaServicos.forEach(srv => { const srvEsc = escapeHtml(srv); servicosHtml += `<span class="truncate" title="${srvEsc}">• ${srvEsc}</span>`; });
                servicosHtml += '</div>';

                servicosChipsMobile = `<div class="flex flex-wrap gap-1.5 mt-1.5">${listaServicos.map(srv => `<span class="px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 text-[10px] font-bold">${escapeHtml(srv)}</span>`).join('')}</div>`;
            }
        }

        let dataLinhaHtml = '';
        let dataFmtMobile = '';
        if (mostrarData && item.data_agendamento) {
            const dataFmt = escapeHtml(String(item.data_agendamento).split('-').reverse().join('/'));
            dataLinhaHtml = `<span class="text-[11px] font-bold text-blue-600 block mb-0.5">${dataFmt}</span>`;
            dataFmtMobile = `<span class="text-[11px] font-bold text-blue-600 mr-1.5">${dataFmt}</span>`;
        }
        const horaIniEsc = item.horario ? escapeHtml(String(item.horario).substring(0, 5)) : '--:--';
        const horaFimEsc = item.horario_fim ? escapeHtml(String(item.horario_fim).substring(0, 5)) : '';
        let horarioFormatado = horaIniEsc;
        if (horaFimEsc) horarioFormatado += `<br><span class="text-[10px] text-gray-400 font-normal">até ${horaFimEsc}</span>`;
        let valorFormatado = formatarNumeroParaMoeda(parseFloat(item.valor_total || 0)) || 'R$ 0,00';
        const itemIdJs = escapeJsAttr(item.id);

        htmlRows += `
            <tr class="border-b border-gray-100 bg-white hover:bg-gray-50 transition-colors">
                <td class="py-4 px-4 w-32">${dataLinhaHtml}<span class="font-bold text-gray-900 block text-sm">${horarioFormatado}</span></td>
                <td class="py-4 px-4"><span class="font-bold text-gray-900 block">${escapeHtml(item.cliente_nome || '-')}</span><span class="text-xs text-gray-500 block">${escapeHtml(item.veiculo || '-')}</span></td>
                <td class="py-4 px-4 font-bold text-gray-800">${escapeHtml(item.descricao || '-')}</td>
                <td class="py-4 px-4 w-64">${servicosHtml}</td>
                <td class="py-4 px-4 font-bold text-gray-900 w-32">${valorFormatado}</td>
                <td class="py-4 px-4 w-32 text-center"><span class="px-3 py-1.5 rounded uppercase text-[10px] font-bold tracking-wider ${badgeClass}">${escapeHtml(statusSeguro.toUpperCase())}</span></td>
                <td class="py-4 px-4 w-32 text-center whitespace-nowrap">
                    <button onclick="abrirReciboAgendamento('${itemIdJs}')" class="text-gray-400 hover:text-purple-600 mx-1 transition-colors" title="Gerar Recibo"><i class="ph ph-receipt text-xl"></i></button>
                    <button onclick="editarAgendamento('${itemIdJs}')" class="text-gray-400 hover:text-blue-600 mx-1 transition-colors" title="Editar"><i class="ph ph-pencil-simple text-xl"></i></button>
                    <button onclick="deletarAgendamento('${itemIdJs}')" class="text-gray-400 hover:text-red-600 mx-1 transition-colors" title="Apagar"><i class="ph ph-trash text-xl"></i></button>
                </td>
            </tr>
        `;

        htmlMobile += `
            <div class="mobile-list-card bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                    <div class="flex items-center gap-1.5 text-sm font-bold text-gray-900">
                        <i class="ph ph-clock text-blue-500 text-base"></i>
                        ${dataFmtMobile}
                        <span>${horaIniEsc}${horaFimEsc ? ` – ${horaFimEsc}` : ''}</span>
                    </div>
                    <span class="px-2.5 py-1 rounded-lg uppercase text-[10px] font-bold tracking-wider shrink-0 ${badgeClass}">${escapeHtml(statusSeguro.toUpperCase())}</span>
                </div>

                <div>
                    <h4 class="font-bold text-gray-900 text-sm">${escapeHtml(item.cliente_nome || '-')}</h4>
                    <p class="text-xs text-gray-500 mt-0.5"><i class="ph ph-car text-gray-400"></i> ${escapeHtml(item.veiculo || 'Sem veículo')}</p>
                </div>

                <div class="pt-2 border-t border-gray-100">
                    <p class="text-xs font-bold text-gray-800">${escapeHtml(item.descricao || '-')}</p>
                    ${servicosChipsMobile}
                </div>

                <div class="flex items-center justify-between gap-2 pt-2.5 border-t border-gray-100">
                    <span class="text-base font-bold text-gray-900">${valorFormatado}</span>
                    <div class="flex items-center gap-1.5">
                        <button type="button" onclick="abrirReciboAgendamento('${itemIdJs}')" class="py-1.5 px-2.5 rounded-xl bg-purple-50 text-purple-600 hover:bg-purple-100 text-xs font-bold flex items-center gap-1 transition-colors" title="Gerar Recibo">
                            <i class="ph ph-receipt text-base"></i> Recibo
                        </button>
                        <button type="button" onclick="editarAgendamento('${itemIdJs}')" class="py-1.5 px-3 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 text-xs font-bold flex items-center gap-1 transition-colors">
                            <i class="ph ph-pencil-simple text-base"></i> Editar
                        </button>
                        <button type="button" onclick="deletarAgendamento('${itemIdJs}')" class="py-1.5 px-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-bold flex items-center justify-center transition-colors" title="Apagar">
                            <i class="ph ph-trash text-base"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
    });
    tbody.innerHTML = htmlRows;
    if (mobileBox) mobileBox.innerHTML = htmlMobile;
}

function renderTabelaOrcamentos(data, filtradoPeriodo = false) {
    const tbody = document.getElementById('tabela-orcamentos-body');
    const mobileBox = document.getElementById('cards-orcamentos-mobile');
    if (!tbody) return;
    tbody.innerHTML = '';
    if (mobileBox) mobileBox.innerHTML = '';
    
    if (!data || data.length === 0) {
        const msgVazio = filtradoPeriodo
            ? 'Nenhum orçamento encontrado para este filtro no período.'
            : 'Nenhum orçamento cadastrado para esta data.';
        tbody.innerHTML = `<tr><td colspan="7" class="py-12 text-center text-gray-400"><div class="flex flex-col items-center justify-center"><i class="ph ph-clipboard-text text-4xl mb-3 text-gray-300"></i><p>${msgVazio}</p></div></td></tr>`;
        if (mobileBox) {
            mobileBox.innerHTML = `<div class="bg-white rounded-2xl border border-gray-100 p-8 text-center text-gray-400 shadow-sm"><i class="ph ph-clipboard-text text-4xl mb-2 text-gray-300 block"></i><p class="text-sm">${msgVazio}</p></div>`;
        }
        return;
    }

    let htmlRows = '';
    let htmlMobile = '';
    data.forEach(item => {
        const statusSeguro = (item.status || 'Orçamento').trim();
        let badgeClass = "bg-[#f3e8ff] text-purple-900 border border-purple-200";
        let labelStatusOrc = statusSeguro.toUpperCase();
        if (statusSeguro === 'Orçamento Recusado') {
            badgeClass = "bg-[#faeaea] text-[#b95756] border border-red-200";
            labelStatusOrc = 'NÃO APROVADO';
        } else if (statusSeguro !== 'Orçamento') {
            badgeClass = "bg-[#ebf8ee] text-green-800 border border-green-200";
            labelStatusOrc = `VIROU AGENDA • ${statusSeguro.toUpperCase()}`;
        }
        let servicosHtml = '-';
        let servicosChipsMobile = '';
        if (item.servicos) {
            let listaServicos = String(item.servicos).split(',').map(s => s.trim()).filter(s => s);
            if (listaServicos.length > 0) {
                servicosHtml = '<div class="grid grid-cols-2 gap-x-2 gap-y-1 text-xs">';
                listaServicos.forEach(srv => { const srvEsc = escapeHtml(srv); servicosHtml += `<span class="truncate" title="${srvEsc}">• ${srvEsc}</span>`; });
                servicosHtml += '</div>';

                servicosChipsMobile = `<div class="flex flex-wrap gap-1.5 mt-1.5">${listaServicos.map(srv => `<span class="px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 text-[10px] font-bold">${escapeHtml(srv)}</span>`).join('')}</div>`;
            }
        }

        let dataFormatada = item.data_agendamento ? escapeHtml(String(item.data_agendamento).split('-').reverse().join('/')) : '-';
        
        let subNome = "";
        if(item.telefone_cliente && item.telefone_cliente !== '-') subNome += `${item.telefone_cliente} `;
        if(item.cor_veiculo) subNome += `| ${item.cor_veiculo} `;
        if(item.ano_veiculo) subNome += `| ${item.ano_veiculo}`;

        let valorFormatado = formatarNumeroParaMoeda(parseFloat(item.valor_total || 0)) || 'R$ 0,00';
        const orcIdJs = escapeJsAttr(item.id);

        htmlRows += `
            <tr class="border-b border-gray-100 bg-white hover:bg-gray-50 transition-colors">
                <td class="py-4 px-4 w-32"><span class="font-bold text-gray-900 block text-sm">${dataFormatada}</span></td>
                <td class="py-4 px-4"><span class="font-bold text-gray-900 block">${escapeHtml(item.cliente_nome || '-')}</span><span class="text-[10px] text-gray-500 block">${escapeHtml(item.veiculo || '-')} ${escapeHtml(subNome)}</span></td>
                <td class="py-4 px-4 font-bold text-gray-800">${escapeHtml(item.descricao || '-')}</td>
                <td class="py-4 px-4 w-64">${servicosHtml}</td>
                <td class="py-4 px-4 font-bold text-gray-900 w-32">${valorFormatado}</td>
                <td class="py-4 px-4 w-40 text-center"><span class="px-2.5 py-1.5 rounded uppercase text-[10px] font-bold tracking-wider shadow-sm whitespace-nowrap ${badgeClass}">${escapeHtml(labelStatusOrc)}</span></td>
                <td class="py-4 px-4 w-32 text-center whitespace-nowrap">
                    <button onclick="abrirReciboAgendamento('${orcIdJs}')" class="text-gray-400 hover:text-green-600 mx-1 transition-colors" title="Imprimir Recibo/Orçamento"><i class="ph ph-receipt text-xl"></i></button>
                    <button onclick="editarAgendamento('${orcIdJs}')" class="text-gray-400 hover:text-purple-600 mx-1 transition-colors" title="Editar/Aprovar"><i class="ph ph-pencil-simple text-xl"></i></button>
                    <button onclick="deletarAgendamento('${orcIdJs}')" class="text-gray-400 hover:text-red-600 mx-1 transition-colors" title="Apagar"><i class="ph ph-trash text-xl"></i></button>
                </td>
            </tr>
        `;

        htmlMobile += `
            <div class="mobile-list-card bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-2.5">
                <div class="flex items-center justify-between gap-2">
                    <span class="text-xs font-bold text-gray-700 flex items-center gap-1"><i class="ph ph-calendar-blank text-purple-600 text-base"></i> ${dataFormatada}</span>
                    <span class="px-2.5 py-1 rounded-lg uppercase text-[10px] font-bold tracking-wider shrink-0 ${badgeClass}">${escapeHtml(labelStatusOrc)}</span>
                </div>

                <div>
                    <h4 class="font-bold text-gray-900 text-sm">${escapeHtml(item.cliente_nome || '-')}</h4>
                    <p class="text-xs text-gray-500 mt-0.5"><i class="ph ph-car text-gray-400"></i> ${escapeHtml(item.veiculo || '-')} ${escapeHtml(subNome)}</p>
                </div>

                <div class="pt-2 border-t border-gray-100">
                    <p class="text-xs font-bold text-gray-800">${escapeHtml(item.descricao || '-')}</p>
                    ${servicosChipsMobile}
                </div>

                <div class="flex items-center justify-between gap-2 pt-2.5 border-t border-gray-100">
                    <span class="text-base font-bold text-purple-700">${valorFormatado}</span>
                    <div class="flex items-center gap-1.5">
                        <button type="button" onclick="abrirReciboAgendamento('${orcIdJs}')" class="py-1.5 px-2.5 rounded-xl bg-green-100 text-green-700 hover:bg-green-200 text-xs font-bold flex items-center gap-1 transition-colors" title="Imprimir Recibo">
                            <i class="ph ph-receipt text-base"></i> Recibo
                        </button>
                        <button type="button" onclick="editarAgendamento('${orcIdJs}')" class="py-1.5 px-3 rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-bold flex items-center gap-1 transition-colors">
                            <i class="ph ph-pencil-simple text-base"></i> Editar
                        </button>
                        <button type="button" onclick="deletarAgendamento('${orcIdJs}')" class="py-1.5 px-2.5 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-bold flex items-center justify-center transition-colors" title="Apagar">
                            <i class="ph ph-trash text-base"></i>
                        </button>
                    </div>
                </div>
            </div>
        `;
    });
    tbody.innerHTML = htmlRows;
    if (mobileBox) mobileBox.innerHTML = htmlMobile;
}

function normalizarHoraHHMM(horaStr) {
    if (!horaStr) return null;
    const partes = String(horaStr).trim().split(':');
    const h = parseInt(partes[0], 10);
    const m = parseInt(partes[1], 10);
    if (isNaN(h) || isNaN(m)) return null;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function horarioParaMinutos(horaStr) {
    const norm = normalizarHoraHHMM(horaStr);
    if (!norm) return null;
    const [h, m] = norm.split(':').map(Number);
    return h * 60 + m;
}

function renderGradeVisual(data) {
    const contGrade = document.getElementById('container-agen-grade');
    if (!contGrade) return;

    // Agendamentos cancelados não devem ocupar horários na grade visual
    const dadosAtivos = data.filter(a => a.status !== 'Cancelado');

    let horariosBase = [];
    for (let h = 6; h <= 19; h++) {
        let hStr = String(h).padStart(2, '0');
        horariosBase.push(`${hStr}:00`);
        if (h < 19) horariosBase.push(`${hStr}:30`);
    }
    
    dadosAtivos.forEach(item => {
        let hInicio = normalizarHoraHHMM(item.horario);
        if (hInicio && !horariosBase.includes(hInicio)) horariosBase.push(hInicio);
        if (item.horario_fim) {
            let hFim = normalizarHoraHHMM(item.horario_fim);
            if (hFim && !horariosBase.includes(hFim)) horariosBase.push(hFim);
        }
    });
    horariosBase = [...new Set(horariosBase)].sort(); 

    let gradeHtml = `
    <div class="bg-white rounded-[24px] p-5 md:p-6 shadow-sm border border-gray-100 w-full mb-4">
        <div id="grade-agendamentos-body" class="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 xl:grid-cols-9 gap-3 mb-6">
    `;

    horariosBase.forEach(hora => {
        const horaMin = horarioParaMinutos(hora);
        let agendamentosNesteHorario = dadosAtivos.filter(a => {
            const inicioMin = horarioParaMinutos(a.horario);
            const fimMin = horarioParaMinutos(a.horario_fim);
            if (inicioMin === null) return false;
            if (fimMin !== null && fimMin >= inicioMin) {
                return horaMin >= inicioMin && horaMin <= fimMin;
            }
            return horaMin === inicioMin;
        });

        if (agendamentosNesteHorario.length === 1) {
            let agen = agendamentosNesteHorario[0]; 
            let nomeStatus = agen.status === 'Finalizado' ? 'Concluído' : (agen.status === 'Em Andamento' ? 'Em Andamento' : 'Agendado');
            let textoBusca = escapeHtml(`${hora} ${nomeStatus} ${agen.status || ''} ${agen.cliente_nome || ''} ${agen.veiculo || ''} ${agen.descricao || ''} ${agen.servicos || ''}`.toLowerCase());
            
            gradeHtml += `
                <div data-search="${textoBusca}" onclick="editarAgendamento('${escapeJsAttr(agen.id)}')" class="grade-slot-card bg-[#f5f5f5] border border-gray-200 rounded-[12px] flex flex-col items-center justify-center min-h-[75px] w-full px-2 py-1.5 cursor-pointer hover:bg-gray-200 hover:border-gray-300 transition-colors shadow-sm overflow-hidden" title="${escapeHtml((agen.cliente_nome || '') + ' - ' + (agen.descricao || ''))}">
                    <span class="text-gray-400 font-bold text-[18px] leading-none mb-1">${hora}</span>
                    <span class="text-gray-800 text-[10px] font-bold uppercase tracking-wider mb-0.5">${nomeStatus}</span>
                    <span class="text-gray-600 text-[10px] font-medium truncate w-full text-center leading-tight">${escapeHtml(agen.cliente_nome || '-')}</span>
                </div>
            `;
        } else if (agendamentosNesteHorario.length > 1) {
            agendamentosNesteHorario.sort((a,b) => (a.horario || '').localeCompare(b.horario || ''));
            let textoBusca = `${hora} ` + agendamentosNesteHorario.map(a => `${a.status || ''} ${a.status === 'Finalizado' ? 'Concluído' : ''} ${a.cliente_nome || ''} ${a.veiculo || ''} ${a.descricao || ''} ${a.servicos || ''}`).join(' ');
            textoBusca = escapeHtml(textoBusca.toLowerCase());
            gradeHtml += `<div data-search="${textoBusca}" class="grade-slot-card bg-[#f5f5f5] border border-gray-200 rounded-[12px] flex flex-col items-center justify-start min-h-[75px] w-full p-1.5 shadow-sm gap-1"><span class="text-gray-400 font-bold text-[12px] leading-none mb-0.5">${hora}</span>`;
            agendamentosNesteHorario.forEach(agen => {
                let nomeStatus = agen.status === 'Finalizado' ? 'Concluído' : (agen.status === 'Em Andamento' ? 'Em Andamento' : 'Agendado');
                gradeHtml += `
                    <div onclick="editarAgendamento('${escapeJsAttr(agen.id)}')" class="w-full bg-white border border-gray-200 rounded-md p-1 flex flex-col items-center cursor-pointer hover:border-gray-400 transition-colors shrink-0" title="${escapeHtml((agen.cliente_nome || '') + ' - Início: ' + ((agen.horario || '--:--').substring(0,5)))}">
                        <span class="text-gray-800 text-[8px] font-bold uppercase tracking-wider leading-none mb-0.5">${nomeStatus}</span>
                        <span class="text-gray-600 text-[9px] font-medium truncate w-full text-center leading-none">${escapeHtml(agen.cliente_nome || '-')}</span>
                    </div>
                `;
            });
            gradeHtml += `</div>`;
        } else {
            gradeHtml += `
                <div data-search="${hora} livre" onclick="abrirModalAgendamentoHorario('${hora}')" class="grade-slot-card bg-white border-[1.5px] border-[#a1c4fd] rounded-[12px] flex flex-col items-center justify-center min-h-[75px] w-full p-2 cursor-pointer hover:bg-[#f2f6ff] hover:border-blue-400 transition-colors shadow-sm">
                    <span class="text-[#3366ff] font-bold text-[18px] leading-none">${hora}</span>
                </div>
            `;
        }
    });

    gradeHtml += `</div></div>`;
    contGrade.innerHTML = gradeHtml;
}

function pesquisarAgendamentos() {
    let input = document.getElementById("pesquisa-agendamentos").value.toLowerCase().trim();
    
    let trLista = document.getElementById("tabela-agendamentos").getElementsByTagName("tr");
    for (let i = 1; i < trLista.length; i++) {
        if (trLista[i].getElementsByTagName("td").length > 1) { 
            if ((trLista[i].textContent || trLista[i].innerText).toLowerCase().indexOf(input) > -1) trLista[i].style.display = "";
            else trLista[i].style.display = "none";
        }
    }

    document.querySelectorAll('#cards-agendamentos-mobile .mobile-list-card').forEach(card => {
        const txt = (card.textContent || card.innerText || '').toLowerCase();
        card.style.display = (!input || txt.indexOf(input) > -1) ? '' : 'none';
    });

    let gradeContainer = document.getElementById("grade-agendamentos-body");
    if (gradeContainer) {
        let cards = gradeContainer.querySelectorAll(".grade-slot-card");
        cards.forEach(card => {
            const textoCard = card.getAttribute("data-search") || (card.textContent || card.innerText || "").toLowerCase();
            card.style.display = (!input || textoCard.indexOf(input) > -1) ? "" : "none";
        });
    }
}

function pesquisarOrcamentos() {
    let input = (document.getElementById("pesquisa-orcamentos")?.value || "").toLowerCase().trim();
    const tabelaOrc = document.getElementById("tabela-orcamentos");
    if (tabelaOrc) {
        let trOrca = tabelaOrc.getElementsByTagName("tr");
        for (let i = 1; i < trOrca.length; i++) {
            if (trOrca[i].getElementsByTagName("td").length > 1) {
                if ((trOrca[i].textContent || trOrca[i].innerText).toLowerCase().indexOf(input) > -1) trOrca[i].style.display = "";
                else trOrca[i].style.display = "none";
            }
        }
    }
    document.querySelectorAll('#cards-orcamentos-mobile .mobile-list-card').forEach(card => {
        const txt = (card.textContent || card.innerText || '').toLowerCase();
        card.style.display = (!input || txt.indexOf(input) > -1) ? '' : 'none';
    });
}
