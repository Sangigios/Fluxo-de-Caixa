let URL_DO_SCRIPT = "";
        let proximaLinhaPlanilha = 2; 

        document.getElementById('data').valueAsDate = new Date();

        function abrirModal() { document.getElementById('modalAjuda').style.display = "block"; }
        function fecharModal() { document.getElementById('modalAjuda').style.display = "none"; }
        window.onclick = function(event) {
            let modal = document.getElementById('modalAjuda');
            if (event.target == modal) { modal.style.display = "none"; }
        }

        function salvarConfiguracao() {
            const inputUrl = document.getElementById('scriptUrlInput').value.trim();
            if (!inputUrl || !inputUrl.startsWith("https://script.google.com")) {
                alert("Por favor, cole uma URL válida do Google Apps Script.");
                return;
            }
            localStorage.setItem("url_google_script", inputUrl);
            URL_DO_SCRIPT = inputUrl;
            alert("Planilha conectada com sucesso!");
            carregarDados();
        }

        function verificarLinkSalvo() {
            const linkSalvo = localStorage.getItem("url_google_script");
            if (linkSalvo) {
                document.getElementById('scriptUrlInput').value = linkSalvo;
                URL_DO_SCRIPT = linkSalvo;
                carregarDados();
            }
        }

        document.getElementById('formFluxo').addEventListener('submit', function(evento) {
            evento.preventDefault(); 
            if (!URL_DO_SCRIPT) { alert("Conecte a sua planilha primeiro!"); return; }

            const btn = document.getElementById('btnEnviar');
            const statusMsg = document.getElementById('statusMsg');
            const linhaEditando = document.getElementById('linhaEditando').value;

            btn.innerText = "Processando...";
            btn.disabled = true;

            const valorPuro = parseFloat(document.getElementById('valor').value) || 0;
            const valorFormatadoParaOSheets = valorPuro.toString().replace('.', ',');
            const tipoSelecionado = document.getElementById('tipo').value;
            const dataInput = document.getElementById('data').value;
            const dataFormatada = dataInput.split('-').reverse().join('/');

            const dadosFormulario = new URLSearchParams();
            dadosFormulario.append('data', dataFormatada);
            dadosFormulario.append('descricao', document.getElementById('descricao').value);
            dadosFormulario.append('valor', valorFormatadoParaOSheets);
            dadosFormulario.append('tipo', tipoSelecionado);

            if (linhaEditando) {
                dadosFormulario.append('acao', 'editar');
                dadosFormulario.append('linha', linhaEditando);
            } else {
                let formulaSaldo = proximaLinhaPlanilha === 2 ? `=IF(E2="Entrada"; C2; -C2)` : `=IF(E${proximaLinhaPlanilha}="Entrada"; D${proximaLinhaPlanilha-1}+C${proximaLinhaPlanilha}; D${proximaLinhaPlanilha-1}-C${proximaLinhaPlanilha})`;
                dadosFormulario.append('acao', 'salvar');
                dadosFormulario.append('saldo', formulaSaldo);
            }

            fetch(URL_DO_SCRIPT, { method: 'POST', body: dadosFormulario, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
            .then(() => {
                statusMsg.style.color = "green";
                statusMsg.innerText = linhaEditando ? "Alterado!" : "Salvo!";
                cancelarEdicao();
                carregarDados(); 
            })
            .catch(() => { statusMsg.style.color = "red"; statusMsg.innerText = "Erro."; })
            .finally(() => { btn.disabled = false; });
        });

        // LER DADOS (ATUALIZADA: ORDENANDO DA DATA MAIS RECENTE PARA A MAIS ANTIGA)
        function carregarDados() {
            if (!URL_DO_SCRIPT) return;
            const tableBody = document.getElementById('tabelaDados');
            tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center;">Carregando extrato...</td></tr>`;

            fetch(URL_DO_SCRIPT, { method: 'GET', redirect: 'follow' })
            .then(resposta => resposta.json())
            .then(dados => {
                tableBody.innerHTML = ""; 
                if (!dados || dados.length === 0 || dados.erro) {
                    tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center;">Nenhum lançamento encontrado nesta planilha.</td></tr>`;
                    proximaLinhaPlanilha = 2; return;
                }
                
                // Guardamos a próxima linha antes de inverter a lista, para o formulário saber onde salvar no Sheets
                proximaLinhaPlanilha = dados.length + 2;

                // ✨ A MÁGICA ACONTECE AQUI: Inverte o array para mostrar o mais recente primeiro no topo
                dados.reverse();

                dados.forEach(item => {
                    const linha = document.createElement('tr');
                    const limpar = (v) => v ? v.toString().replace("R$", "").trim() : "0,00";
                    const ehEntrada = item.tipo === "Entrada";
                    const corSaldo = (parseFloat(limpar(item.saldo).replace(/\./g, '').replace(',', '.')) || 0) < 0 ? "#c62828" : "#1565c0";

                    linha.innerHTML = `
                        <td>${item.data || ''}</td>
                        <td><span class="badge ${ehEntrada ? 'badge-entrada' : 'badge-saida'}">${item.tipo}</span></td>
                        <td>${item.descricao || ''}</td>
                        <td class="${ehEntrada ? 'cor-entrada' : 'cor-saida'}">${ehEntrada ? '+' : '-'} R$ ${limpar(item.valor)}</td>
                        <td style="font-weight: bold; color: ${corSaldo};">R$ ${limpar(item.saldo)}</td>
                        <td class="coluna-acao">
                            <button class="btn-acao btn-edit" onclick="prepararEdicao('${item.linha}', '${item.data.split('/').reverse().join('-')}', '${item.tipo}', '${item.descricao}', '${item.valor.replace(',', '.')}')">✏️</button>
                            <button class="btn-acao btn-del" onclick="excluirLinha('${item.linha}')">🗑️</button>
                        </td>
                    `;
                    tableBody.appendChild(linha);
                });
            })
            .catch(() => { tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: red;">Erro ao carregar dados.</td></tr>`; });
        }

        function excluirLinha(numeroLinha) {
            if (!URL_DO_SCRIPT) return;
            if (confirm("Deseja excluir este lançamento?")) {
                const dadosFormulario = new URLSearchParams();
                dadosFormulario.append('acao', 'excluir');
                dadosFormulario.append('linha', numeroLinha);
                fetch(URL_DO_SCRIPT, { method: 'POST', body: dadosFormulario, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }).then(() => carregarDados());
            }
        }

        function prepararEdicao(linha, data, tipo, descricao, valor) {
            document.getElementById('tituloForm').innerText = "✏️ Editar Lançamento";
            document.getElementById('linhaEditando').value = linha;
            document.getElementById('data').value = data;
            document.getElementById('tipo').value = tipo;
            document.getElementById('descricao').value = descricao;
            document.getElementById('valor').value = valor;
            document.getElementById('btnEnviar').innerText = "Atualizar";
            document.getElementById('btnCancelar').style.display = "block";
        }

        function cancelarEdicao() {
            document.getElementById('tituloForm').innerText = "Novo Lançamento";
            document.getElementById('linhaEditando').value = "";
            document.getElementById('formFluxo').reset();
            document.getElementById('data').valueAsDate = new Date();
            document.getElementById('btnEnviar').innerText = "Salvar no Caixa";
            document.getElementById('btnCancelar').style.display = "none";
        }

        function gerarPDF() {
            const elementoAreaPdf = document.getElementById('areaExtrato');
            const botoes = document.getElementById('botoesControle');
            const tituloPdf = document.getElementById('pdfTitulo');
            const colunasAcao = document.querySelectorAll('.coluna-acao');
            const barraConfig = document.getElementById('barraConfig');

            document.getElementById('pdfDataGeracao').innerText = new Date().toLocaleString('pt-BR');
            barraConfig.style.display = "none"; botoes.style.display = "none"; tituloPdf.style.display = "block";
            colunasAcao.forEach(col => col.style.display = "none");

            const configuracoes = { margin: 10, filename: 'Fluxo_de_Caixa.pdf', image: { type: 'jpeg', quality: 0.98 }, html2canvas: { scale: 2 }, jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' } };
            html2pdf().set(configuracoes).from(elementoAreaPdf).save().then(() => {
                barraConfig.style.display = "flex"; botoes.style.display = "flex"; tituloPdf.style.display = "none";
                colunasAcao.forEach(col => col.style.display = "table-cell");
            });
        }

        window.onload = verificarLinkSalvo;