let URL_DO_SCRIPT = "";
        let proximaLinhaPlanilha = 2; 

        document.getElementById('data').valueAsDate = new Date();

        // FUNÇÕES DO MODAL (JANELA DE AJUDA)
        function abrirModal() { document.getElementById('modalAjuda').style.display = "block"; }
        function fecharModal() { document.getElementById('modalAjuda').style.display = "none"; }
        window.onclick = function(event) {
            let modal = document.getElementById('modalAjuda');
            if (event.target == modal) { modal.style.display = "none"; }
        }

        // SALVAR A CONFIGURAÇÃO DO USUÁRIO
        function salvarConfiguracao() {
            const inputUrl = document.getElementById('scriptUrlInput').value.trim();
            if (!inputUrl || !inputUrl.startsWith("https://script.google.com")) {
                alert("Por favor, cole uma URL válida do Google Apps Script.");
                return;
            }
            localStorage.setItem("url_google_script", inputUrl);
            URL_DO_SCRIPT = inputUrl;
            alert("Planilha conectada com sucesso! Carregando dados...");
            carregarDados();
        }

        // VERIFICAR LINK SALVO
        function verificarLinkSalvo() {
            const linkSalvo = localStorage.getItem("url_google_script");
            if (linkSalvo) {
                document.getElementById('scriptUrlInput').value = linkSalvo;
                URL_DO_SCRIPT = linkSalvo;
                carregarDados();
            }
        }

        // ENVIAR DADOS
        document.getElementById('formFluxo').addEventListener('submit', function(evento) {
            evento.preventDefault(); 
            
            if (!URL_DO_SCRIPT) {
                alert("Erro: Você precisa conectar a sua planilha no topo da página primeiro!");
                return;
            }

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
                let formulaSaldo = "";
                if (proximaLinhaPlanilha === 2) {
                    formulaSaldo = `=IF(E2="Entrada"; C2; -C2)`;
                } else {
                    let linhaAnterior = proximaLinhaPlanilha - 1;
                    formulaSaldo = `=IF(E${proximaLinhaPlanilha}="Entrada"; D${linhaAnterior}+C${proximaLinhaPlanilha}; D${linhaAnterior}-C${proximaLinhaPlanilha})`;
                }
                dadosFormulario.append('acao', 'salvar');
                dadosFormulario.append('saldo', formulaSaldo);
            }

            fetch(URL_DO_SCRIPT, {
                method: 'POST',
                body: dadosFormulario,
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
            })
            .then(() => {
                statusMsg.style.color = "green";
                statusMsg.innerText = linhaEditando ? "Alterado com sucesso!" : "Salvo com sucesso!";
                cancelarEdicao();
                carregarDados(); 
            })
            .catch(erro => {
                statusMsg.style.color = "red";
                statusMsg.innerText = "Erro no processo.";
                console.error(erro);
            })
            .finally(() => {
                btn.disabled = false;
            });
        });

        // LER DADOS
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
                    proximaLinhaPlanilha = 2; 
                    return;
                }

                proximaLinhaPlanilha = dados.length + 2;

                dados.forEach(item => {
                    const linha = document.createElement('tr');
                    const limpar = (v) => v ? v.toString().replace("R$", "").trim() : "0,00";
                    
                    const ehEntrada = item.tipo === "Entrada";
                    const classeCorValor = ehEntrada ? "cor-entrada" : "cor-saida";
                    const sinal = ehEntrada ? "+" : "-";
                    const classeBadge = ehEntrada ? "badge-entrada" : "badge-saida";

                    const saldoTexto = limpar(item.saldo);
                    const saldoNumero = parseFloat(saldoTexto.replace(/\./g, '').replace(',', '.')) || 0;
                    const colSaldo = saldoNumero < 0 ? "#c62828" : "#1565c0";

                    const dataInvertida = item.data.split('/').reverse().join('-');
                    const valorNumerico = item.valor.replace(',', '.');

                    linha.innerHTML = `
                        <td>${item.data || ''}</td>
                        <td><span class="badge ${classeBadge}">${item.tipo}</span></td>
                        <td>${item.descricao || ''}</td>
                        <td class="${classeCorValor}">${sinal} R$ ${limpar(item.valor)}</td>
                        <td style="font-weight: bold; color: ${colSaldo};">R$ ${saldoTexto}</td>
                        <td class="coluna-acao">
                            <button class="btn-acao btn-edit" onclick="prepararEdicao('${item.linha}', '${dataInvertida}', '${item.tipo}', '${item.descricao}', '${valorNumerico}')">✏️</button>
                            <button class="btn-acao btn-del" onclick="excluirLinha('${item.linha}')">🗑️</button>
                        </td>
                    `;
                    tableBody.appendChild(linha);
                });
            })
            .catch(erro => {
                tableBody.innerHTML = `<tr><td colspan="6" style="text-align: center; color: red;">Erro ao acessar a planilha. Verifique as permissões ou a URL.</td></tr>`;
                console.error(erro);
            });
        }

        // EXCLUIR
        function excluirLinha(numeroLinha) {
            if (!URL_DO_SCRIPT) return;
            if (confirm("Tem certeza que deseja excluir este lançamento?")) {
                const dadosFormulario = new URLSearchParams();
                dadosFormulario.append('acao', 'excluir');
                dadosFormulario.append('linha', numeroLinha);

                fetch(URL_DO_SCRIPT, { method: 'POST', body: dadosFormulario, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } })
                .then(() => carregarDados())
                .catch(erro => console.error("Erro ao excluir:", erro));
            }
        }

        // PREPARAR EDIÇÃO
        function prepararEdicao(linha, data, tipo, descricao, valor) {
            document.getElementById('tituloForm').innerText = "✏️ Editar Lançamento";
            document.getElementById('linhaEditando').value = linha;
            document.getElementById('data').value = data;
            document.getElementById('tipo').value = tipo;
            document.getElementById('descricao').value = descricao;
            document.getElementById('valor').value = valor;
            document.getElementById('btnEnviar').innerText = "Atualizar Lançamento";
            document.getElementById('btnCancelar').style.display = "block";
        }

        // CANCELAR EDIÇÃO
        function cancelarEdicao() {
            document.getElementById('tituloForm').innerText = "Novo Lançamento";
            document.getElementById('linhaEditando').value = "";
            document.getElementById('formFluxo').reset();
            document.getElementById('data').valueAsDate = new Date();
            document.getElementById('btnEnviar').innerText = "Salvar no Caixa";
            document.getElementById('btnCancelar').style.display = "none";
            document.getElementById('statusMsg').innerText = "";
        }

        // EXPORTAR PDF
        function gerarPDF() {
            const elementoAreaPdf = document.getElementById('areaExtrato');
            const botoes = document.getElementById('botoesControle');
            const tituloPdf = document.getElementById('pdfTitulo');
            const colunasAcao = document.querySelectorAll('.coluna-acao');
            const barraConfig = document.getElementById('barraConfig');

            document.getElementById('pdfDataGeracao').innerText = new Date().toLocaleString('pt-BR');

            barraConfig.style.display = "none";
            botoes.style.display = "none";
            tituloPdf.style.display = "block";
            colunasAcao.forEach(col => col.style.display = "none");

            const configuracoes = {
                margin:       15,
                filename:     'Extrato_Fluxo_de_Caixa.pdf',
                image:        { type: 'jpeg', quality: 0.98 },
                html2canvas:  { scale: 2 },
                jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
            };

            html2pdf().set(configuracoes).from(elementoAreaPdf).save().then(() => {
                barraConfig.style.display = "flex";
                botoes.style.display = "flex";
                tituloPdf.style.display = "none";
                colunasAcao.forEach(col => col.style.display = "table-cell");
            });
        }

        window.onload = verificarLinkSalvo;