// ==========================================
// VARIÁVEIS GLOBAIS DE ESTADO
// ==========================================
let clienteEmEdicaoId = null;
let financeiroEmEdicaoId = null;
let financeiroEmEdicaoGrupoId = null; 
let agendamentoEmEdicaoId = null; 
let servicoEmEdicaoId = null; 
let veiculoEmEdicaoId = null; // Novo estado para Veículos
let tipoFinanceiroAtual = 'receber'; 
let modalActionContext = 'novo'; 

// ==========================================
// UTILITÁRIOS GLOBAIS
// ==========================================
function escapeHtml(valor) {
    if (valor === null || valor === undefined) return '';
    return String(valor)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function escapeJsAttr(valor) {
    if (valor === null || valor === undefined) return '';
    return String(valor)
        .replace(/\\/g, '\\\\')
        .replace(/'/g, "\\'")
        .replace(/\r/g, '\\r')
        .replace(/\n/g, '\\n')
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function gerarIdGrupo() {
    if (window.crypto && window.crypto.randomUUID) {
        return window.crypto.randomUUID();
    }
    return Math.random().toString(36).substring(2, 15) + Date.now().toString(36);
}

function desformatarMoeda(vf) { return vf ? parseFloat(vf.replace(/\D/g, "")) / 100 : 0; }

function formatarNumeroParaMoeda(n) {
    if (n == null || isNaN(n)) return "";
    return "R$ " + parseFloat(n).toFixed(2).replace(".", ",").replace(/(\d)(?=(\d{3})+(?!\d))/g, "$1.");
}

function aplicarMascaraMoeda(e) {
    let value = e.target.value.replace(/\D/g, "");
    if (value === "") { e.target.value = ""; return; }
    value = (value / 100).toFixed(2).replace(".", ",");
    value = value.replace(/(\d)(?=(\d{3})+(?!\d))/g, "$1.");
    e.target.value = "R$ " + value;
}

function verificarStatusAutomatico() {
    const inputValorTotal = document.getElementById('fin-valor-total');
    const inputValorPago = document.getElementById('fin-valor-pago');
    const selectStatus = document.getElementById('fin-status');
    
    if(!inputValorTotal || !inputValorPago || !selectStatus) return;

    let vTotal = desformatarMoeda(inputValorTotal.value);
    let vPago = desformatarMoeda(inputValorPago.value);
    
    if (vPago >= vTotal && vTotal > 0) {
        selectStatus.value = 'Pago';
    } else if (vPago < vTotal) {
        selectStatus.value = 'Pendente';
    }
}

// ==========================================
// NAVEGAÇÃO MOBILE (DRAWER + BOTTOM NAV)
// ==========================================
window.abrirMenuMobile = function() {
    const aside = document.getElementById('sidebar-menu');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (aside) aside.classList.remove('-translate-x-full');
    if (backdrop) backdrop.classList.remove('hidden');
};

window.fecharMenuMobile = function() {
    const aside = document.getElementById('sidebar-menu');
    const backdrop = document.getElementById('sidebar-backdrop');
    if (aside) aside.classList.add('-translate-x-full');
    if (backdrop) backdrop.classList.add('hidden');
};

function atualizarBottomNavMobile(viewId) {
    const mapa = {
        inicio: 'mnav-inicio',
        agendamentos: 'mnav-agendamentos',
        clientes: 'mnav-clientes',
        financeiro: 'mnav-financeiro'
    };
    const ativoId = mapa[viewId] || 'mnav-mais';
    document.querySelectorAll('#mobile-bottom-nav .mobile-nav-item').forEach(btn => {
        if (btn.id === ativoId) {
            btn.classList.add('mobile-nav-active', 'text-blue-600');
            btn.classList.remove('text-gray-500');
        } else {
            btn.classList.remove('mobile-nav-active', 'text-blue-600');
            btn.classList.add('text-gray-500');
        }
    });
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') fecharMenuMobile();
});

// ==========================================
// NAVEGAÇÃO E MODAIS
// ==========================================
function switchTab(viewId, title, elementoClicado = null) {
    fecharMenuMobile();
    atualizarBottomNavMobile(viewId);

    const viewInicio = document.getElementById('view-inicio');
    if (viewInicio) viewInicio.classList.add('hidden');
    document.getElementById('view-clientes').classList.add('hidden');
    document.getElementById('view-financeiro').classList.add('hidden');
    document.getElementById('view-agendamentos').classList.add('hidden');
    document.getElementById('view-servicos').classList.add('hidden');
    document.getElementById('view-veiculos').classList.add('hidden');
    document.getElementById('view-construcao').classList.add('hidden');
    
    document.getElementById('page-title').innerText = title;

    document.querySelectorAll('nav a').forEach(a => {
        a.classList.remove('bg-gray-800', 'text-white', 'border-l-4', 'border-white', 'rounded-r-lg');
        a.classList.add('text-gray-400');
    });

    let navItem = elementoClicado || window.event?.currentTarget;

    if (viewId === 'inicio') {
        if (viewInicio) viewInicio.classList.remove('hidden');
        const navInicio = document.getElementById('nav-inicio');
        if (navInicio) navInicio.classList.add('bg-gray-800', 'text-white', 'border-l-4', 'border-white', 'rounded-r-lg');
        if (typeof supabaseClient !== 'undefined' && supabaseClient && typeof loadInicio === 'function') loadInicio();
    }
    else if(viewId === 'clientes') {
        document.getElementById('view-clientes').classList.remove('hidden');
        document.getElementById('nav-clientes').classList.add('bg-gray-800', 'text-white', 'border-l-4', 'border-white', 'rounded-r-lg');
        if (typeof supabaseClient !== 'undefined' && supabaseClient) loadClientes();
    } 
    else if (viewId === 'financeiro') {
        document.getElementById('view-financeiro').classList.remove('hidden');
        document.getElementById('nav-financeiro').classList.add('bg-gray-800', 'text-white', 'border-l-4', 'border-white', 'rounded-r-lg');
        if (typeof supabaseClient !== 'undefined' && supabaseClient) loadFinanceiro();
    }
    else if (viewId === 'agendamentos') {
        document.getElementById('view-agendamentos').classList.remove('hidden');
        document.getElementById('nav-agendamentos').classList.add('bg-gray-800', 'text-white', 'border-l-4', 'border-white', 'rounded-r-lg');
        if (typeof supabaseClient !== 'undefined' && supabaseClient) initAgendamentos();
    }
    else if (viewId === 'servicos') {
        document.getElementById('view-servicos').classList.remove('hidden');
        document.getElementById('nav-servicos').classList.add('bg-gray-800', 'text-white', 'border-l-4', 'border-white', 'rounded-r-lg');
        if (typeof supabaseClient !== 'undefined' && supabaseClient) loadServicos();
    }
    else if (viewId === 'veiculos') {
        document.getElementById('view-veiculos').classList.remove('hidden');
        document.getElementById('nav-veiculos').classList.add('bg-gray-800', 'text-white', 'border-l-4', 'border-white', 'rounded-r-lg');
        if (typeof supabaseClient !== 'undefined' && supabaseClient) loadVeiculos();
    }
    else {
        document.getElementById('view-construcao').classList.remove('hidden');
        if (navItem && navItem.classList) {
            navItem.classList.add('bg-gray-800', 'text-white', 'border-l-4', 'border-white', 'rounded-r-lg');
        }
    }
}

function openModal(modalId) {
    document.getElementById(modalId).classList.remove('hidden');
    
    if (modalId === 'modal-financeiro') {
        const tituloModal = document.getElementById('titulo-modal-financeiro');
        if (modalActionContext === 'novo') {
            document.getElementById('fin-tipo-hidden').value = tipoFinanceiroAtual;
            const isPagar = tipoFinanceiroAtual === 'pagar';
            const tipoNome = isPagar ? 'Pagamento' : 'Recebimento';
            const icone = isPagar 
                ? '<i class="ph ph-minus-circle text-2xl text-red-500"></i>' 
                : '<i class="ph ph-plus-circle text-2xl text-green-500"></i>';
                
            tituloModal.innerHTML = `${icone} Novo ${tipoNome}`;

            const chkParcelas = document.getElementById('fin-tem-parcelas');
            const inputParcelas = document.getElementById('fin-parcelas');
            const inputIntervalo = document.getElementById('fin-intervalo');
            
            document.getElementById('fin-label-vencimento').innerText = 'Vencimento (1ª Parcela) *';
            document.getElementById('fin-div-parcelamento').classList.remove('hidden');
            
            const descInput = document.getElementById('fin-descricao');
            descInput.disabled = false;
            descInput.classList.remove('bg-gray-100', 'text-gray-400');
            
            chkParcelas.checked = false;
            chkParcelas.disabled = false;
            
            inputParcelas.disabled = true;
            inputParcelas.value = 1;
            inputParcelas.classList.add('bg-gray-100', 'text-gray-400');
            inputParcelas.classList.remove('bg-white');

            inputIntervalo.disabled = true;
            inputIntervalo.value = 30;
            inputIntervalo.classList.add('bg-gray-100', 'text-gray-400');
            inputIntervalo.classList.remove('bg-white');
            
            document.getElementById('fin-status').value = 'Pendente';
            
            document.getElementById('fin-valor-total').disabled = false;
            document.getElementById('fin-valor-pago').disabled = false;
            document.getElementById('fin-vencimento').disabled = false;
            document.getElementById('fin-status').disabled = false;
            
            document.getElementById('fin-lista-parcelas').classList.add('hidden');
        }
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.add('hidden');
    
    if (modalId === 'modal-cliente') {
        const formCli = document.getElementById('form-cliente');
        if (formCli) formCli.reset();
        clienteEmEdicaoId = null;
        if (typeof idEditCliente !== 'undefined') idEditCliente = null;
        if (typeof nomeEditClienteAntigo !== 'undefined') nomeEditClienteAntigo = "";
    }
    
    if (modalId === 'modal-veiculo') {
        const formVei = document.getElementById('form-veiculo');
        if (formVei) formVei.reset();
        veiculoEmEdicaoId = null;
        if (typeof idEditVeiculo !== 'undefined') idEditVeiculo = null;
    }
    
    if (modalId === 'modal-financeiro') {
        const formFin = document.getElementById('form-financeiro');
        if (formFin) formFin.reset();
        financeiroEmEdicaoId = null;
        financeiroEmEdicaoGrupoId = null;
        modalActionContext = 'novo';
        if (typeof baixarAoSalvarFinanceiro !== 'undefined') baixarAoSalvarFinanceiro = false;
        
        const descInput = document.getElementById('fin-descricao');
        if (descInput) {
            descInput.disabled = false;
            descInput.classList.remove('bg-gray-100', 'text-gray-400');
        }

        document.getElementById('fin-valor-total').disabled = false;
        document.getElementById('fin-valor-pago').disabled = false;
        document.getElementById('fin-vencimento').disabled = false;
        document.getElementById('fin-status').disabled = false;

        const chkParcelas = document.getElementById('fin-tem-parcelas');
        const inputParcelas = document.getElementById('fin-parcelas');
        const inputIntervalo = document.getElementById('fin-intervalo');
        const divParcelamento = document.getElementById('fin-div-parcelamento');
        if (divParcelamento) divParcelamento.classList.remove('hidden');
        if (chkParcelas) {
            chkParcelas.checked = false;
            chkParcelas.disabled = false;
        }
        if (inputParcelas) {
            inputParcelas.disabled = true;
            inputParcelas.value = 1;
            inputParcelas.classList.add('bg-gray-100', 'text-gray-400');
            inputParcelas.classList.remove('bg-white');
        }
        if (inputIntervalo) {
            inputIntervalo.disabled = true;
            inputIntervalo.value = 30;
            inputIntervalo.classList.add('bg-gray-100', 'text-gray-400');
            inputIntervalo.classList.remove('bg-white');
        }

        const listaParcelas = document.getElementById('fin-lista-parcelas');
        if (listaParcelas) {
            listaParcelas.classList.add('hidden');
            listaParcelas.innerHTML = '';
        }

        const contServicos = document.getElementById('fin-servicos-container');
        const listaServicos = document.getElementById('fin-lista-servicos');
        const selCatServ = document.getElementById('fin-servicos-categoria');
        const resumoServ = document.getElementById('fin-servicos-selecionados-resumo');
        if (contServicos) contServicos.classList.add('hidden');
        if (selCatServ) selCatServ.value = '';
        if (resumoServ) {
            resumoServ.classList.add('hidden');
            resumoServ.innerHTML = '';
        }
        if (listaServicos) {
            listaServicos.innerHTML = '<span class="text-xs text-gray-400">Selecione uma categoria acima para incluir serviços neste lançamento.</span>';
        }
        if (typeof finServicosSelecionados !== 'undefined') finServicosSelecionados = [];

        const btnBaixar = document.getElementById('btn-baixar-fin');
        if (btnBaixar) btnBaixar.classList.add('hidden');
    }
}

// ==========================================
// INICIALIZAÇÃO EVENTOS GLOBAIS
// ==========================================
document.addEventListener('DOMContentLoaded', () => {
    const aplicarMascaraTelefone = function (e) {
        if (typeof mascaraTelefone === 'function') {
            mascaraTelefone(e.target);
            return;
        }
        let x = e.target.value.replace(/\D/g, '').match(/(\d{0,2})(\d{0,5})(\d{0,4})/);
        e.target.value = !x[2] ? x[1] : '(' + x[1] + ') ' + x[2] + (x[3] ? '-' + x[3] : '');
    };

    const cliTelefone = document.getElementById('cli-telefone');
    if (cliTelefone && !cliTelefone.getAttribute('oninput')) cliTelefone.addEventListener('input', aplicarMascaraTelefone);
    
    const veiTelefone = document.getElementById('vei-cliente-telefone');
    if (veiTelefone) veiTelefone.addEventListener('input', aplicarMascaraTelefone);

    const orcTelefone = document.getElementById('orc-telefone');
    if (orcTelefone) orcTelefone.addEventListener('input', aplicarMascaraTelefone);

    const inputValorTotal = document.getElementById('fin-valor-total');
    const inputValorPago = document.getElementById('fin-valor-pago');
    const selectStatus = document.getElementById('fin-status');

    if(inputValorTotal) inputValorTotal.addEventListener('input', function(e) { aplicarMascaraMoeda(e); verificarStatusAutomatico(); });
    if(inputValorPago) inputValorPago.addEventListener('input', function(e) { aplicarMascaraMoeda(e); verificarStatusAutomatico(); });
    if(selectStatus) {
        selectStatus.addEventListener('change', function(e) {
            if (e.target.value === 'Pago') {
                let vTotal = desformatarMoeda(inputValorTotal.value);
                let vPago = desformatarMoeda(inputValorPago.value);
                if (vPago < vTotal) inputValorPago.value = inputValorTotal.value; 
            } else if (e.target.value === 'Pendente') {
                let vTotal = desformatarMoeda(inputValorTotal.value);
                let vPago = desformatarMoeda(inputValorPago.value);
                if (vPago >= vTotal && vTotal > 0) inputValorPago.value = ""; 
            }
        });
    }
    
    const inputValorAgendamento = document.getElementById('agen-valor');
    if(inputValorAgendamento) inputValorAgendamento.addEventListener('input', aplicarMascaraMoeda);

    const inputValorOrcamento = document.getElementById('orc-valor');
    if(inputValorOrcamento) inputValorOrcamento.addEventListener('input', aplicarMascaraMoeda);

    const inputValorServico = document.getElementById('srv-preco');
    if(inputValorServico) inputValorServico.addEventListener('input', aplicarMascaraMoeda);

    inicializarTema();
});

// ==========================================
// TEMA GLOBAL (MODO CLARO / ESCURO GRAFITE)
// ==========================================
const THEME_STORAGE_KEY = 'igb_theme';

function atualizarBotaoTemaUI(isDark) {
    const icon = document.getElementById('theme-toggle-icon');
    const label = document.getElementById('theme-toggle-label');
    const btn = document.getElementById('btn-toggle-theme');

    if (icon) {
        icon.className = isDark ? 'ph ph-sun text-lg text-yellow-400' : 'ph ph-moon text-lg text-gray-700';
    }
    if (label) {
        label.innerText = isDark ? 'Claro' : 'Escuro';
    }
    if (btn) {
        btn.title = isDark ? 'Alternar para Modo Claro' : 'Alternar para Modo Escuro';
        btn.setAttribute('aria-pressed', String(isDark));
    }
}

window.aplicarTema = function(tema) {
    const isDark = tema === 'dark';
    document.documentElement.classList.toggle('dark', isDark);

    try {
        localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch (e) {}

    atualizarBotaoTemaUI(isDark);
};

window.toggleTema = function() {
    const isCurrentlyDark = document.documentElement.classList.contains('dark');
    window.aplicarTema(isCurrentlyDark ? 'light' : 'dark');
};

function inicializarTema() {
    let temaSalvo = 'light';
    try {
        temaSalvo = localStorage.getItem(THEME_STORAGE_KEY) || 'light';
    } catch (e) {}

    const isDark = temaSalvo === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    atualizarBotaoTemaUI(isDark);
}
