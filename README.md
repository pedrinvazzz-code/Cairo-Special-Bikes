# Cairo Special Bikes — Plataforma de Dados

Plataforma de dados de ponta a ponta para uma loja de consignação de bicicletas: um **aplicativo de campo** que grava na planilha, um **pipeline de ETL** que sincroniza a planilha com um PostgreSQL na nuvem, uma **camada semântica em SQL** que concentra as regras de negócio, **dashboards em Power BI** e um **assistente em linguagem natural** que responde perguntas sobre o negócio sem escrever SQL.

> Projeto de consultoria de dados real, desenvolvido para a Cairo Special Bikes (Uberlândia, MG). **Em produção desde abril de 2026** e em uso diário pela loja.

> [!IMPORTANT]
> **Nenhuma imagem deste repositório mostra dados de clientes ou valores reais da loja.**
> - **Aplicativo:** capturas feitas sobre uma base **100% inventada**: nomes, itens, valores e datas.
> - **Power BI:** base de demonstração em que **nomes de clientes são fictícios** e **valores em R$ foram alterados** (escala reduzida e ruído por item). Datas e status seguem a estrutura real, sem identificar ninguém, porque são eles que sustentam a análise de qualidade de dados.
>
> Nenhum dado de cliente, valor de venda ou credencial está versionado aqui.

---

## Em 30 segundos

| | |
|---|---|
| **Problema** | A operação vivia em 12 planilhas preenchidas à mão, com datas inconsistentes, valores em formatos misturados e a mesma regra de negócio reescrita em vários lugares. Não dava para confiar em faturamento, giro ou estoque. |
| **O que construí** | Aplicativo mobile (Apps Script) → Google Sheets → ETL em Python (GitHub Actions, a cada 2h) → Supabase/PostgreSQL → 7 views com as regras de negócio → Power BI e um assistente com ferramentas parametrizadas. |
| **Resultado** | Uma fonte única de escrita, uma definição única de cada métrica, carga que falha alto em vez de gravar errado em silêncio, e uma janela de análise confiável declarada **no próprio dado**. |
| **Destaques técnicos** | Auditoria de qualidade que encontrou uma estimativa de migração contaminando 2/3 da receita histórica; um bug de parser que passou por **1.236 execuções verdes**; RLS e papéis no Postgres; concorrência otimista e trilha de auditoria no app; 1.010 testes automatizados. |

---

## Arquitetura

```mermaid
flowchart LR
    APP["📱 App de campo<br/>Apps Script · mobile"] -->|escreve| SHEET[("Google Sheets<br/>fonte única de escrita")]
    SHEET -->|extract · gspread| ETL["Pipeline Python<br/>GitHub Actions · a cada 2h"]
    ETL -->|upsert + deleção<br/>+ verificação| DB[("Supabase<br/>PostgreSQL")]
    DB --> VIEWS["Camada semântica<br/>7 views · regras de negócio"]
    VIEWS --> BI["Power BI<br/>4 páginas"]
    VIEWS --> AGENT["Assistente<br/>7 ferramentas, sem SQL livre"]
    AGENT --> APP
```

**Uma direção de escrita.** A planilha é o único lugar onde se escreve: o app grava nela, o pipeline lê dela, e tudo depois do banco é leitura. Isso elimina a pergunta "qual das versões está certa?", que era o problema original da loja.

---

## Decisões de engenharia (e o trade-off de cada uma)

**1. Manter a planilha como fonte, em vez de migrar a loja para um banco.**
A equipe já sabia usar a planilha, e trocar a ferramenta de trabalho de um pequeno varejo é caro e arriscado. O custo foi o trabalho no *Transform*: boa parte do código existe para lidar com digitação humana (datas incompletas, `R$ 1.234,56` e `1,234.56` na mesma coluna, `on line`/`on-line`/`online`) sem descartar o registro.

**2. Regras de negócio em views SQL, e não no Power BI nem no código.**
A regra de comissão por faixa estava escrita em **quatro lugares**. Três concordavam; um não, porque as medidas DAX que repartiam a comissão por faixa não tinham filtro de período e somavam o histórico inteiro. O total fechava e só a repartição estava errada, o tipo de defeito que passa em revisão. Hoje cada regra existe **uma vez**, em `sql/views.sql`, e o Power BI e o assistente leem de lá.

**3. O assistente não escreve SQL: escolhe entre 7 ferramentas.**
Um modelo gerando consulta do zero decidiria sozinho o que o projeto levou meses fechando: calcularia giro pela média em vez da mediana, contaria item *retirado* como receita, leria um mês pré-corte como se fosse confiável. A regra certa não está na pergunta, está no histórico do projeto. As ferramentas devolvem **a conta pronta**, não linhas: na primeira versão, a de estoque devolvia registros e o modelo contava sozinho, usando `> 90 dias` onde a regra é `>= 90`. A correção foi tirar a fronteira do alcance do modelo.

**4. A carga falha alto.**
Qualquer lote rejeitado derruba o job com código de saída diferente de zero, e uma etapa de verificação pós-carga confere as contagens tabela a tabela e procura sinais de valor implausível. Motivo: *execução verde não é prova de dado certo* (veja os postmortems abaixo).

**5. A deleção tem trava.**
Registro apagado na planilha precisa sumir do banco, mas uma leitura incompleta da API pareceria uma exclusão em massa. Acima de 50 exclusões numa rodada, o pipeline avisa e **não apaga**, partindo do princípio de que isso é leitura incompleta, e não exclusão real. E aba que não abre, ou que perdeu uma coluna essencial, interrompe a rodada antes de gravar qualquer coisa.

**6. Segurança por papel no banco, não por cuidado no código.**
RLS ligada em todas as tabelas, sem policy. As views internas têm acesso revogado explicitamente, porque view em Postgres roda com a permissão de quem a criou: ligar RLS na tabela **não** protege a view. O assistente entra com um usuário dedicado, com `SELECT` nas views e em nenhuma tabela. Se alguém escrever um comando disfarçado num campo de observação, o teto é o que o banco permite àquele papel.

**7. O app roda com a identidade de quem o acessa.**
O Apps Script é publicado como "executar como o usuário que acessa", então o controle de acesso é o próprio compartilhamento da planilha, e não uma lista de e-mails mantida no código.

---

## Qualidade de dados: o que a auditoria encontrou

### A janela de análise confiável

Consolidar as 12 planilhas exigiu decidir o que fazer com registro sem data utilizável, e havia muito: **109 consignações** carregavam a data de criação do arquivo em vez da data real de entrada, e **250** tinham a saída anterior ou igual à entrada. Apagá-las descartaria o histórico, então o critério foi estimar: redistribuir as entradas concentradas e ajustar as saídas inconsistentes para o último dia do mês conhecido.

A estimativa deixou um rastro previsível: **a data estimada cai em borda de mês**. Meses depois, quantificar esse rastro virou o teste mais revelador do projeto. Distribuir a receita pelo **dia do mês** mostrou **dois terços de toda a receita histórica no dia 1, 30 ou 31**. O corte é nítido:

| Período | Receita do mês em dia de borda |
|---|---|
| Até março de 2026 | entre **63% e 100%** |
| De abril de 2026 em diante | entre **0% e 29%**, e cada caso tem confirmação documental |

**Consequência assumida na entrega:** faturamento mensal, giro e sazonalidade anteriores a abril de 2026 descrevem o *método de estimativa*, não o comportamento de venda. A regra virou a coluna `confiavel` em `vw_vendas`, então o aviso viaja junto com o número em vez de depender de alguém lembrar. O assistente é instruído a avisar antes de citar qualquer mês com `confiavel = false`.

### Reconciliação com o controle paralelo

A loja mantinha um Excel local além da planilha. O cruzamento item a item separou **divergências legítimas** de **problemas reais**, porque misturar as duas infla a percepção de caos e faz o cliente desconfiar de tudo:

- **Fronteira de mês:** o mesmo item lançado em meses diferentes. É deslocamento, e o total do período não muda.
- **Preço de tabela × preço fechado:** um controle guardava o anunciado, o outro o negociado.
- **Aba defasada, publicação não retirada, artefato de migração, itens de balcão:** explicáveis, sem dado faltando.
- **Nunca cadastrado:** a única classe em que havia, de fato, dado faltando.

As correções acordadas com o cliente ficam versionadas em `pipeline/correcoes.csv` (`id, campo, valor_novo, motivo`) e são aplicadas por `aplicar_correcoes.py`, que roda em **modo de simulação por padrão**. Como o Google Sheets não versiona histórico, esse par de arquivos é o que permite reconstruir o que mudou na fonte, quando e por quê. Na normalização, **63 células** foram corrigidas com trilha, incluindo **34 de 589 itens** cujo status divergia entre as abas.

### Mediana, não média

O giro (dias entre entrada e venda) se resume por **mediana**. A média mistura duas populações, o item que chega e vende em poucos dias e o estoque antigo que finalmente saiu, e a cauda longa puxa a média para um número que não descreve nenhum dos dois grupos. A view `vw_giro` restringe a conta aos itens em que **as duas datas são registro corrente**, o único recorte em que o giro é mensurável.

Um efeito que vale explicar ao cliente: a **idade mediana do estoque atual** é bem maior que o **giro mediano**. Não há contradição. O que vende rápido sai da conta do estoque, e o que encalha fica e envelhece (viés de sobrevivência). As duas métricas juntas contam a história: *quando vende, vende rápido; o que não vendeu nesse prazo tende a ficar muito tempo*. Por isso o app destaca os itens parados há 90 dias ou mais.

---

## Postmortems: bugs que ensinaram algo

**1.236 execuções verdes gravando um valor mil vezes errado.**
A aba de resumo mensal misturava `R$ 123.456,00` (pt-BR) e `R$ 98,765.00` (en-US) na mesma coluna. O parser tratava só a vírgula como separador e transformava `144.100,00` em `144.1`. O pipeline rodou verde por meses porque nada conferia o número depois de gravar.
→ Parser único que distingue os dois formatos, testes com os formatos reais que quebraram a base, e uma verificação pós-carga que falha se um total mensal cair abaixo de um piso plausível.

**Lote inteiro recusado, execução verde.**
Uma chave primária repetida na planilha fazia o Postgres recusar o lote (`ON CONFLICT DO UPDATE` não pode afetar a mesma linha duas vezes). O erro era só impresso e o processo saía com código zero: os registros mais recentes nunca chegavam ao banco, e o painel parecia atualizado.
→ Deduplicação por chave antes do envio, e falha de lote agora interrompe o job.

**Upsert puro não reflete exclusão.**
Um registro apagado na planilha permanecia no banco indefinidamente.
→ Deleção dos registros sumidos da fonte, em ordem inversa das chaves estrangeiras e com a trava de 50 exclusões.

**`12.500` virava `12,5`, e `2026-03-04` virava 3 de abril.**
Um valor com ponto só de milhar e sem centavos era lido como decimal. E o `dayfirst=True` do pandas também se aplicava a datas ISO, trocando dia e mês.
→ Regras explícitas para o separador de milhar e leitura ISO com formato fixo. Os testes novos falham nos 6 casos contra o código antigo e passam no novo.

**A view de vendas estava aberta para a chave pública.**
O script de segurança revogava o acesso de uma lista de views, e uma view nova ficou de fora. Pior: rodar de novo o `views.sql` recriava as views com o acesso padrão do Supabase, desfazendo as revogações.
→ Os grants foram para o fim do próprio `views.sql` (quem recria é quem fecha): primeiro se revoga tudo, depois se libera o necessário. E objeto novo passou a nascer fechado (`alter default privileges`). O antes e o depois foram validados num Postgres local que imita os papéis do Supabase.

**Uma aba que não abria apagava vendas do banco.**
Quando o Google falhava ao entregar uma aba, a extração seguia com ela vazia. As consignações que apontavam para os itens daquela aba eram descartadas no *Transform* e, em seguida, apagadas do banco por não estarem mais na fonte. Até 50 por rodada, abaixo da trava, com execução verde.
→ Leitura com nova tentativa; aba ou coluna essencial ausente para a rodada antes de gravar; e consignação que aponta para um item apagado continua no banco, sem o vínculo, com a execução em erro até alguém arrumar a planilha.

**Um `.pbix` público com a base inteira dentro.**
Em modo Import, o arquivo do Power BI embute os dados, incluindo nome e telefone de clientes. Ele ficou público por um dia e foi removido do histórico do Git.
→ O modelo passou a ser versionado como `.pbip` (texto), com o cache de dados (`.pbi/`) no `.gitignore`.

---

## O aplicativo de campo

Cadastrar uma bicicleta exigia mexer em três abas e digitar dois IDs à mão, e fechar uma venda exigia mudar o status em dois lugares (daí os 34 status divergentes). O app resolve isso numa tela só, aberta no celular da loja:

- **Entrada e fechamento** com IDs automáticos, trava contra preenchimento simultâneo (`LockService`) e recusa de fechar um item que já saiu.
- **Busca que ignora acento** nos seletores de proprietário e de item. "Cadastrar novo" só aparece *depois* dos resultados, para não duplicar quem já existe.
- **Estoque em galeria:** cada item com a sua foto, o valor e há quantos dias está na loja, com filtros (em estoque, parados há 90 dias ou mais, sem foto, vendidos e retirados) e busca por item ou proprietário. A fronteira dos parados é a mesma da `vw_estoque_parado`, e os números (idade mediana, faixas de dias) ficam numa linha que abre. Lê a planilha, e não o banco, para mostrar o que acabou de ser cadastrado.
- **Uma foto para cada bike:** a que a loja tira na entrada ou na ficha; na falta dela, a do anúncio já montado; e, na falta das duas, a do site da loja, achada pelo nome e pelo preço. Se só o nome bater, a ficha pergunta "É esta bike?". Sem foto nenhuma, aparece um desenho do tipo do item com o aviso de que é ilustração, porque foto genérica não pode se passar pela bike do cliente.
- **Trocar de ideia sobre a foto:** na entrada, na ficha e no post, um X tira a foto errada e um toque faz de outra a capa. No computador ela também entra arrastada da pasta ou colada. Na ficha o app pergunta antes de tirar, porque ali a foto já está guardada, e a que veio do anúncio continua no anúncio. Foto tirada sem querer volta no Desfazer, no mesmo lugar e com o mesmo enquadramento. No post dá para girar, centralizar e mudar a ordem em que as fotos saem, arrastando ou pelos botões.
- **Ficha da bike:** fotos, valor, dias na loja, especificação, contato do dono, onde está anunciada e tudo o que mudou no registro, com Fechar, Anunciar e Corrigir na mesma tela. Anunciar já leva as fotos.
- **Mensagem pronta para o dono:** chegou, foi anunciada, hora de rever o preço, vendeu ou foi retirada. O app escreve com o nome, a bike e os dias, a pessoa confere e abre no WhatsApp. O texto não cita valor nem comissão, e o telefone que faltava na planilha é guardado ali mesmo. Na venda dá para anotar quem comprou, para agradecer depois.
- **Telefone só quando alguém abre a ficha:** a lista do estoque não leva o contato de ninguém, e o comprador fica numa aba da planilha que o pipeline não lê.
- **Clientes:** quem deixa bike e quem compra, numa lista só, com busca por nome, telefone, cidade ou bike e filtros (com item na loja, donos, compradores e sem telefone). A ficha responde ao dono que liga perguntando "vendeu minha bike?": o que está na loja, o que saiu, o que a pessoa comprou, o WhatsApp, e o nome e o contato para corrigir ali mesmo. O nome muda na aba de proprietários e em cada consignação da pessoa, e o app recusa um que já seja de outro cliente. Duas linhas da planilha só viram uma pessoa quando o telefone e o primeiro nome batem, ou o nome completo é igual e nenhum telefone discorda. Na dúvida, ficam separadas.
- **Correção de registros com concorrência otimista:** a tela envia o registro como o viu e como quer que fique, e o servidor só grava se a planilha ainda estiver como a pessoa viu. Vale também para marca, modelo, categoria, ano, tamanho e material, que moram na aba do item. Toda alteração vai para uma aba de histórico, com quem, quando, o valor antes e o depois.
- **Revisão dos parados:** passa pelos itens com 90 dias ou mais, um por vez (*ainda está aqui / já vendeu / dono retirou*), e sinaliza quando a data de entrada tem o padrão de estimativa da migração. A conferência fica no histórico, e o item não volta à fila por 30 dias.
- **Desfazer logo depois de gravar:** o servidor só desfaz se o registro ainda estiver como acabou de ser gravado; depois disso, o caminho é a correção.
- **Início:** a tela em que o app abre, com a saudação do horário. O topo tem só a saudação e uma roda que é o relógio: os ponteiros giram no cubo e um ponto vermelho corre pelo pneu marcando os segundos. Embaixo, quatro botões com foto de estúdio modelada em 3D para o app: anunciar uma bike, postar curiosidade, estoque (com o total e os parados) e Dashboard (com as vendas do mês, o mesmo número que ele mostra por dentro). No celular são dois a dois, do mesmo tamanho; no computador ficam numa fila só, com anunciar um pouco maior. Depois vêm os próximos sete dias num painel só, com a hora do que sai e o que precisa de atenção, e a faixa com Registrar entrada e Fechar item. A bike do primeiro botão se ajusta a qualquer tamanho de caixa, sempre inteira; as outras fotos têm um enquadramento para o celular e outro para o computador. No computador, a semana fica embaixo dos quatro botões, com a hora e o nome do que sai em cada dia. O que precisa de alguém (post que não saiu, publicador parado, anúncio com problema) aparece ali antes de tudo. Quem prefere abrir em outra tela escolhe em Configurações
- **Dashboard:** um item só no menu; dentro dele, uma faixa presa no topo troca entre as quatro páginas do Power BI (visão geral, financeiro, estoque e produtos) dentro do app, para a loja acompanhar os números sem abrir outra ferramenta. Lê a planilha na hora, com as mesmas regras das views: comissão por faixa, giro pela mediana, janela a partir de maio/2026 e venda sem data de saída como entrada + 15 dias. Cada página é montada em volta de uma pergunta: a visão geral mostra a receita do mês correndo dia a dia contra o mês anterior e a meta; o financeiro, os meses lado a lado com vendas e comissão; o estoque, uma foto por item separada por tempo na loja; e produtos, as marcas com o que vendeu, o que está na loja e o preço médio.
- **Post do Instagram:** a pessoa sobe as fotos e cola a descrição da bike, a mesma que vai na legenda. A IA reconhece qual é no estoque, escolhe a capa e tira do texto o que vai escrito na arte: marca e modelo no alto, e embaixo o tamanho, o grupo, as rodas, o material e o ano. A parede preta da loja é o fundo, e o app a continua até as bordas quando ela é lisa; se não for, a foto fica como está. O que sempre sai no post e não está nem na descrição, nem na planilha, nem nas fotos (as rodas, por exemplo), o app aponta e pede para digitar. Sem nenhuma dúvida, o post entra na agenda no próximo dia livre, e um acionador do Google publica pela API oficial do Instagram, com o app fechado. Sem descrição, o app monta uma no molde da loja e espera alguém conferir. O molde saiu da leitura de 255 anúncios do site: a ordem das peças, a abertura da promoção, o preço sem ponto. O que só quem viu a bike sabe (toda revisada, poucos km, único dono) nunca é suposto: são seis botões, e a pessoa toca no que vale. **A IA só lê:** a legenda é o texto da pessoa, sem retoque, e a arte é desenhada no aparelho com a foto como foi tirada, porque gerar a imagem de novo poderia mudar o produto anunciado. O nome do proprietário não é enviado.
- **O que o publicador não deixa acontecer:** post com preço diferente do da planilha não entra na agenda, nem quando alguém manda, e a conferência se repete no servidor; texto ou foto que parece ser de outra bike é perguntado antes; bike vendida ou com valor alterado depois de agendada não é anunciada; e um post não sai duas vezes, porque o identificador dele é gravado antes de publicar e, se a resposta se perder, a rodada seguinte pergunta ao Instagram se ele já saiu.
- **Anunciar em todos os lugares:** as fotos e a descrição entram uma vez só. O app mostra, para cada lugar (site, Mercado Livre, Semexe, OLX, Marketplace e grupos de WhatsApp), o preço que faz a loja receber o valor da planilha depois da taxa, e o texto pronto, sem preço nem contato onde eles não podem ir. No site ele cria o produto como rascunho pela API da Shopify; no Mercado Livre consulta a tarifa na hora e publica; nos que não têm API utilizável entrega título, preço, texto e fotos para copiar. Quando a bike é fechada, o site e o Mercado Livre saem do ar sozinhos e o app lista de onde tirar à mão. Se as fotos ou o texto mudam depois, o app troca no site (entram as novas, e só então saem as antigas) e deixa marcado cada lugar que ainda está com as de antes.
- **A conta do preço não usa número quebrado:** tudo em centavos inteiros, taxa em centésimos de por cento, `teto((valor + fixo) × 10000 / (10000 − taxa))`, arredondado sempre para cima. O desconto é conferido no preço final, e, se a loja fosse receber um centavo a menos do que o valor da planilha, o app recusa. Sem taxa cadastrada não há preço: ele pede a taxa em vez de supor uma. O preço que vai para o anúncio tem de ser o mesmo que a pessoa viu na tela.
- **Da entrada direto para o anúncio:** ao registrar uma bicicleta, a tela de pronto oferece "Anunciar agora". O anúncio já abre com as fotos da entrada, o preço e os dados do registro e o próximo dia livre, sem escolher nada de novo. O que foi escrito nas observações também conta: grupo, rodas, freios e "toda revisada" já vêm preenchidos, marcados para conferir. O texto das observações em si nunca vai para o anúncio nem para a IA, porque ali pode ter recado da loja, telefone ou o mínimo que o dono aceita.
- **Vendeu, some de todo lugar:** além de tirar do ar o que ele mesmo publicou, o app procura no site e no Mercado Livre os anúncios da mesma bike feitos fora dele, compara nome e preço e mostra cada um com foto e link. Só sai do ar o que a pessoa confirmar, e sai pausado, nunca apagado: se a venda cair, a ficha põe de volta. Para os lugares sem API, a mesma folha lista onde conferir à mão.
- **Dias fixos:** a loja marca os dias da semana e a hora em que anuncia, e cada bike nova já vem no próximo horário livre, com outros três à vista para trocar. O calendário mostra os horários que ainda estão vagos, e as curiosidades fogem deles.
- **Agenda de posts:** um calendário com a capa do que sai em cada dia, que abre na semana de hoje e mostra cinco semanas para a frente. Tocar num dia mostra os posts dele e agenda um novo já com o dia preenchido. Para remarcar: arrastar a capa no computador, ou "Alterar data" e tocar no dia novo no celular; vale para todas as redes do post de uma vez, com Desfazer. Um X em cada post cancela, com confirmação, e avisa quando ele já saiu em alguma rede. "Publicar agora" manda na rodada seguinte, em uns cinco minutos, e o que já saiu pode ser postado de novo com um toque. Funciona também só pelo teclado.
- **Oficina de posts:** uma tela com duas abas, Anúncio e Curiosidades. O que já vem resolvido (textos da arte, onde e quando sai) fica numa linha fechada que diz o que vai acontecer, e a linha abre sozinha quando falta alguma coisa. No computador, a arte fica parada à esquerda enquanto os campos rolam. Em cada uma a pessoa marca onde o post sai (Instagram, Facebook, site e Mercado Livre, ou todos de uma vez), e a escolha fica lembrada no aparelho. Instagram e Facebook saem na hora marcada, com o app fechado; site e Mercado Livre entram no ar no toque, com o preço de cada um à vista. Com o site marcado, ele vem primeiro: o app publica a bike, confere se a página abriu com o preço certo, põe o link na descrição e só então agenda as redes; se o site falhar, nada é agendado. Antes de agendar, o app mostra o que falta na descrição (preço, tamanho, ano, nota fiscal, link) e completa com um toque. A prévia mostra as fotos e o ponto em que o Instagram corta o texto. Cada rede é uma linha própria na agenda: se uma falha, as outras saem do mesmo jeito.
- **Posts de curiosidade:** carrossel quadrado com 26 artes próprias, todas na paleta da loja, montadas no aparelho, sem imagem gerada por IA, em cinco grupos: com pessoas, na rua e na estrada, bike e oficina, texto e formas, e com a foto escolhida pela pessoa. Quase toda arte tem outras combinações de cor (vermelho, preto e branco), a um toque. As artes aparecem numa fila de miniaturas já com o assunto montado, as sugeridas primeiro; Ver todas abre a lista por grupo, Sortear troca arte e cor de uma vez, e a seta ao lado desfaz. Tocar no título ou no texto da arte abre o campo dele. Todo assunto serve em toda arte: a peça aparece inteira, ou é uma que se reconhece pela metade. São 23 assuntos já escritos, com a fonte: três aparecem por vez, e Ver todos os assuntos mostra a lista, separada entre publicados e não publicados. Depois deles, a IA propõe outros olhando o mês, o estoque (sem preço) e o que já foi postado. Assunto usado sai da lista, e volta se o post falhar ou for cancelado. Para virar texto, a IA pesquisa na internet, e ele só é aceito se a fonte citada tiver aparecido mesmo na busca. Quem agenda é sempre uma pessoa.
- **Resumo do mês** (vendas, receita e comissão pela mesma regra de faixas da `vw_vendas`), indicação de quando os dados foram lidos, e atualização automática ao voltar para o app.
- **Internet ruim faz parte do uso:** cada envio leva uma chave, e o servidor reconhece a repetição quando a resposta se perde no caminho, sem gravar duas vezes. O cadastro em andamento fica guardado no aparelho se o celular fechar o app, e o anúncio pela metade também, com as fotos, por três dias.
- **Menu lateral e configurações:** no celular, uma gaveta; no computador, uma coluna que os três riscos recolhem, com o conteúdo e o logo deslizando junto, para dar a largura toda à página. Cada pessoa escolhe o tema (automático, claro ou escuro) e a página em que o app abre, e a escolha fica no aparelho e na conta Google dela: um aparelho novo já abre do mesmo jeito.
- **Cada tela cabe na janela:** início, agenda, dashboard, estoque e configurações não rolam a página, do celular pequeno ao monitor grande; quando a lista é longa, só ela rola. Os formulários rolam no celular, porque são de preencher. O logo no topo volta ao início de qualquer tela.
- **Com arte ou sem arte:** o Mercado Livre recusa foto com texto, logo ou moldura, então para lá vão sempre as fotos cruas. Nos outros lugares, a escolha é por lugar e fica guardada. O post também pode sair só com a foto.
- **Contas conectadas pelo próprio app:** em Configurações, Contas, quem edita a planilha cola a chave de cada serviço. O app faz uma chamada de verdade, que não publica nem gasta nada, e só guarda a chave se ela funcionar. A chave não volta para a tela. Uma vez por dia o publicador confere todas, e a que caiu aparece no início antes de um post falhar.
- **Histórico da loja:** entradas, vendas, retiradas e correções por dia, da mais nova para a mais antiga, com a foto da bike e filtro por tipo. Na correção aparecem quem mudou, o valor de antes e o de depois.
- **Aviso por e-mail:** se um post não sair, uma bike vender num site, uma conta cair, o acesso ao Instagram parar de ser renovado, o publicador parar ou a cópia de segurança atrasar, sai um e-mail, uma vez por problema. Em Configurações dá para escolher até cinco endereços ou desligar; sem escolha, vai para quem ligou o publicador. Quem percebe que o publicador parou é um segundo acionador, de hora em hora.
- **Cópia de segurança:** uma vez por dia, de madrugada, a planilha inteira é copiada para o Google Drive da conta que ligou o publicador. Ficam as 30 últimas: depois disso a mais antiga é regravada. Fórmula vira o valor que mostra. A lista, com a data de cada uma, está em Configurações.
- **Preço num lugar só:** em Alterar preço, na ficha da bike, o app mostra antes o que vai mudar e depois troca o valor na planilha, na descrição, nos posts agendados e nos anúncios que têm API. O que só uma pessoa resolve (Semexe, OLX, parcela escrita na legenda, arte de promoção) aparece numa lista. Corrigir o preço pelo registro oferece o mesmo.
- **Vídeo da curiosidade:** o mesmo assunto, em qualquer das 26 artes, vira um MP4 em pé (1080 por 1920), com o texto entrando linha por linha e o desenho em movimento. É gravado no aparelho, sem servidor, e sai sem som: a música se põe no Instagram. Pede iPhone com iOS 16.4 ou mais novo, ou Chrome.
- **Arte de “Vendida”:** ao fechar a venda, ou na ficha de uma bike vendida, a foto dela em preto e branco na arte da loja, com descrição pronta, sem preço e sem nomes. Salva no aparelho, agenda ou publica. Venda desfeita cancela o post.
- **Enviar para cliente:** na ficha da bike, a arte e a mensagem com os dados, o preço e o link do site da loja, prontas para o WhatsApp. O link só entra se a bike estiver no site com o mesmo preço da planilha.
- **Meta do mês:** definida em Configurações para a loja toda. Sem ela, o Dashboard usa a média dos meses fechados.
- **Um desenho só, com regra:** os cantos têm quatro nomes (painel, campo, miniatura e gráfico) e nenhum valor solto; o que fica dentro de outro acompanha a curva de fora. Os painéis se separam pelo tom, sem contorno em volta, e a linha fina aparece só entre itens de lista. Letra de uma família, numa escala de tamanhos; cinza neutro e o vermelho da marca como única cor, cheio só no botão que conclui a tela. O teste da tela recusa o que sair disso.
- **Tela de abertura própria:** o "O" do logo é a roda de trás da bicicleta, e os raios giram nele enquanto a planilha é lida. Se a leitura falha, a mesma tela diz por quê e deixa tentar de novo. A página do atalho, com o ícone da loja, usa a mesma abertura.

> [!WARNING]
> **Dados 100% fictícios.** As capturas abaixo foram feitas com o app rodando sobre uma **base simulada, sem nenhum dado da loja**: os nomes de proprietários (como "Eduardo Dias" ou "Larissa Marques"), os telefones, os valores e as datas são **inventados** e não correspondem a clientes nem a vendas reais. As fotos das bikes são as que a loja já publica no próprio site.

<p align="center">
  <img src="docs/app/inicio_computador.png" width="820" alt="Tela inicial no computador (dados fictícios)">
</p>
<p align="center">
  <img src="docs/app/computador.png" width="820" alt="Painel no computador, com o menu lateral (dados fictícios)">
</p>
<p align="center">
  <img src="docs/app/oficina_computador.png" width="820" alt="Oficina de posts no computador: a arte, as fotos e a descrição (dados fictícios)">
</p>
<p align="center">
  <img src="docs/app/clientes_computador.png" width="820" alt="Clientes no computador: a lista e a ficha ao lado (dados fictícios)">
</p>
<p align="center">
  <img src="docs/app/inicio.png" width="200" alt="Tela inicial (dados fictícios)">
  <img src="docs/app/agenda.png" width="200" alt="Agenda de posts (dados fictícios)">
  <img src="docs/app/painel.png" width="200" alt="Dashboard, visão geral (dados fictícios)">
  <img src="docs/app/menu.png" width="200" alt="Menu lateral no celular (dados fictícios)">
  <img src="docs/app/estoque.png" width="200" alt="Estoque (dados fictícios)">
  <img src="docs/app/entrada.png" width="200" alt="Registro de entrada (dados fictícios)">
</p>
<p align="center">
  <img src="docs/app/ficha_bike.png" width="200" alt="Ficha da bike (dados fictícios)">
  <img src="docs/app/enviar_cliente.png" width="200" alt="Enviar a bike para um cliente (dados fictícios)">
  <img src="docs/app/alterar_preco.png" width="200" alt="Alterar o preço em todos os lugares (dados fictícios)">
  <img src="docs/app/mensagem.png" width="200" alt="Mensagem pronta para o dono (dados fictícios)">
  <img src="docs/app/historico.png" width="200" alt="Histórico da loja (dados fictícios)">
  <img src="docs/app/ficha_proprietario.png" width="200" alt="Ficha do cliente (dados fictícios)">
  <img src="docs/app/correcao.png" width="200" alt="Correção de registro (dados fictícios)">
  <img src="docs/app/busca.png" width="200" alt="Busca de proprietário (dados fictícios)">
  <img src="docs/app/revisao_parados.png" width="200" alt="Revisão dos parados (dados fictícios)">
</p>
<p align="center">
  <img src="docs/app/oficina.png" width="200" alt="Oficina de posts no celular (dados fictícios)">
  <img src="docs/app/curiosidade.png" width="200" alt="Post de curiosidade no celular (dados fictícios)">
  <img src="docs/app/clientes.png" width="200" alt="Clientes no celular (dados fictícios)">
  <img src="docs/app/configuracoes.png" width="200" alt="Configurações (dados fictícios)">
  <img src="docs/app/contas.png" width="200" alt="Contas conectadas ao app (dados fictícios)">
  <img src="docs/app/estoque_escuro.png" width="200" alt="Painel de estoque no modo escuro (dados fictícios)">
</p>
<p align="center"><sub><b>Dados fictícios</b> · Início no computador · Dashboard no computador · Oficina no computador · Clientes no computador · Início · Agenda · Dashboard · Menu · Estoque · Entrada · Ficha da bike · Enviar para cliente · Alterar preço · Mensagem para o dono · Histórico · Ficha do cliente · Correção de registro · Busca · Revisão dos parados · Oficina · Curiosidade · Clientes · Configurações · Contas · Modo escuro</sub></p>

## O assistente

Uma tela do app responde em português: quanto se vendeu num mês, o que está parado há mais tempo, qual categoria mais sai. Quem responde sai da chave configurada: Claude se existir `ANTHROPIC_API_KEY` nas propriedades do script, NVIDIA NIM enquanto só houver a dela. A mesma chave da Anthropic liga a leitura de fotos do post. A rotina `testarConfiguracao` **calcula o gabarito chamando as próprias ferramentas**, em vez de comparar com números fixos que envelheceriam. Ela também confirma que o usuário do assistente é barrado na tabela de proprietários *pelo banco*: só conta como bloqueio um erro 401/403 vindo do Postgres, não qualquer falha.

## Dashboard (Power BI)

Quatro páginas (visão geral, financeiro, estoque e segmentação) com o modelo lendo das views.

> [!WARNING]
> **Base de demonstração, não os dados da loja.** Os painéis abaixo leem uma base gerada por `demo/gerar_dados_demo.py`:
> - **Nomes de clientes são fictícios**, com um mapa consistente, para que o ranking de proprietários continue fazendo sentido.
> - **Valores em R$ foram alterados** (escala reduzida e ruído por item): **nenhum valor abaixo é o faturamento, a meta ou o estoque real** da Cairo Special Bikes.
> - **Datas, status, marca e categoria seguem a estrutura real.** Não identificam ninguém e são o que sustenta a análise da janela confiável.
>
> Os parâmetros da anonimização não são versionados, e o script recusa rodar sem eles: publicados, tornariam a alteração dos valores reversível.

**Visão Geral** <sub>· base de demonstração: nomes fictícios, valores alterados</sub>
![Visão Geral — base de demonstração](docs/Visao_Geral.png)

**Financeiro** <sub>· base de demonstração: nomes fictícios, valores alterados</sub>
![Financeiro — base de demonstração](docs/Financeiro.png)

**Estoque** <sub>· base de demonstração: nomes fictícios, valores alterados</sub>
![Estoque — base de demonstração](docs/Estoque.png)

**Segmentação de produtos** <sub>· base de demonstração: nomes fictícios, valores alterados</sub>
![Segmentação — base de demonstração](docs/Segmentacao_Produtos.png)

### Modelo de dados

![Diagrama do banco](docs/diagrama_banco.png)

`docs/dados_exemplo.xlsx` traz uma planilha com a mesma arquitetura, com nomes e valores **anonimizados e embaralhados**. `consultas.sql` reúne *queries* de apoio: buscas, clientes, estoque, ticket médio e receita.

---

## Testes e verificação

| Camada | O que roda | Quando |
|---|---|---|
| Parsers (`pipeline/test_transform.py`) | 58 casos com os formatos reais que já quebraram a base | antes de toda carga, no GitHub Actions |
| Pós-carga (`pipeline/verificar.py`) | contagem banco × planilha por tabela, total mensal implausível, venda sem valor ou sem data | depois de toda carga; falha o job |
| Pipeline inteiro (`pipeline/test_pipeline.py`) | 29 casos em que a carga roda do começo ao fim contra uma planilha e um banco de mentira: aba que não abre, coluna renomeada, número repetido, linha apagada que ainda tem venda, internet que cai no meio. Ou o banco fica igual à planilha, ou a execução termina em erro dizendo o quê; nome e telefone de cliente nunca aparecem no registro, que é público | antes de toda carga, no GitHub Actions |
| Carga (`pipeline/test_load.py`) | 5 casos contra um Supabase simulado: dono apagado da planilha, registro que ainda o referencia, falha no meio da carga | antes de toda carga, no GitHub Actions |
| App (`appsscript/teste_formulario.js`) | 80 casos contra uma planilha falsa em memória: dados que alimentam o painel, leitura de valores digitados como texto, correção de registros, desfazer, conferência e a validação de entradas malformadas (valor, data, status, fórmula na célula, dono duplicado), incluindo conflito de edição e histórico, repetição do mesmo envio depois de uma queda de internet e falha no meio da gravação, dois itens com o mesmo número na planilha. O projeto, a planilha e a loja ficam em três fusos diferentes de propósito, e todos os arquivos precisam dizer a mesma versão | `node appsscript/teste_formulario.js` |
| Servidor do app (`appsscript/teste_servidor.js`) | 143 casos contra uma planilha que se comporta como a do Google nos piores dias: aba cheia, lista suspensa que recusa o valor, célula protegida, coluna renomeada, texto que vira data, gravação cortada em cada uma das chamadas, pessoa que só pode ver, produto apagado por fora, resposta que se perde no caminho e duas pessoas mexendo na mesma bike. Cada função que a tela chama recebe 24 entradas tortas. Fórmula digitada num campo entra como texto. Ou a gravação entra inteira, ou nada muda | `node appsscript/teste_servidor.js` |
| Assistente (`appsscript/teste_agente.js`) | 17 casos sem rede: conversa longa, nova tentativa quando o provedor falha, token vencido, limites das consultas | `node appsscript/teste_agente.js` |
| Posts (`appsscript/teste_instagram.js`) | 147 casos contra um Instagram e um Facebook de mentira, a fila inteira repetida com o token de cada um dos dois logins da Meta: resposta perdida depois de publicar, uma rede que falha sem segurar a outra, fonte que a IA inventou, contêiner apagado, token vencido, bike vendida ou valor alterado antes da hora, post trocado no mesmo minuto em que o antigo sai, acionador parado, link do site que não é da bike | `node appsscript/teste_instagram.js` |
| Anúncios (`appsscript/teste_canais.js`) | 443 casos contra uma Shopify e um Mercado Livre de mentira: a conta do preço comparada com uma busca exaustiva em inteiros, leitura de taxa e de valor, texto de cada lugar, resposta perdida depois de publicar, tarifa que muda, token de uso único, duas pessoas publicando ao mesmo tempo, fotos trocadas depois de publicar, chaves que não podem aparecer na tela | `node appsscript/teste_canais.js` |
| Contas (`appsscript/teste_contas.js`) | 80 casos contra seis serviços de mentira: chave errada que não pode ser guardada, chave que não pode voltar para a tela nem aparecer em mensagem de erro, quem pode ligar e desligar, conta que caiu, permissão da Shopify que falta dita pelo nome, acionador que não pode duplicar, arquivo que ficou numa versão antiga | `node appsscript/teste_contas.js` |
| Fichas (`appsscript/teste_fichas.js`) | 82 casos: foto do site que não é da bike, foto tirada por um aparelho enquanto outro troca a capa, foto e comprador que somem quando a entrada ou a venda é desfeita, telefone que não pode aparecer na lista, aviso que não pode se repetir nem ir para endereço torto | `node appsscript/teste_fichas.js` |
| Anúncios de fora (`appsscript/teste_fora.js`) | 46 casos: anúncio parecido que é de outra bike, lista pública atrasada, bike ainda em estoque que não pode sair do ar, anúncio de outra bike recusado mesmo que alguém o marque, um lugar que falha sem segurar o outro, pôr de volta quando a venda cai, e os dias fixos com hora ou dia tortos | `node appsscript/teste_fora.js` |
| Rotina da loja (`appsscript/teste_rotina.js`) | 39 casos: cópia de segurança cortada em cada chamada, regravada depois da trigésima, com fórmula e com o Drive cheio; publicador parado que vira um e-mail só; preço alterado em todos os lugares, com resposta perdida, site fora do ar e outra pessoa mudando junto; link do site que não é da bike | `node appsscript/teste_rotina.js` |
| Descrições (`appsscript/teste_descricao.js`) | 347 casos com trechos de anúncios que a loja já publicou: cada campo lido do texto corrido e do texto em ficha, o preço da bike separado de parcela, preço antigo e valor de compra, a ordem das peças na hora de escrever, o texto e as fotos que são de outra bike e o que impede o post de ser agendado | `node appsscript/teste_descricao.js` |
| Mercado Livre (`appsscript/teste_mercadolivre.js`) | 66 publicações nas 14 categorias reais de bike e peça, copiadas da API pública: campo obrigatório, lista fechada, sugestão, número, código de barras | `node appsscript/teste_mercadolivre.js` |
| Segurança do app (`appsscript/teste_seguranca.js`) | 3.375 chamadas às 75 funções que o navegador alcança, como estranho com o link, como leitor e como editor: chave que não pode voltar em resposta nem em erro, estranho que não pode ver dado, gastar a conta da loja nem mudar configuração, leitor que não pode publicar | `node appsscript/teste_seguranca.js` |
| Desastre (`appsscript/teste_desastre.js`) | 26 ensaios com anúncios no ar e post marcado: aba apagada ou renomeada, coluna renomeada, linhas apagadas, situação em branco. Nada sai do ar, nenhum post é cancelado, nenhuma foto é apagada, e tudo volta quando a planilha volta | `node appsscript/teste_desastre.js` |
| Tela (`appsscript/teste_tela.js`) | 132 regras lidas no próprio arquivo, sem navegador: nada que o Google corte ao servir a página, todo botão e toda chamada ao servidor com função existente, todo texto da arte com letra carregada, nenhuma resposta atrasada do servidor fecha a tela que a pessoa abriu depois, leitura que falha com botão de tentar de novo, foto com a resposta perdida que não entra duas vezes, nenhum resto de teste | `node appsscript/teste_tela.js` |
| Anúncios (`testarCanais`) | conferência das chaves e permissões contra os serviços de verdade, sem publicar nada | ao ligar as contas |
| Assistente (`testarConfiguracao`) | papel do token, bloqueio da tabela pelo banco, e 4 perguntas com gabarito calculado pelas ferramentas | antes de liberar uma versão |
| Tudo acima | os testes do app e do pipeline | a cada envio, no GitHub Actions (`testes.yml`) |
| Segurança (`sql/seguranca.sql`) | consulta final que lista, objeto a objeto, RLS e quem consegue ler | ao aplicar o script |

---

## Stack

**Python** (pandas, gspread, requests) · **PostgreSQL / Supabase** (views, RLS, papéis, PostgREST) · **Google Apps Script** (app web e assistente) · **Power BI** (DAX, modelo em `.pbip`) · **GitHub Actions** (agendamento e CI) · **API da Anthropic / NVIDIA NIM** (modelo do assistente, com *tool use*)

## Como rodar

```bash
pip install -r requirements.txt
cp .env.example .env                 # SUPABASE_URL, SUPABASE_KEY, SHEET_ID, GOOGLE_CREDENTIALS

cd pipeline
python test_transform.py             # testes dos parsers (sem rede)
python main.py                       # extract → transform → load → verificar

python test_load.py                  # testes da carga (sem rede)
python test_pipeline.py              # o pipeline inteiro contra planilha e banco de mentira
node ../appsscript/teste_formulario.js   # testes do servidor do app (sem rede)
node ../appsscript/teste_servidor.js     # gravação cortada, planilha mexida, entradas tortas (sem rede)
node ../appsscript/teste_agente.js       # testes do assistente (sem rede)
node ../appsscript/teste_instagram.js    # testes dos posts (sem rede)
node ../appsscript/teste_canais.js       # testes dos anúncios e do preço (sem rede)
node ../appsscript/teste_mercadolivre.js # categorias reais do Mercado Livre (sem rede)
node ../appsscript/teste_seguranca.js    # ataque às funções públicas (sem rede)
node ../appsscript/teste_desastre.js     # planilha quebrada com anúncios no ar (sem rede)
node ../appsscript/teste_contas.js       # testes das contas ligadas ao app (sem rede)
node ../appsscript/teste_fichas.js       # testes das fotos, da ficha e dos avisos (sem rede)
node ../appsscript/teste_fora.js         # testes dos anúncios de fora e dos dias fixos (sem rede)
node ../appsscript/teste_rotina.js     # cópia de segurança, avisos, preço, meta e link do site (sem rede)
node ../appsscript/teste_descricao.js    # testes de ler e escrever as descrições (sem rede)
node ../appsscript/teste_tela.js         # regras da tela (sem rede e sem navegador)
```

Banco: rodar `sql/views.sql`, `sql/seguranca.sql` e, para os posts, `sql/posts.sql` no SQL Editor do Supabase (os três são idempotentes). App: colar os arquivos de `appsscript/` num projeto do Apps Script ligado à planilha e publicar como app da Web, executando como o usuário que acessa.

Dois ajustes que o código não faz sozinho:

- **Supabase, Authentication:** deixar "Allow new users to sign up" desligado. O assistente entra com um usuário criado à mão, e o papel `authenticated` lê as views internas; com o cadastro aberto, quem tivesse a chave pública poderia criar uma conta e ler também.
- **GitHub Actions:** em repositório público, o GitHub desliga o agendamento depois de 60 dias sem alteração. Se a carga parar, reativar em Actions, Cairo Bikes Sync, Enable workflow.

### Ligar as contas

1. Rodar `sql/posts.sql` no Supabase (cria a pasta pública das fotos).
2. No editor do Apps Script, rodar `prepararTudo` uma vez: autoriza o app, cria as abas `Posts`, `Taxas`, `Kits` e `Anúncios`, liga o publicador (a cada 5 minutos), faz a primeira cópia de segurança e escreve no registro o que ainda falta.
3. No app, em **Configurações, Contas**, tocar em cada conta e colar a chave. Os passos para conseguir cada uma estão na própria tela.
4. Em **Configurações, Canais**, cadastrar a taxa do Mercado Livre e da Semexe.

As chaves ficam nas propriedades do script, nunca no código. O que não tiver chave continua funcionando como texto e imagem prontos para copiar.

| Conta | Propriedades | De onde vem |
|---|---|---|
| Pasta das fotos | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `AGENTE_EMAIL`, `AGENTE_SENHA` | as mesmas do assistente |
| Inteligência artificial | `ANTHROPIC_API_KEY` | Console da Anthropic |
| Instagram | `INSTAGRAM_TOKEN` | painel da Meta, na conta da loja. Serve o token do login do Instagram, que o app renova sozinho, ou o do login do Facebook, com o portfólio empresarial da loja |
| Facebook | `FACEBOOK_PAGINA`, `FACEBOOK_TOKEN` | o número da Página e o token dela, com `pages_manage_posts` e `pages_read_engagement` |
| Site da loja | `SHOPIFY_LOJA`, `SHOPIFY_CLIENT_ID`, `SHOPIFY_CLIENT_SECRET` | aplicativo no Dev Dashboard da Shopify, com `write_products`, `write_files`, `write_inventory`, `read_locations` e `write_publications`. Permissão marcada depois precisa ser aprovada na loja |
| Mercado Livre | `ML_APP_ID`, `ML_SECRET`, `ML_RETORNO` | aplicativo no Mercado Livre Developers; o app já mostra o endereço de retorno para copiar |

O que falta provar em uso real: Facebook, Shopify, Mercado Livre e Anthropic foram testados só com servidores de mentira. As consultas à Shopify foram validadas contra o esquema oficial da versão 2026-10, e as chamadas da Meta contra a documentação. A versão 24.0 da API da Meta vale até 18/02/2028; antes disso, trocar em `IG_API` e `FB_API` (`Instagram.gs`). O frete não entra na conta do preço.

## Estrutura

```
pipeline/
├── extract.py · transform.py · load.py   → as três etapas
├── verificar.py                          → invariantes pós-carga; falha alto
├── main.py                               → orquestração
├── test_transform.py · test_load.py      → testes dos parsers e da carga
├── test_pipeline.py                      → a carga inteira contra planilha e banco de mentira
├── correcoes.csv · aplicar_correcoes.py  → correções na fonte, auditáveis (dry run por padrão)
└── normalizar_dominios.py · sincronizar_status.py · comparar_meses.py · ...

sql/
├── views.sql        → a camada semântica e quem lê cada view
├── seguranca.sql    → RLS, privilégios padrão, conferência
└── posts.sql        → a pasta pública de onde o Instagram busca as fotos

appsscript/
├── Formulario.gs / .html   → o app de campo
├── Agente.gs               → o assistente e suas ferramentas
├── Instagram.gs            → descrição, fotos, agenda e publicação dos posts
├── Curiosidades.gs         → textos dos posts de curiosidade, prontos ou escritos pela IA com fonte
├── Canais.gs               → preço por lugar, anúncios, Shopify e Mercado Livre
├── Fichas.gs               → foto de cada bike, contato do dono, comprador, avisos por e-mail e cópia de segurança
├── Contas.gs               → ligar, conferir e desligar as contas pelo app; o publicador; prévia do perfil; registro de erros
├── Codigo.gs               → ID automático e sincronismo de status na planilha
├── teste_formulario.js     → testes do servidor do app
├── teste_servidor.js       → gravação cortada no meio, planilha mexida, entradas tortas
├── teste_google.js         → o Google de mentira que os testes usam
├── teste_agente.js         → testes do assistente
├── teste_instagram.js      → testes dos posts e das curiosidades
├── teste_canais.js         → testes dos anúncios e do preço
├── teste_mercadolivre.js   → publicar nas categorias reais do Mercado Livre
├── teste_seguranca.js      → ataque às funções públicas
├── teste_desastre.js       → planilha quebrada com anúncios no ar
├── teste_contas.js         → testes das contas ligadas ao app
├── teste_fichas.js         → testes das fotos, da ficha e dos avisos
├── teste_fora.js           → testes dos anúncios de fora e dos dias fixos
├── teste_rotina.js         → testes da cópia de segurança, dos avisos, do preço e da meta
├── teste_descricao.js      → testes de ler e escrever as descrições
├── teste_fuso.js           → o relógio dos testes, com fusos de verdade
└── teste_tela.js           → regras da tela que nenhum outro teste enxerga

demo/gerar_dados_demo.py    → base de demonstração do Power BI (nomes fictícios, valores alterados)
.github/workflows/sync.yml    → testes + pipeline, agendado a cada 2h
.github/workflows/testes.yml  → testes do app e do pipeline a cada envio
```

---

### Se a planilha quebrar

O app não toma decisão sobre planilha com defeito: anúncio só sai do ar, e post só é cancelado, quando a situação da bike está escrita como Vendido ou Retirado. Bike que some da planilha vira aviso no app e por e-mail.

1. **Aba, coluna ou linhas apagadas:** na planilha, Arquivo, Histórico de versões, Ver histórico de versões. Abrir a última versão certa e tocar em Restaurar. Coluna ou aba renomeada: só voltar o nome.
2. **Planilha inteira apagada:** no Google Drive, Lixeira, Restaurar. Ela fica lá por 30 dias. O app volta junto, porque o código mora dentro dela.
3. **Planilha perdida de vez:** o Supabase guarda as quatro abas da operação, copiadas a cada 2 horas. Exportar cada tabela em CSV e colar numa planilha nova, com os cabeçalhos da lista `ESSENCIAIS` de `pipeline/extract.py`. As abas `Posts`, `Kits`, `Anúncios`, `Taxas`, `Fotos` e `Compradores` não estão no Supabase: por isso vale a cópia do passo 5.
4. **Depois de voltar:** abrir o app. Os avisos somem sozinhos em alguns minutos.
5. **Prevenir:** uma vez por mês, Arquivo, Fazer uma cópia. As chaves das contas não vão na cópia: guardar em lugar seguro de onde cada uma foi tirada.

## Histórico de versões

| Versão | Data | Destaques |
|---|---|---|
| **v5.9.0** | jan/2027 | Revisão de todas as telas e das conexões. Contas: o Facebook acha a Página pelo token, avisa se falta permissão ou se o token vence, e cada recusa da Meta, da Shopify e do Mercado Livre diz o que corrigir; a lista mostra a conta conectada e a validade do token. Textos da interface revistos no vocabulário de software comum. Ajustes de alinhamento no Estoque, na Agenda, nas Configurações, nos anúncios e nas janelas menores. |
| **v5.8.1** | jan/2027 | Correções achadas numa rodada de testes, agora também no motor do Safari. Logo legível em todas as cores e fora do texto nas artes Gigante, Pista, Sala, Trilha e Adesivos. Na arte de vendida, foto que não abre sai da lista com aviso e a mesma foto pode ser escolhida de novo. Vídeo que o aparelho não consegue mostrar continua podendo ser salvo. |
| **v5.8.0** | jan/2027 | Vídeo da curiosidade: o carrossel vira um vídeo em pé, com o texto entrando e o desenho em movimento, gravado no próprio aparelho, para Reels e Stories. Arte de “Vendida”: ao fechar a venda, ou pela ficha da bike, o app monta o post com a foto em preto e branco e a descrição, para salvar, agendar ou publicar; se a venda for desfeita antes, o post é cancelado |
| **v5.7.0** | dez/2026 | Curiosidades: seis artes novas (Conversa, Turma, Número, Adesivos, Mapa e Blocos), cores para escolher em cada arte, fila de miniaturas, Sortear com volta, artes por grupo, lista de todos os assuntos e toque no texto da arte para editar. Treze assuntos novos com fonte. As pessoas dos quadrinhos passam a ser desenhos de ilustrador |
| **v5.6.6** | dez/2026 | Arte de quadrinhos: rostos sem óculos redesenhados e contorno em volta da peça vista de perto. Quadro do Muro sem corte em cima e gato visível na Chuva |
| **v5.6.5** | dez/2026 | Artes de curiosidade sem figura repetida dentro do carrossel: na HQ cada quadrinho tem outra cena e outro rosto, e nas demais artes mudam a cada tela as pessoas, as poses, os bichos, os objetos e a paisagem |
| **v5.6.4** | dez/2026 | Artes de curiosidade com montagem própria: cada uma das 20 tem o texto, a cena e a peça em lugares diferentes, a cena muda de uma tela para outra, e a peça que se repete no carrossel aparece de perto |
| **v5.6.3** | dez/2026 | Gráfico da receita do mês em linha, de um dia de venda ao outro, no lugar da escada |
| **v5.6.2** | dez/2026 | Setinha de voltar em todas as telas, menos no Início: volta para a tela anterior. Nas janelas abertas uma sobre a outra, a seta volta para a de trás e o X fecha todas. O voltar do Android faz o mesmo que a seta |
| **v5.6.1** | dez/2026 | Dashboard: título em todo número e em todo gráfico, nas quatro páginas e em cada aba do celular. O link para a lista completa fica ao lado do título |
| **v5.6.0** | dez/2026 | Enviar para cliente: arte e mensagem com o link do site, prontas para o WhatsApp. Alterar preço num lugar só: planilha, descrição, posts agendados e anúncios com API. Meta do mês definida pela loja. Cópia de segurança diária, com as 30 últimas guardadas. E-mail quando o publicador para, a cópia atrasa ou o acesso ao Instagram deixa de ser renovado |
| **v5.5.11** | dez/2026 | Dashboard redesenhado depois de um estudo de leitura de dados: receita do mês dia a dia contra o mês anterior e a meta, meses em linhas com a média, estoque em fotos por tempo na loja, marcas em tabela com barras. Saem a roda-medidor, as texturas e a grade de cartões iguais. Os números e as regras são os mesmos. Só o `Formulario.html` mudou |
| **v5.5.10** | dez/2026 | Curiosidades: todo assunto funciona em toda arte. Corrente, pedal, capacete, selim, guidão, quadro, bike e pelotão, que ficavam cortados ou atrás do cenário em algumas, aparecem inteiros, e pneu, cassete e bike ganharam contorno claro nas cenas escuras. A lista de artes separa as sugeridas para o assunto. Só o `Formulario.html` mudou |
| **v5.5.9** | dez/2026 | Site primeiro: com o site marcado, a bike é publicada nele, o app confere se a página abriu com o preço certo, põe o link na descrição e só então agenda as redes; se o site falhar, nada é agendado, e tentar de novo não cria outra página. Conferência antes de agendar: preço, tamanho, ano, nota fiscal e link que faltam na descrição aparecem e entram com um toque. Prévia do post como no Instagram, com o carrossel e o corte do texto. Sete artes novas em ambientes diferentes (Muro, Chuva, Lavoura, Metrô, Subida, Ferramentas e Sala) e uma lista com as vinte em miniatura. Só `Formulario.html` e `Canais.gs` mudaram |
| **v5.5.8** | dez/2026 | Descrição colada num bloco só volta a ter linhas: nome, tamanho e ano, ficha, preço, link e texto da loja, com Desfazer; só espaço e quebra mudam, nenhuma palavra. As fotos que não são a capa saem limpas, sem fundo desfocado. Curiosidades: quatro artes novas (Foto, com uma foto de verdade, Gigante, Letra e Coluna), pneu, quadro, pelotão e capacete redesenhados, corrente inteira na Oficina, cenas mais limpas e o logo só na capa e no convite. Só o `Formulario.html` mudou |
| **v5.5.7** | dez/2026 | Revisão com o Google lento, caído ou com a resposta perdida, e com medição do que nenhum teste executava. Foto não entra duas vezes quando a internet cai no envio. Toda tela que não carrega mostra o motivo e o botão Tentar novamente. A busca só diz que não encontrou depois de procurar em tudo. Resposta atrasada não apaga a nova. Prévia do perfil aberta cedo carrega quando a agenda chega. Erros guardados no aparelho são enviados na abertura seguinte. Falha da Shopify, da Meta, do Mercado Livre ou da pasta de fotos aparece em português e sem endereço interno |
| **v5.5.6** | dez/2026 | Fotos recomendadas na entrada (lado da transmissão, câmbio, freios, número de série e marcas de uso), com o que falta à vista e sem travar o registro; a do número de série fica na ficha, fora da capa e dos anúncios. Estoque com ordem e filtros por categoria, preço e tempo na loja, cada um com a contagem e um X para tirar. Busca única no Início: bike, cliente ou post. Andamento ao abrir, montar e enviar fotos (foto 3 de 8). Prévia do perfil do Instagram na Agenda, com os próximos posts na frente dos publicados. Registro de erros em Configurações, sem telefone, nome, endereço nem chave. Só `Formulario.html` e `Contas.gs` mudaram; 1.463 testes do app |
| **v5.5.5** | dez/2026 | Baixar as artes sem conta ligada: um ícone sobre a arte leva todas as imagens do post, na ordem. Sem conta conectada, Anunciar e Agendar ficam cinza e explicam ao toque. A descrição da curiosidade ganhou Copiar. Nas artes Oficina e Pista, a peça escolhida em Desenho passa a aparecer também na capa. Botão Nova arte ao lado das ferramentas da foto, para fazer várias bikes seguidas, e o nome é lido mesmo quando o texto não começa por Bicicleta. iPhone abre o compartilhar para salvar nas Fotos, os outros baixam. Toda chamada ao Google tem prazo: sem resposta, a tela avisa e se solta em vez de ficar em Gravando, e tentar de novo não duplica o registro. As fotos são liberadas da memória depois de usadas (dez fotos: de 268 MB para 17 MB). Se o iPhone recusar o compartilhar por demora, a folha das imagens tem Salvar imagens para todas; 1.452 testes do app |
| **v5.5.4** | dez/2026 | Simulação de Facebook, Shopify e Mercado Livre com regras e dados reais. Mercado Livre: motivo de não ter código de barras, marca fora da lista de sugestões, campo que só aceita número, marca de componente lida da planilha. Shopify: foto que falhou não trava mais a troca nem repete fotos, e vira aviso; componente não sai como bicicleta. E-mail quando a bike vendida não pôde sair do ar ou o Mercado Livre foi desconectado; 1.438 testes do app |
| **v5.5.3** | dez/2026 | Segurança e desastre: planilha com linha apagada, coluna renomeada ou situação em branco não tira mais anúncio do ar, não cancela post nem apaga foto, só avisa; as funções de conferência das contas exigem acesso; dois posts com a mesma descrição na mesma rede em menos de um dia são recusados; rascunho criado na Shopify sem resposta é encontrado; limite de 20 marcações do Instagram; roteiro de recuperação da planilha; 1.369 testes do app, mais 2.880 tentativas de invasão |
| **v5.5.2** | dez/2026 | Correções: post publicado de novo com o mesmo texto não é confundido com o antigo; cancelar um post que falhou confere antes se ele já saiu; falha passageira de um serviço não vira aviso de conta desconectada, e o aviso sai sozinho quando ela volta; e-mail de pendências não se repete em lista longa; a arte não sai sem o logo sem avisar; "Alterar fotos" abre sempre o post escolhido; o anúncio não finalizado guarda a ordem e o giro das fotos e continua salvo depois de o app ficar em segundo plano; 1.330 testes do app |
| **v5.5.1** | dez/2026 | Textos do app revistos do começo ao fim: rótulos, botões, avisos e mensagens de erro no vocabulário comum de software |
| **v5.5** | dez/2026 | Funções básicas que faltavam: o anúncio pela metade sobrevive a fechar o app; Desfazer ao tirar foto; ordem, giro e centralização das fotos; copiar e limpar a descrição; publicar agora; X no item e no proprietário escolhidos; limpar a entrada; corrigir os dados da bike e o nome do cliente; postar de novo; conversa nova no assistente. Descrição que promete link de parcelamento sem ter link é avisada; 1.319 testes do app |
| **v5.4.2** | dez/2026 | Das observações só passa para o anúncio o trecho em que todas as palavras são de peça: defeito, valor e recado ficam na planilha; 1.283 testes do app |
| **v5.4.3** | dez/2026 | Anunciar pelo Estoque com um rascunho sem bike não mistura mais os dois: o app pergunta antes. A bike escolhida tem um X para sair do anúncio, e o texto de outra bike pode ser trocado pelo dela. Só o `Formulario.html` mudou; 1.284 testes do app |
| **v5.4.4** | dez/2026 | As curiosidades terminam numa tela que convida a seguir a loja, nas nove artes. A frase é editável, fica guardada no aparelho e dá para tirar. Só o `Formulario.html` mudou; 1.285 testes do app |
| **v5.4.1** | dez/2026 | O anúncio aproveita grupo, rodas, freios e estado escritos nas observações do registro, sem levar recado da loja; 1.258 testes do app |
| **v5.4** | dez/2026 | Da entrada direto para o anúncio; bike vendida some também dos anúncios feitos fora do app, com confirmação e volta; dias e horários fixos para anunciar; 1.231 testes do app |
| **v5.3.1** | dez/2026 | Avisos por e-mail com campo para escolher quem recebe; 1.171 testes do app |
| **v5.3** | dez/2026 | Tela Clientes, com quem deixa e quem compra, busca e ficha; arte nova do anúncio, com a parede preta da loja e as rodas; X para cancelar no calendário; curiosidades com uma arte por vez e assuntos sugeridos pela IA; menu que abre e fecha deslizando. Corrigida a descrição colada que se perdia quando a leitura das fotos voltava no mesmo instante; 1.167 testes do app |
| **v5.2.2** | dez/2026 | Rodada de testes em sequência, sem função nova: operações da loja em ordem sorteada, duas pessoas ao mesmo tempo e internet caindo. Anúncio criado sem resposta do Mercado Livre é achado e cuidado pelo app; desfazer não passa por cima de uma correção feita depois; comprador e observação de uma bike não vão mais com outra; Desfazer da agenda volta a funcionar no computador; entrada desfeita tira o anúncio do ar na hora; 1.100 testes do app |
| **v5.2.1** | dez/2026 | Rodada de testes no servidor e no pipeline, sem função nova: gravação inteira ou nenhuma, mesmo se o Google cortar no meio; número de item apagado não volta para outra bike; aba cheia ganha linha sozinha; anúncio encerrado ou produto apagado por fora é percebido; quem só vê a planilha não mexe no site nem nas fotos; assistente certo acima de mil linhas; carga que para em vez de apagar; dias em loja contados pelo dia de Brasília |
| **v5.2** | dez/2026 | Rodada de testes usando o app do jeito errado, com 48 falhas corrigidas. Foto errada sai com um toque na entrada, na ficha e no post, e no computador entra arrastada ou colada; anúncio e post já guardados podem trocar de foto e de texto; post com preço diferente do da planilha não entra na agenda, e texto ou foto de outra bike é perguntado antes de sair; resposta que demora não fecha a tela que a pessoa abriu depois; dois itens com o mesmo número não se confundem; o app lê e escreve a descrição na ordem que a loja usa; 952 testes do app |
| **v5.1** | dez/2026 | O Dashboard ganha a sua caixa na tela inicial, com imagem própria e as vendas do mês: são quatro caixas, dois a dois no celular e numa fila só no computador |
| **v5.0** | dez/2026 | A bike passa a aparecer: foto em cada item (da loja, do anúncio ou do site, com conferência na dúvida) e estoque em galeria; ficha da bike com fotos, dono, anúncios e mudanças; mensagem pronta de WhatsApp para o dono e registro de quem comprou; histórico da loja inteiro, por dia; lista do que ainda não foi anunciado na Oficina; aviso por e-mail quando um post ou uma conta falha; 696 testes do app |
| **v4.9** | dez/2026 | Acabamento refeito para tirar a cara de modelo pronto: quatro cantos com nome e uma regra só, painéis que se separam pelo tom e não por contorno, cinza neutro, uma escala de letras e um seletor só no app inteiro; Início do celular com o desenho do computador, topo só com a frase e o relógio, e o aviso dentro do painel dos dias; topo do Estoque mais leve; Configurações com a linha inteira tocável; conversa sem balão na resposta; nada de travessão na tela nem no que a IA escreve, com o sinal de menos e os intervalos preservados; regra automática que recusa canto, letra ou travessão fora do padrão; 652 testes do app |
| **v4.8** | dez/2026 | Mesma margem em todas as telas, no celular e no computador, com Configurações, Histórico e Perguntar na grade das outras; posts e datas sempre no horário da loja, mesmo que o projeto ou a planilha estejam no fuso de outro país; aviso com o nome do arquivo que ficou numa versão antiga; carrossel de curiosidades que não perde mais o campo de quem começa a digitar; botões da Oficina lado a lado no computador, sem cobrir o fim dos textos; 645 testes do app |
| **v4.7** | dez/2026 | Curiosidades com nove artes na paleta da loja, pintadas aos poucos para não travar aparelho simples; relógio legível e pergunta, hora e próximo post numa linha só no Início; "Rodas" passa a se chamar Consignações no Dashboard; Instagram aceita o token dos dois logins da Meta; página à prova de corte ao ser servida pelo Google, com aviso se chegar incompleta; 640 testes do app |
| **v4.6** | dez/2026 | Tela inicial do computador refeita numa grade única: três cartões iguais, com fotos de estúdio modeladas em 3D, e a semana na largura toda; "Itens na loja" passa a se chamar Estoque |
| **v4.5** | dez/2026 | Telas que cabem na janela, sem rolar a página; logo que volta ao início; dashboard em tela fixa; contas ligadas, conferidas e desligadas pelo próprio app; fotos cruas ou com a arte por lugar, sempre cruas no Mercado Livre; post só com a foto; 556 testes do app |
| **v4.4** | dez/2026 | Refino de design e uso: agenda como tela própria, abrindo na semana de hoje; post novo com as partes resolvidas em linhas que abrem; arte e campos lado a lado no computador; lista antes dos números em Itens na loja; a IA espera todas as fotos abrirem antes de ler; 478 testes do app |
| **v4.3** | dez/2026 | Tela inicial com relógio e "O que vamos fazer hoje?" no lugar do Dashboard como abertura; agenda em calendário, com agendar pelo dia, arrastar para remarcar e as redes do mesmo post juntas; 475 testes do app |
| **v4.2** | dez/2026 | Oficina de posts: abas Anúncio e Curiosidades, escolha de onde cada post sai com "marcar todas", publicação na Página do Facebook; carrossel de curiosidades com três artes próprias, dez textos com fonte e escrita pela IA a partir de pesquisa; 469 testes do app |
| **v4.1** | dez/2026 | Anunciar em todos os lugares: preço por lugar já com a taxa, textos prontos, rascunho no site e publicação no Mercado Livre, retirada do ar ao fechar a bike, aviso quando o preço ou a tarifa muda; parcela na descrição não é mais lida como preço; 452 testes do app |
| **v4.0** | dez/2026 | Post automático no Instagram: várias fotos, bike reconhecida pela IA, arte preenchida a partir da descrição colada, aviso do que falta, agenda e publicação pela API oficial; ícones originais do modelo da loja; 115 testes do app |
| **v3.9** | dez/2026 | Post do Instagram: a arte da loja montada no app a partir da foto, com os textos lidos pela IA; assistente passa a usar a API da Anthropic quando a chave existe; 90 testes do app |
| **v3.8** | dez/2026 | Tela de abertura com a marca no lugar do esqueleto do painel; menu com um item "Dashboard" e as quatro páginas numa faixa dentro dele; página do atalho no mesmo visual; 85 testes do app |
| **v3.7** | dez/2026 | Visual mais fino: uma letra só (Figtree, em dois pesos), linhas no lugar de sombras, menu só com texto. Barras e colunas do painel com textura discreta de carbono, alumínio e aço, e o vermelho como único destaque; entradas do mês separadas em bikes e componentes; 85 testes do app |
| **v3.6** | dez/2026 | Menu lateral no lugar das duas fileiras de abas; configurações (tema, página inicial, conta, planilha) guardadas na conta de quem usa; histórico de correções na tela; 85 testes do app |
| **v3.5** | dez/2026 | Rodada de qualidade com 200 métricas medidas por teste automático: envio repetido não duplica, rascunho do cadastro, erro ao lado do campo, botão voltar do Android, leitor de tela e teclado, conversa longa no assistente. Painel em cards, cada um com um desenho do assunto (roda da meta, uma roda por consignação, trena do tempo parado), e títulos em Barlow; 84 testes do app |
| **v3.4** | dez/2026 | Painel do Power BI dentro do app, em quatro páginas; app com a identidade visual da loja (Bebas Neue, preto, prata e vermelho); valores digitados como texto lidos como no pipeline; 58 testes do app |
| **v3.3** | out/2026 | Revisão dos parados com conferência registrada; desfazer entrada e saída; resumo do mês; atualização automática; modo escuro; esqueleto de carregamento; ícone na tela inicial; rodada de QA com 16 bugs corrigidos; 46 testes do app |
| **v3.2** | set/2026 | App redesenhado; busca nos seletores; aba Estoque; ficha do proprietário; correção de registros com concorrência otimista e trilha de auditoria; conta conectada visível; 14 testes do app |
| **v3.1** | set/2026 | Correção de dois bugs de parser (milhar sem centavos, data ISO); view de vendas fechada para a chave pública; grants movidos para o `views.sql`; privilégios padrão fechados |
| **v3.0** | set/2026 | 7 views com as regras de negócio; Power BI reescrito sobre elas; RLS e papel do assistente; app de preenchimento; assistente com ferramentas; 63 células corrigidas com trilha |
| **v2.1** | set/2026 | Testes dos parsers e verificação pós-carga; cabeçalho lido por nome; autenticação centralizada |
| **v2.0** | set/2026 | Reconciliação com o controle paralelo; deleção do que saiu da fonte, com trava; deduplicação por chave; falha de lote interrompe o pipeline |
| **v1.1–1.4** | ago–set/2026 | Canal de venda padronizado; imputação de data de saída; faixa de datas 2020–2030; `consultas.sql` e diagrama do modelo |
| **v1.0** | abr/2026 | Pipeline inicial: extração, transformação, carga e agendamento a cada 2h |

---

<sub>Licença MIT. Personagens das artes Conversa, Turma e Quadrinhos: Open Peeps, de Pablo Stanley (CC0 1.0).</sub>
