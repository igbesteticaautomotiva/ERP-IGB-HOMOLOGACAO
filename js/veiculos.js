// ==========================================
// MÓDULO VEÍCULOS
// ==========================================
var idEditVeiculo = null;

document.addEventListener('DOMContentLoaded', () => {
    if (typeof supabaseClient !== 'undefined') {
        loadVeiculos();
    }
});

async function loadVeiculos() {
    if (!supabaseClient) return;

    const [{ data, error }, { data: finalizados }] = await Promise.all([
        supabaseClient
            .from('veiculos')
            .select('*')
            .eq('apagado', 'N')
            .order('nome'),
        supabaseClient
            .from('agendamentos')
            .select('cliente_nome, veiculo, servicos, descricao, data_agendamento, horario')
            .eq('apagado', 'N')
            .eq('status', 'Finalizado')
            .order('data_agendamento', { ascending: false })
            .order('horario', { ascending: false })
    ]);

    if (error) {
        console.error('Erro ao carregar veículos:', error);
        return;
    }

    const ultimoPorVeiculo = {};
    if (finalizados) {
        finalizados.forEach(ag => {
            if (ag.cliente_nome && ag.veiculo) {
                const chave = `${ag.cliente_nome}|||${ag.veiculo}`;
                if (!ultimoPorVeiculo[chave]) {
                    ultimoPorVeiculo[chave] = ag;
                }
            }
        });
    }

    const tbody = document.getElementById('tabela-veiculos-body');
    const mobileBox = document.getElementById('cards-veiculos-mobile');
    if (!tbody) return;
    
    tbody.innerHTML = '';
    if (mobileBox) mobileBox.innerHTML = '';

    if (data.length === 0) {
        tbody.innerHTML = `<tr><td colspan="7" class="py-12 text-center text-gray-400"><div class="flex flex-col items-center justify-center"><i class="ph ph-car text-4xl mb-3 text-gray-300"></i><p>Nenhum veículo cadastrado.</p></div></td></tr>`;
        if (mobileBox) {
            mobileBox.innerHTML = `<div class="bg-white rounded-2xl border border-gray-100 p-8 text-center text-gray-400 shadow-sm"><i class="ph ph-car text-4xl mb-2 text-gray-300 block"></i><p class="text-sm">Nenhum veículo cadastrado.</p></div>`;
        }
        return;
    }

    let htmlTabela = '';
    let htmlMobile = '';

    data.forEach(vei => {
        let badgeStatus = vei.status === 'Ativo' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700';

        const ult = ultimoPorVeiculo[`${vei.cliente_nome}|||${vei.nome}`];
        let nomeUltimo = vei.ultimo_nome || '';
        let dataUltimoRaw = vei.ultimo_data || '';
        if (ult) {
            nomeUltimo = (ult.servicos && ult.servicos.trim()) ? ult.servicos.trim() : (ult.descricao || '');
            dataUltimoRaw = ult.data_agendamento || '';
        }

        let dataUltimo = "-";
        if (dataUltimoRaw && dataUltimoRaw !== "") {
            dataUltimo = dataUltimoRaw.split('-').reverse().join('/');
        }
        
        let ultServicoHtml = nomeUltimo ? `<span class="font-medium text-gray-800 block">${escapeHtml(nomeUltimo)}</span><span class="text-[10px] text-gray-500">${escapeHtml(dataUltimo)}</span>` : '<span class="text-gray-400">Sem serviço</span>';
        let categoriaText = vei.categoria === 'Outros' ? 'Geral' : (vei.categoria || 'Não informada');
        const idJs = escapeJsAttr(vei.id);

        htmlTabela += `
            <tr class="border-b border-gray-100 bg-white hover:bg-gray-50 transition-colors">
                <td class="py-4 px-6">
                    <span class="font-bold text-gray-900 block">${escapeHtml(vei.nome)}</span>
                    <span class="text-[10px] font-bold text-blue-500 tracking-wide uppercase">${escapeHtml(categoriaText)}</span>
                </td>
                <td class="py-4 px-6 text-gray-600 font-medium">${escapeHtml(vei.cliente_nome)}</td>
                <td class="py-4 px-6 text-gray-600">${escapeHtml(vei.cor || '-')}</td>
                <td class="py-4 px-6 text-gray-600">${escapeHtml(vei.ano || '-')}</td>
                <td class="py-4 px-6 text-center">
                    <span class="px-2 py-1 rounded text-[10px] font-bold uppercase tracking-wider ${badgeStatus}">${escapeHtml(vei.status)}</span>
                </td>
                <td class="py-4 px-6 text-gray-600 text-xs">${ultServicoHtml}</td>
                <td class="py-4 px-6 text-center whitespace-nowrap">
                    <button onclick="editarVeiculo('${idJs}')" class="text-gray-400 hover:text-blue-600 mx-1 transition-colors" title="Editar"><i class="ph ph-pencil-simple text-xl"></i></button>
                    <button onclick="deletarVeiculo('${idJs}')" class="text-gray-400 hover:text-red-600 mx-1 transition-colors" title="Apagar"><i class="ph ph-trash text-xl"></i></button>
                </td>
            </tr>
        `;

        htmlMobile += `
            <div class="mobile-list-card bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-3">
                <div class="flex items-start justify-between gap-2">
                    <div class="min-w-0 flex-1">
                        <h4 class="font-bold text-gray-900 text-sm truncate">${escapeHtml(vei.nome)}</h4>
                        <span class="inline-block text-[10px] font-bold text-blue-500 tracking-wide uppercase">${escapeHtml(categoriaText)}</span>
                    </div>
                    <span class="px-2 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider shrink-0 ${badgeStatus}">${escapeHtml(vei.status)}</span>
                </div>

                <div class="grid grid-cols-2 gap-2.5 pt-2.5 border-t border-gray-100 text-xs">
                    <div class="min-w-0">
                        <span class="block text-[10px] text-gray-400 uppercase font-bold mb-0.5">Cliente</span>
                        <span class="font-semibold text-gray-800 block truncate">${escapeHtml(vei.cliente_nome || '-')}</span>
                        <span class="text-[11px] text-gray-500 block mt-0.5">${escapeHtml(vei.cor || '-')} • ${escapeHtml(vei.ano || '-')}</span>
                    </div>
                    <div class="min-w-0 text-right">
                        <span class="block text-[10px] text-gray-400 uppercase font-bold mb-0.5">Último Serviço</span>
                        ${ultServicoHtml}
                    </div>
                </div>

                <div class="flex items-center gap-2 pt-2.5 border-t border-gray-100">
                    <button type="button" onclick="editarVeiculo('${idJs}')" class="flex-1 py-2 px-3 rounded-xl bg-blue-50 text-blue-600 hover:bg-blue-100 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors">
                        <i class="ph ph-pencil-simple text-base"></i> Editar / Histórico
                    </button>
                    <button type="button" onclick="deletarVeiculo('${idJs}')" class="py-2 px-3 rounded-xl bg-red-50 text-red-600 hover:bg-red-100 text-xs font-bold flex items-center justify-center transition-colors" title="Apagar">
                        <i class="ph ph-trash text-base"></i>
                    </button>
                </div>
            </div>
        `;
    });

    tbody.innerHTML = htmlTabela;
    if (mobileBox) mobileBox.innerHTML = htmlMobile;
}

// TROCA DE ABAS NO MODAL DO VEÍCULO
function switchVeiTab(tab) {
    const btnDados = document.getElementById('tab-vei-btn-dados');
    const btnHistorico = document.getElementById('tab-vei-btn-historico');
    const contDados = document.getElementById('tab-vei-dados');
    const contHistorico = document.getElementById('tab-vei-historico');

    if(tab === 'dados') {
        btnDados.className = 'px-4 py-3 text-sm font-bold text-blue-600 border-b-2 border-blue-600';
        btnHistorico.className = 'px-4 py-3 text-sm font-bold text-gray-500 hover:text-gray-700 border-b-2 border-transparent';
        contDados.style.display = 'block';
        contHistorico.style.display = 'none';
    } else {
        btnHistorico.className = 'px-4 py-3 text-sm font-bold text-blue-600 border-b-2 border-blue-600';
        btnDados.className = 'px-4 py-3 text-sm font-bold text-gray-500 hover:text-gray-700 border-b-2 border-transparent';
        contDados.style.display = 'none';
        contHistorico.style.display = 'block';
    }
}

async function openModalVeiculo() {
    idEditVeiculo = null;
    const tituloVei = document.getElementById('titulo-modal-veiculo');
    if (tituloVei) tituloVei.innerText = 'Novo Carro';
    document.getElementById('form-veiculo').reset();
    document.getElementById('vei-categoria').value = "Hatch/Sedan"; // Padrão
    
    document.getElementById('vei-tabs-nav').classList.add('hidden'); // Esconde abas ao criar
    switchVeiTab('dados');
    
    // Carrega a lista de clientes para o select
    const selCli = document.getElementById('vei-cliente-nome');
    selCli.innerHTML = '<option value="" disabled selected>Carregando clientes...</option>';
    
    const { data: clientes } = await supabaseClient.from('clientes').select('nome').eq('apagado', 'N').order('nome');
    selCli.innerHTML = '<option value="" disabled selected>Selecione um cliente...</option>';
    
    if(clientes) {
        clientes.forEach(cli => {
            const nomeEsc = escapeHtml(cli.nome);
            selCli.innerHTML += `<option value="${nomeEsc}">${nomeEsc}</option>`;
        });
    }

    document.getElementById('modal-veiculo').classList.remove('hidden');
}

function closeModalVeiculo() {
    document.getElementById('modal-veiculo').classList.add('hidden');
}

async function preencherTelefoneClienteVeiculo() {
    const nomeCli = document.getElementById('vei-cliente-nome').value;
    if(!nomeCli) return;
    
    const { data } = await supabaseClient.from('clientes').select('telefone').eq('nome', nomeCli).single();
    if(data && data.telefone) {
        document.getElementById('vei-cliente-telefone').value = data.telefone;
    }
}

async function salvarVeiculo(event) {
    event.preventDefault();

    const veiculo = {
        nome: document.getElementById('vei-nome').value,
        categoria: document.getElementById('vei-categoria').value, 
        cliente_nome: document.getElementById('vei-cliente-nome').value,
        cor: document.getElementById('vei-cor').value,
        ano: document.getElementById('vei-ano').value,
        status: document.getElementById('vei-status').value,
        apagado: 'N'
    };

    if (idEditVeiculo) {
        await supabaseClient.from('veiculos').update(veiculo).eq('id', idEditVeiculo);
    } else {
        await supabaseClient.from('veiculos').insert([veiculo]);
    }

    closeModalVeiculo();
    loadVeiculos();
}

async function editarVeiculo(id) {
    const { data } = await supabaseClient.from('veiculos').select('*').eq('id', id).single();
    
    if (data) {
        idEditVeiculo = id;
        const tituloVei = document.getElementById('titulo-modal-veiculo');
        if (tituloVei) tituloVei.innerText = 'Editar Carro';
        
        const selCli = document.getElementById('vei-cliente-nome');
        const { data: clientes } = await supabaseClient.from('clientes').select('nome').eq('apagado', 'N').order('nome');
        
        selCli.innerHTML = '<option value="" disabled>Selecione um cliente...</option>';
        let achouCliente = false;
        if(clientes) {
            clientes.forEach(cli => {
                let isSel = (cli.nome === data.cliente_nome) ? 'selected' : '';
                if (cli.nome === data.cliente_nome) achouCliente = true;
                const nomeEsc = escapeHtml(cli.nome);
                selCli.innerHTML += `<option value="${nomeEsc}" ${isSel}>${nomeEsc}</option>`;
            });
        }
        
        if(!achouCliente) {
            const nomeInativoEsc = escapeHtml(data.cliente_nome);
            selCli.innerHTML += `<option value="${nomeInativoEsc}" selected>${nomeInativoEsc} (Inativo)</option>`;
        }

        document.getElementById('vei-nome').value = data.nome;
        
        const selCat = document.getElementById('vei-categoria');
        selCat.value = (data.categoria === 'Outros') ? 'Geral' : (data.categoria || "Hatch/Sedan");

        document.getElementById('vei-cor').value = data.cor || '';
        document.getElementById('vei-ano').value = data.ano || '';
        
        preencherTelefoneClienteVeiculo();
        
        document.getElementById('vei-status').value = data.status || 'Ativo';
        
        // MÁGICA: Habilita e carrega as abas de histórico!
        document.getElementById('vei-tabs-nav').classList.remove('hidden');
        switchVeiTab('dados');
        carregarHistoricoVeiculo(data.cliente_nome, data.nome);
        
        document.getElementById('modal-veiculo').classList.remove('hidden');
    }
}

// BUSCA O HISTÓRICO DE AGENDAMENTOS DO VEÍCULO
async function carregarHistoricoVeiculo(clienteNome, veiculoNome) {
    const lista = document.getElementById('vei-lista-agendamentos');
    lista.innerHTML = '<div class="flex justify-center p-4"><i class="ph ph-spinner animate-spin text-2xl text-gray-400"></i></div>';
    
    const { data } = await supabaseClient
        .from('agendamentos')
        .select('*')
        .eq('cliente_nome', clienteNome)
        .eq('veiculo', veiculoNome)
        .eq('apagado', 'N')
        .order('data_agendamento', { ascending: false });
        
    if(data && data.length > 0) {
        lista.innerHTML = '';
        data.forEach(ag => {
            let dataFormatada = ag.data_agendamento.split('-').reverse().join('/');
            let badgeClass = "bg-gray-100 text-gray-600";
            if(ag.status === 'Finalizado') badgeClass = "bg-[#ebf8ee] text-[#4ade80]";
            else if(ag.status === 'Cancelado') badgeClass = "bg-[#faeaea] text-[#b95756]";
            else if(ag.status === 'Em Andamento') badgeClass = "bg-[#fcf8e3] text-[#c0ca33]";
            else if(ag.status === 'Orçamento') badgeClass = "bg-[#f3e8ff] text-purple-600";
            else badgeClass = "bg-[#eaeffc] text-[#6185eb]"; 
            
            lista.innerHTML += `
                <div class="flex justify-between items-center p-4 bg-white border border-gray-100 rounded-xl shadow-sm mb-3">
                    <div>
                        <div class="flex items-center gap-2 mb-1">
                            <span class="text-sm font-bold text-gray-900">${escapeHtml(dataFormatada)}</span>
                            <span class="text-xs text-gray-400 font-medium">${escapeHtml((ag.horario || '--:--').substring(0,5))}</span>
                        </div>
                        <p class="text-sm font-bold text-gray-700">${escapeHtml(ag.descricao || '-')}</p>
                        <p class="text-xs text-gray-500 mt-1"><i class="ph ph-wrench text-gray-400"></i> ${escapeHtml(ag.servicos || 'Serviço não detalhado')} &nbsp;|&nbsp; ${formatarNumeroParaMoeda(ag.valor_total || 0)}</p>
                    </div>
                    <span class="px-3 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider ${badgeClass}">${escapeHtml(ag.status || '')}</span>
                </div>
            `;
        });
    } else {
        lista.innerHTML = `
            <div class="text-center py-8">
                <i class="ph ph-calendar-blank text-4xl text-gray-300 mb-2 block"></i>
                <p class="text-xs text-gray-500">Nenhum serviço ou orçamento no histórico deste veículo.</p>
            </div>`;
    }
}

async function deletarVeiculo(id) {
    const ok = await igbConfirm('Tem certeza que deseja apagar este veículo?', {
        titulo: 'Excluir veículo',
        tipo: 'danger',
        textoConfirmar: 'Sim, apagar'
    });
    if (ok) {
        await supabaseClient.from('veiculos').update({ apagado: 'S' }).eq('id', id);
        loadVeiculos();
    }
}

function pesquisarVeiculos() {
    let input = document.getElementById("pesquisa-veiculos").value.toLowerCase();
    let tr = document.getElementById("tabela-veiculos").getElementsByTagName("tr");
    
    for (let i = 1; i < tr.length; i++) {
        if (tr[i].getElementsByTagName("td").length > 1) { 
            if ((tr[i].textContent || tr[i].innerText).toLowerCase().indexOf(input) > -1) {
                tr[i].style.display = "";
            } else {
                tr[i].style.display = "none";
            }
        }
    }

    document.querySelectorAll('#cards-veiculos-mobile .mobile-list-card').forEach(card => {
        const txt = (card.textContent || card.innerText).toLowerCase();
        card.style.display = txt.indexOf(input) > -1 ? '' : 'none';
    });
}
