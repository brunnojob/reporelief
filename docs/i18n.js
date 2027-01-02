export const messages = {
  en: {
    title: 'RepoRelief — Less upkeep. More shipping.', description: 'Turn repository maintenance into an evidence-based action plan. Try an interactive example before opening a local folder.',
    skip: 'Skip to the workbench', navigation: 'Main navigation', language: 'Language', source: 'Source ↗', support: 'Support',
    eyebrow: 'THE MAINTENANCE WORKBENCH / v1.0', headline1: 'Less upkeep.', headline2: 'More shipping.', intro: 'Turn “I’ll document it later” into a concrete plan. Find the gaps, inspect the evidence and pick your next move.',
    runDemo: 'Run sample audit ↗', openFolder: 'Open local folder', privacy: 'Try the example first. Local files stay in your browser. No account, API key or AI service.',
    workbenchLabel: 'Maintenance workbench', workbench: 'WORKBENCH', sampleMode: 'INTERACTIVE SAMPLE', localMode: 'LOCAL FOLDER', localEngine: '● LOCAL ENGINE',
    demoEyebrow: 'TRY IT BEFORE OPENING A FOLDER', demoTitle: 'A small repo. Real audit rules.', demoIntro: 'Explore this fictional repository, inspect its findings, then change the example and watch the maintenance queue update.',
    presets: 'Sample repository', presetNode: 'Node API', presetPython: 'Python API', presetDocs: 'Docs-heavy repo',
    restart: 'Restart demo ↺', guide1: 'Inspect a finding and its file evidence.', guide2: 'Apply a sample change to the in-memory files.', guide3: 'Compare the remaining findings or export the plan.',
    exampleFiles: 'Inspect the example files', selectFile: 'Choose an example file', fileContents: 'Sample file contents', sampleNote: 'Fictional source files are shown in their original English. They stay in memory and are never executed.',
    tryChanges: 'Try a change', ready: 'Ready to inspect your own repository? Select a local folder whenever you want.',
    queue: 'Maintenance queue', priority: 'Priority', all: 'All findings', high: 'High', medium: 'Medium', low: 'Low', rerun: 'Run audit again', export: 'Export plan ↓', copyMarkdown: 'Copy Markdown', downloadJson: 'Download JSON',
    limitsTitle: 'What this audit can tell you', limitsBody: 'Static rules detect missing relative Markdown targets with source lines, README sections, workflow and license files, npm script gaps, large modules, maintenance markers and matching test filenames. This is not measured test coverage or semantic dependency analysis. Generated plans need maintainer review.',
    terminal: 'BUILT FOR YOUR TERMINAL TOO', terminal1: 'One command.', terminal2: 'A smaller backlog.', cliComment: '# JSON output or a review checklist', credits: 'Open source. MIT licensed. Built by', motto: 'Evidence over guesswork.',
    files: 'Files', sourceFiles: 'Source files', testFiles: 'Test files', findings: 'Findings', status: '{count} of {total} findings shown. Heuristics only; review evidence before acting.',
    apply: 'Apply example change', applied: 'Applied', inspect: 'Inspect example evidence', progress: '{done}/{steps} changes applied · {before} initial findings → {after} remaining.',
    completed: 'No findings match the current rules in this example. This does not prove correctness or test coverage.', noFiltered: 'No findings at this priority. Choose another filter.', noFindings: 'No findings matched the supplied files. Review the audit limits before drawing conclusions.',
    'fix.docs.title': 'Restore the guide and document testing', 'fix.docs.detail': 'Add docs/setup.md and README instructions. Recheck the broken link and missing section.',
    'fix.links.title': 'Repair the broken links', 'fix.links.detail': 'Add docs/night-watch.md and point the berth link at an existing heading.',
    'fix.orphan.title': 'Link the unlisted page', 'fix.orphan.detail': 'Link docs/storms.md from the README so readers can find it.',
    'fix.fence.title': 'Close the code block', 'fix.fence.detail': 'Add the missing closing fence in docs/arrivals.md.',
    'fix.tests.title': 'Add a matching billing test file', 'fix.tests.detail': 'Demonstrate filename matching. Tests are not executed and coverage is not measured.',
    'fix.ci.title': 'Add a checks workflow', 'fix.ci.detail': 'Add an example GitHub Actions file. The audit checks its presence, not whether CI passes.',
    'fix.license.title': 'Add an example MIT license', 'fix.license.detail': 'Demonstrate the root license check. Choosing a real project’s license still needs maintainer review.',
    'fix.markers.title': 'Track the maintenance marker', 'fix.markers.detail': 'Replace the marker with an example issue reference. This changes the signal; it does not implement payment handling.',
    reading: 'Reading local files…', tooMany: 'Choose a smaller folder (10,000 files maximum).', tooLarge: 'Choose a smaller folder (20 MB maximum).', badConfig: 'Check the format and size of .reporeliefrc.json (512 KB maximum).', readError: 'Could not read the folder. Try selecting it again.', noText: 'No supported text files were found in that folder.',
    auditAgain: 'Audit updated. {count} findings remain.', changeApplied: 'Example change applied. {before} → {after} findings.',
    planTitle: '# RepoRelief maintenance plan', planSummary: '{files} files · {sourceFiles} source files · {testFiles} test files · {findings} findings', changeReview: 'Change review', relatedTests: 'Related tests (filename and directory heuristic):', noRelatedTests: 'No related tests identified.', limits: 'Limits', downloadName: 'reporelief-plan.md', jsonName: 'reporelief-plan.json', markdownCopied: 'Markdown plan copied.', copyFailed: 'Could not copy Markdown. Use Export plan to download it instead.', jsonDownloadStarted: 'JSON download started.', jsonDownloadFailed: 'Could not start the JSON download.'
  },
  'pt-BR': {
    title: 'RepoRelief — Menos manutenção pendente. Mais entregas.', description: 'Transforme a manutenção do repositório em um plano com evidências. Experimente uma demonstração interativa antes de abrir uma pasta local.',
    skip: 'Ir para a bancada', navigation: 'Navegação principal', language: 'Idioma', source: 'Código-fonte ↗', support: 'Apoiar',
    eyebrow: 'BANCADA DE MANUTENÇÃO / v1.0', headline1: 'Menos pendências.', headline2: 'Mais entregas.', intro: 'Transforme “depois eu documento” em um plano concreto. Encontre lacunas, inspecione as evidências e escolha a próxima ação.',
    runDemo: 'Executar auditoria de exemplo ↗', openFolder: 'Abrir pasta local', privacy: 'Experimente o exemplo primeiro. Os arquivos locais ficam no navegador. Sem cadastro, chave de API ou serviço de IA.',
    workbenchLabel: 'Bancada de manutenção', workbench: 'BANCADA', sampleMode: 'EXEMPLO INTERATIVO', localMode: 'PASTA LOCAL', localEngine: '● ANÁLISE LOCAL',
    demoEyebrow: 'EXPERIMENTE ANTES DE ABRIR UMA PASTA', demoTitle: 'Um pequeno repositório. Regras reais de análise.', demoIntro: 'Explore este repositório fictício, inspecione os achados, altere o exemplo e acompanhe a atualização da fila de manutenção.',
    presets: 'Repositório de exemplo', presetNode: 'API Node', presetPython: 'API Python', presetDocs: 'Repositório de documentação',
    restart: 'Reiniciar demonstração ↺', guide1: 'Inspecione um achado e as evidências nos arquivos.', guide2: 'Aplique uma alteração nos arquivos do exemplo em memória.', guide3: 'Compare os achados restantes ou exporte o plano.',
    exampleFiles: 'Inspecione os arquivos do exemplo', selectFile: 'Escolher um arquivo do exemplo', fileContents: 'Conteúdo do arquivo de exemplo', sampleNote: 'Os arquivos fictícios são exibidos no inglês original. Ficam apenas em memória e nunca são executados.',
    tryChanges: 'Experimente uma alteração', ready: 'Pronto para analisar seu repositório? Selecione uma pasta local quando quiser.',
    queue: 'Fila de manutenção', priority: 'Prioridade', all: 'Todos os achados', high: 'Alta', medium: 'Média', low: 'Baixa', rerun: 'Executar auditoria novamente', export: 'Exportar plano ↓', copyMarkdown: 'Copiar Markdown', downloadJson: 'Baixar JSON',
    limitsTitle: 'O que esta auditoria pode identificar', limitsBody: 'Regras estáticas identificam destinos Markdown locais ausentes com linhas de origem, seções do README, arquivos de workflow e licença, lacunas em scripts npm, módulos grandes, marcadores de manutenção e nomes de arquivos de teste correspondentes. A análise não mede cobertura de testes nem dependências semânticas. Os planos gerados precisam de revisão do mantenedor.',
    terminal: 'TAMBÉM FUNCIONA NO TERMINAL', terminal1: 'Um comando.', terminal2: 'Menos pendências.', cliComment: '# Saída JSON ou checklist de revisão', credits: 'Código aberto. Licença MIT. Criado por', motto: 'Evidências em vez de suposições.',
    files: 'Arquivos', sourceFiles: 'Arquivos de código', testFiles: 'Arquivos de teste', findings: 'Achados', status: '{count} de {total} achados exibidos. Análise heurística: revise as evidências antes de agir.',
    apply: 'Aplicar alteração no exemplo', applied: 'Aplicada', inspect: 'Inspecionar evidência do exemplo', progress: '{done}/{steps} alterações aplicadas · {before} achados iniciais → {after} restantes.',
    completed: 'Nenhum achado corresponde às regras atuais neste exemplo. Isso não comprova correção nem cobertura de testes.', noFiltered: 'Nenhum achado nesta prioridade. Escolha outro filtro.', noFindings: 'Nenhum achado corresponde aos arquivos fornecidos. Consulte os limites da análise antes de tirar conclusões.',
    'fix.docs.title': 'Restaurar o guia e documentar os testes', 'fix.docs.detail': 'Adiciona docs/setup.md e instruções ao README. Verifica novamente o link quebrado e a seção ausente.',
    'fix.links.title': 'Corrigir os links quebrados', 'fix.links.detail': 'Adiciona docs/night-watch.md e aponta o link de atracação para um título existente.',
    'fix.orphan.title': 'Incluir um link para a página isolada', 'fix.orphan.detail': 'Adiciona ao README um link para docs/storms.md, para que os leitores a encontrem.',
    'fix.fence.title': 'Fechar o bloco de código', 'fix.fence.detail': 'Adiciona a marcação de fechamento ausente em docs/arrivals.md.',
    'fix.tests.title': 'Adicionar um teste com nome correspondente', 'fix.tests.detail': 'Demonstra a correspondência de nomes. Os testes não são executados e a cobertura não é medida.',
    'fix.ci.title': 'Adicionar um workflow de verificação', 'fix.ci.detail': 'Adiciona um exemplo de GitHub Actions. A auditoria verifica a presença do arquivo, não se o CI passa.',
    'fix.license.title': 'Adicionar uma licença MIT de exemplo', 'fix.license.detail': 'Demonstra a verificação de licença na raiz. A licença de um projeto real ainda precisa ser escolhida pelo mantenedor.',
    'fix.markers.title': 'Registrar o marcador de manutenção', 'fix.markers.detail': 'Substitui o marcador por uma referência fictícia de issue. Isso altera o sinal, sem implementar o tratamento de pagamentos.',
    reading: 'Lendo arquivos locais…', tooMany: 'Escolha uma pasta menor (máximo de 10.000 arquivos).', tooLarge: 'Escolha uma pasta menor (máximo de 20 MB).', badConfig: 'Verifique o formato e o tamanho de .reporeliefrc.json (máximo de 512 KB).', readError: 'Não foi possível ler a pasta. Tente selecioná-la novamente.', noText: 'Nenhum arquivo de texto compatível foi encontrado nesta pasta.',
    auditAgain: 'Auditoria atualizada. {count} achados restantes.', changeApplied: 'Alteração aplicada ao exemplo. {before} → {after} achados.',
    planTitle: '# Plano de manutenção RepoRelief', planSummary: '{files} arquivos · {sourceFiles} arquivos de código · {testFiles} arquivos de teste · {findings} achados', changeReview: 'Revisão de alterações', relatedTests: 'Testes relacionados (heurística de nomes e diretórios):', noRelatedTests: 'Nenhum teste relacionado identificado.', limits: 'Limites', downloadName: 'reporelief-plano.md', jsonName: 'reporelief-plano.json', markdownCopied: 'Plano Markdown copiado.', copyFailed: 'Não foi possível copiar o Markdown. Use Exportar plano para baixá-lo.', jsonDownloadStarted: 'Download do JSON iniciado.', jsonDownloadFailed: 'Não foi possível iniciar o download do JSON.'
  }
};
export function t(locale, key, variables = {}) {
  const value = (messages[locale] ?? messages.en)[key] ?? messages.en[key] ?? key;
  return value.replace(/\{(\w+)\}/g, (match, name) => String(variables[name] ?? match));
}
const reportText = {
  'Repair a missing local Markdown target': 'Corrigir um destino Markdown local ausente',
  'Repair a broken Markdown heading link': 'Corrigir um link quebrado para um título Markdown',
  'Point the link at a current heading or restore the old one. Anchors are matched against GitHub-style heading slugs and HTML ids.': 'Aponte o link para um título atual ou restaure o antigo. As âncoras são comparadas com slugs de títulos no estilo do GitHub e ids HTML.',
  'Restore the target or update the link relative to the source file directory. Only local path existence is checked.': 'Restaure o destino ou atualize o link em relação ao diretório do arquivo de origem. Apenas a existência do caminho local é verificada.',
  'Add a project entry point': 'Adicionar uma apresentação do projeto',
  'No root README found': 'Nenhum README encontrado na raiz',
  'Document purpose, setup, one runnable example and the test command.': 'Documente a finalidade, a instalação, um exemplo executável e o comando de testes.',
  'Document setup': 'Documentar a instalação', 'Document testing': 'Documentar os testes', 'Document usage': 'Documentar o uso',
  'Add a setup section with commands verified by a maintainer.': 'Adicione uma seção de instalação com comandos verificados pelo mantenedor.',
  'Add a testing section with commands verified by a maintainer.': 'Adicione uma seção de testes com comandos verificados pelo mantenedor.',
  'Add a usage section with commands verified by a maintainer.': 'Adicione uma seção de uso com comandos verificados pelo mantenedor.',
  'Make checks repeatable': 'Tornar as verificações reproduzíveis',
  'No GitHub Actions workflow found': 'Nenhum workflow do GitHub Actions encontrado',
  'Add CI that runs the actual project checks on pushes and pull requests.': 'Adicione CI para executar as verificações reais do projeto em pushes e pull requests.',
  'Review the npm test script': 'Revisar o script npm de testes',
  'Default npm test placeholder': 'Script npm de testes padrão sem implementação',
  'No non-empty npm test script': 'Nenhum script npm de testes não vazio',
  'Define a real test command if applicable. A declared script does not prove test coverage.': 'Defina um comando real de testes, se aplicável. Um script declarado não comprova cobertura de testes.',
  'Consider an npm lint script': 'Considerar um script npm de lint',
  'No non-empty npm lint script': 'Nenhum script npm de lint não vazio',
  'Document or define the project lint command if applicable.': 'Documente ou defina o comando de lint do projeto, se aplicável.',
  'Consider an npm build script': 'Considerar um script npm de build',
  'No non-empty npm build script': 'Nenhum script npm de build não vazio',
  'Document or define the project build command if applicable.': 'Documente ou defina o comando de build do projeto, se aplicável.',
  'Remove npm scripts that repeat the same command': 'Remover scripts npm que repetem o mesmo comando',
  'Keep one name for each command and point the other scripts at it with npm run, or delete the leftover entry.': 'Mantenha um único nome para cada comando e aponte os outros scripts para ele com npm run, ou remova a entrada duplicada.',
  'Update outdated GitHub Actions': 'Atualizar versões desatualizadas do GitHub Actions',
  'These major versions need a Node.js runtime that GitHub has retired. Check each action for its latest major release and read its release notes before updating.': 'Essas versões principais exigem um runtime do Node.js que o GitHub já desativou. Verifique a versão principal mais recente de cada action e leia as notas de versão antes de atualizar.',
  'Add a concurrency group to pull request workflows': 'Adicionar um grupo de concorrência aos workflows de pull request',
  'Add a top-level concurrency block with cancel-in-progress: true so new pushes cancel outdated pull request runs.': 'Adicione um bloco concurrency no nível superior com cancel-in-progress: true para que novos pushes cancelem execuções desatualizadas de pull request.',
  'Declare the supported Node.js version': 'Declarar a versão do Node.js compatível',
  'No engines.node, .nvmrc or .node-version': 'Nenhum engines.node, .nvmrc ou .node-version',
  'Set engines.node to the versions the project is tested with, or add a .nvmrc or .node-version file.': 'Defina engines.node com as versões em que o projeto é testado ou adicione um arquivo .nvmrc ou .node-version.',
  'Declare the supported Python version': 'Declarar a versão do Python compatível',
  'No requires-python, python_requires or .python-version': 'Nenhum requires-python, python_requires ou .python-version',
  'Set requires-python in pyproject.toml to the versions the project is tested with, or add a .python-version file.': 'Defina requires-python em pyproject.toml com as versões em que o projeto é testado ou adicione um arquivo .python-version.',
  'Clarify reuse permissions': 'Definir as permissões de reutilização', 'No root license file found': 'Nenhum arquivo de licença encontrado na raiz',
  'Choose and add a license appropriate to the project.': 'Escolha e adicione uma licença adequada ao projeto.',
  'Align the declared license with the license file': 'Alinhar a licença declarada com o arquivo de licença',
  'Update the license field or the license file so both name the same license. Only common license texts are recognized; review modified texts manually.': 'Atualize o campo license ou o arquivo de licença para que ambos indiquem a mesma licença. Apenas textos de licenças comuns são reconhecidos; revise textos modificados manualmente.',
  'Review docs that no other page links to': 'Revisar documentos sem links em outras páginas',
  'Remove leaked local filesystem path from documentation': 'Remover caminho absoluto local exposto na documentação',
  'Replace personal absolute local paths with repository-relative paths or explicit placeholders.': 'Substitua caminhos locais absolutos pessoais por caminhos relativos ao repositório ou marcadores genéricos.',
  'Remove a hardcoded personal path from code or configuration': 'Remover um caminho pessoal fixo do código ou da configuração',
  'Use a repository-relative path, an environment variable or an explicit placeholder so the file works on another machine.': 'Use um caminho relativo ao repositório, uma variável de ambiente ou um marcador genérico para que o arquivo funcione em outra máquina.',
  'Link each page from the README or a related page, or remove it if it is outdated. Navigation files of documentation sites are not read.': 'Adicione um link para cada página no README ou em uma página relacionada, ou remova-a se estiver desatualizada. Arquivos de navegação de sites de documentação não são lidos.',
  'Update a path in inline code that no longer exists': 'Atualizar um caminho em código inline que não existe mais',
  'Point the documentation at the current file, or remove the reference. Paths are read from the repository root and only local existence is checked.': 'Aponte a documentação para o arquivo atual ou remova a referência. Os caminhos são lidos a partir da raiz do repositório e só a existência local é verificada.',
  'Complete an unfinished Markdown link': 'Completar um link Markdown inacabado',
  'Correct a GitHub repository URL': 'Corrigir uma URL de repositório do GitHub',
  'Point the URL at this repository. A placeholder or another repository usually remains from a template, a fork or a rename.': 'Aponte a URL para este repositório. Um marcador genérico ou outro repositório geralmente sobra de um modelo, fork ou renomeação.',
  'Add the missing text or the real URL, or remove the link.': 'Adicione o texto que falta ou a URL real, ou remova o link.',
  'Close a Markdown code block': 'Fechar um bloco de código Markdown',
  'Add the closing fence. If this block looks complete, check the fences above it: a missing one shifts all that follow.': 'Adicione a cerca de fechamento. Se este bloco parecer completo, verifique as cercas acima dele: uma cerca ausente desloca todas as seguintes.',
  'Fix invalid JSON in a Markdown code block': 'Corrigir JSON inválido em um bloco de código Markdown',
  'Correct the snippet so it can be copied. Use another language tag if it is not meant to be JSON.': 'Corrija o trecho para que possa ser copiado. Use outra linguagem no bloco se ele não for JSON.',
  'Review an outdated copyright year range': 'Revisar um intervalo de anos de copyright desatualizado',
  'If the project was changed after that year, extend the range. An older range is still valid for older work.': 'Se o projeto foi alterado depois desse ano, amplie o intervalo. Um intervalo antigo continua válido para trabalhos antigos.',
  'Update an outdated version in the docs': 'Atualizar uma versão desatualizada na documentação',
  'Use the version from package.json, or leave the version out so the example does not go stale.': 'Use a versão do package.json ou omita a versão para que o exemplo não fique desatualizado.',
  'Document environment variables in .env.example': 'Documentar variáveis de ambiente no .env.example',
  'Add each variable with an empty or example value, never a real secret. Comment out the optional ones.': 'Adicione cada variável com um valor vazio ou de exemplo, nunca um segredo real. Deixe as opcionais comentadas.',
  'Repair a broken package entry point': 'Corrigir um ponto de entrada do pacote quebrado',
  'Restore the file or point the field at an existing path. A missing entry breaks require, import or the installed command.': 'Restaure o arquivo ou aponte o campo para um caminho existente. Uma entrada ausente quebra o require, o import ou o comando instalado.',
  'Review missing community documentation': 'Revisar a documentação comunitária ausente',
  'CONTRIBUTING.md (root, docs/ or .github/)': 'CONTRIBUTING.md (raiz, docs/ ou .github/)',
  'CHANGELOG.md (root, docs/ or .github/)': 'CHANGELOG.md (raiz, docs/ ou .github/)',
  'Document notable changes between releases.': 'Documente as alterações relevantes entre versões.',
  'SECURITY.md (root or .github/)': 'SECURITY.md (raiz ou .github/)',
  'CODE_OF_CONDUCT.md (root or .github/)': 'CODE_OF_CONDUCT.md (raiz ou .github/)',
  'Document contribution steps and the project checks.': 'Documente as etapas de contribuição e as verificações do projeto.',
  'Document how to report security vulnerabilities privately.': 'Documente como relatar vulnerabilidades de segurança de forma privada.',
  'Document community behavior expectations and reporting channels.': 'Documente as expectativas de comportamento da comunidade e os canais de denúncia.',
  'Add a pull request template': 'Adicionar um modelo de pull request',
  'PULL_REQUEST_TEMPLATE.md (root, docs/ or .github/)': 'PULL_REQUEST_TEMPLATE.md (raiz, docs/ ou .github/)',
  'Add a short checklist of the context and checks a reviewer needs.': 'Adicione uma lista curta do contexto e das verificações de que um revisor precisa.',
  'Add issue templates': 'Adicionar modelos de issue',
  '.github/ISSUE_TEMPLATE/ folder': 'pasta .github/ISSUE_TEMPLATE/',
  'Add bug report and feature request templates that ask for the version, the steps and the expected result.': 'Adicione modelos de relato de bug e de pedido de recurso que peçam a versão, os passos e o resultado esperado.',
  'Fix broken GitHub issue or pull request template': 'Corrigir modelo quebrado de issue ou pull request do GitHub',
  'Fill in the template or fix its YAML frontmatter/fields so GitHub renders it in the issue or pull request chooser.': 'Preencha o modelo ou corrija o frontmatter/campos YAML para que o GitHub o exiba corretamente.',
  'Review modules without matching test names': 'Revisar módulos sem nomes de testes correspondentes',
  'Check existing integration coverage first; add behavior tests for uncovered boundaries and failure paths. Filename and directory matching is a heuristic, not coverage.': 'Verifique primeiro a cobertura de integração existente; adicione testes de comportamento para limites e falhas não cobertos. A correspondência de nomes e diretórios é uma heurística, não uma medição de cobertura.',
  'Set a runtime version in the workflow': 'Definir a versão do ambiente de execução no workflow',
  'Set the version input, or point the version file input at a file in the repository. Without either, the job may use whatever version the runner provides.': 'Defina a entrada de versão ou aponte a entrada de arquivo de versão para um arquivo do repositório. Sem nenhuma delas, o job pode usar qualquer versão fornecida pelo runner.',
  'Review common .gitignore entries': 'Revisar entradas comuns do .gitignore',
  'Add the listed patterns to the root .gitignore if they apply to this project.': 'Adicione os padrões listados ao .gitignore da raiz se forem aplicáveis ao projeto.',
  'Review empty files': 'Revisar arquivos vazios',
  'Add the intended content or remove each file. Marker files such as .gitkeep and __init__.py are not listed.': 'Adicione o conteúdo previsto ou remova cada arquivo. Arquivos marcadores como .gitkeep e __init__.py não são listados.',
  'Review temporary or scratch directories': 'Revisar diretórios temporários ou de rascunho',
  'Remove the folder if it is not needed, or add it to .gitignore. A folder that must stay can hold a marker file such as .gitkeep and a short note on its purpose in the README.': 'Remova a pasta se ela não for necessária ou adicione-a ao .gitignore. Uma pasta que precisa ficar pode conter um arquivo marcador como .gitkeep e uma nota curta sobre sua finalidade no README.',
  'Review unusually large files': 'Revisar arquivos de tamanho incomum',
  'Check that each file belongs in the repository. Add generated files to .gitignore, or track large assets with Git LFS.': 'Verifique se cada arquivo deve estar no repositório. Adicione arquivos gerados ao .gitignore ou use Git LFS para recursos grandes.',
  'Declare the formatting rules contributors should share': 'Declarar as regras de formatação que os contribuidores devem seguir',
  'Add a root .editorconfig with end_of_line, indent_style and indent_size, or a root .gitattributes with "* text=auto", so editors and Git agree across platforms.': 'Adicione um .editorconfig na raiz com end_of_line, indent_style e indent_size, ou um .gitattributes na raiz com "* text=auto", para que editores e o Git concordem entre plataformas.',
  'Let Git normalize text files through .gitattributes': 'Permitir que o Git normalize os arquivos de texto pelo .gitattributes',
  'Add a line such as "* text=auto" to the root .gitattributes so Git stores text files with LF endings whatever the editor writes.': 'Adicione uma linha como "* text=auto" ao .gitattributes da raiz para que o Git guarde os arquivos de texto com finais LF, independentemente do editor.',
  'Set a line ending rule for files with mixed endings': 'Definir uma regra de fim de linha para arquivos com finais misturados',
  'Add a root .gitattributes with "* text=auto" or an .editorconfig with end_of_line, then normalize these files.': 'Adicione um .gitattributes na raiz com "* text=auto" ou um .editorconfig com end_of_line e depois normalize estes arquivos.',
  'Set an indentation rule for source files with mixed tabs and spaces': 'Definir uma regra de indentação para arquivos de código com tabulações e espaços misturados',
  'Add a root .editorconfig with indent_style and indent_size, then normalize indentation in these files.': 'Adicione um .editorconfig na raiz com indent_style e indent_size e depois normalize a indentação nestes arquivos.',
  'Trim trailing whitespace from text files': 'Remover espaços em branco no fim das linhas de arquivos de texto',
  'Remove spaces and tabs at the end of these lines. Many editors can trim trailing whitespace on save.': 'Remova espaços e tabulações no fim destas linhas. Muitos editores conseguem remover espaços em branco à direita ao salvar.',
  'Add a missing final newline to text files': 'Adicionar a quebra de linha final ausente em arquivos de texto',
  'End each file with a newline character so tools and diffs handle it consistently.': 'Termine cada arquivo com um caractere de quebra de linha para que ferramentas e diffs o tratem de forma consistente.',
  'Add a shebang line to executable scripts': 'Adicionar uma linha shebang a scripts executáveis',
  'Start each executable script with an interpreter line such as #!/usr/bin/env node or #!/bin/sh, so the shell knows which runtime to use.': 'Comece cada script executável com uma linha de interpretador como #!/usr/bin/env node ou #!/bin/sh, para que o shell saiba qual runtime usar.',
  'Save executable scripts with LF line endings': 'Salvar scripts executáveis com finais de linha LF',
  'Normalize these scripts to LF. A carriage return at the end of the shebang line makes /usr/bin/env and /bin/sh look for an interpreter whose name ends in \\r.': 'Normalize estes scripts para LF. Um retorno de carro no fim da linha shebang faz /usr/bin/env e /bin/sh procurarem um interpretador cujo nome termina em \\r.',
  'Remove duplicate keys from a JSON file': 'Remover chaves duplicadas de um arquivo JSON',
  'Keep one entry for each key. Most parsers silently use the last value and drop the others.': 'Mantenha uma entrada para cada chave. A maioria dos parsers usa o último valor e descarta os demais sem avisar.',
  'Replace placeholder text left in documentation': 'Substitua o texto provisório na documentação',
  'Finish the section or remove the placeholder text before publishing.': 'Conclua a seção ou remova o texto provisório antes de publicar.',
  'Remove competing package-manager lockfiles': 'Remover arquivos de lock concorrentes de gerenciadores de pacotes',
  'Keep one package manager and remove the other lockfiles in this directory. Competing lockfiles cause install drift across contributors and CI.': 'Mantenha um único gerenciador de pacotes e remova os outros arquivos de lock neste diretório. Arquivos de lock concorrentes causam divergência de instalação entre contribuidores e o CI.',
  'Remove duplicate dependency declarations': 'Remover declarações duplicadas de dependências',
  'Keep each package in a single dependency section (dependencies or devDependencies).': 'Mantenha cada pacote em apenas uma seção de dependências (dependencies ou devDependencies).',
  'Review a large module before changing it': 'Revisar um módulo grande antes de alterá-lo',
  'Identify public behavior and add characterization tests before extracting responsibilities.': 'Identifique o comportamento público e adicione testes de caracterização antes de separar responsabilidades.',
  'Triage maintenance markers': 'Avaliar marcadores de manutenção',
  'Validate each marker and convert actionable work into a scoped issue.': 'Valide cada marcador e transforme o trabalho necessário em uma issue com escopo definido.',
  'Review empty catch blocks': 'Revisar blocos catch vazios',
  'Handle, log or rethrow the error, or say in a comment why it is safe to ignore.': 'Trate, registre ou relance o erro, ou explique em um comentário por que é seguro ignorá-lo.',
  'Explain the user-visible behavior change.': 'Explique a mudança de comportamento visível ao usuário.',
  'Verify failure paths and backward compatibility.': 'Verifique os caminhos de falha e a compatibilidade com versões anteriores.',
  'Run relevant tests, then the project check suite.': 'Execute os testes relevantes e depois as verificações do projeto.',
  'Update documentation and record rollback steps.': 'Atualize a documentação e registre os passos de reversão.',
  'Static heuristics only; no code execution, semantic call graph or measured test coverage.': 'Somente heurísticas estáticas; sem execução de código, grafo semântico de chamadas ou medição de cobertura de testes.',
  'Only supplied text files are analyzed. Review recommendations before applying changes.': 'Somente os arquivos de texto fornecidos são analisados. Revise as recomendações antes de aplicar alterações.',
  'Test matching uses filenames and conventional directory layouts. Shared integration tests, custom layouts and multiple source files with the same module key may require manual review.': 'A correspondência de testes usa nomes de arquivos e diretórios convencionais. Testes de integração compartilhados, estruturas personalizadas e arquivos de código com a mesma chave de módulo podem exigir revisão manual.',
  'Markdown links: bounded inline/reference syntax only; anchors are compared with GitHub-style heading slugs; no external URL, HTML link or instruction validation. Missing targets may be excluded from the supplied inventory.': 'Links Markdown: somente sintaxe limitada de links diretos e por referência; âncoras são comparadas com slugs de títulos no estilo do GitHub; sem validação de URLs externas, links HTML ou instruções. Destinos ausentes podem ter sido excluídos do inventário fornecido.'
};
const jsonParts = {
  'a value': 'um valor', 'a double-quoted key': 'uma chave entre aspas duplas', 'the end of the block': 'o fim do bloco'
};
export function translateReportText(value, locale) {
  if (locale !== 'pt-BR') return value;
  return reportText[value] ?? value
    .replace(/: (\d+) lines$/, ': $1 linhas')
    .replace(/: (\d+) files$/, ': $1 arquivos')
    .replace(/: (\d+) file$/, ': $1 arquivo')
    .replace(/(:\d+: \w+) is not in (\S*\.env\.example)$/, '$1 não está em $2')
    .replace(/(:\d+: ".*" )\(first at line (\d+)\)$/, '$1(primeira ocorrência na linha $2)')
    .replace(/(:\d+: actions\/setup-\w+) has no (\w+-version)$/, '$1 não tem $2')
    .replace(/(:\d+: pull_request) trigger has no concurrency group$/, '$1 não tem grupo de concorrência')
    .replace(/: template file is empty$/, ': o arquivo de modelo está vazio')
    .replace(/:1: missing YAML frontmatter \(name and about\)$/, ':1: frontmatter YAML ausente (name e about)')
    .replace(/:1: unclosed YAML frontmatter$/, ':1: frontmatter YAML não fechado')
    .replace(/:1: frontmatter missing (.+)$/, ':1: frontmatter sem $1')
    .replace(/:1: issue form missing (.+)$/, ':1: formulário de issue sem $1')
    .replace(/:1: config missing blank_issues_enabled or contact_links$/, ':1: configuração sem blank_issues_enabled ou contact_links')
    .replace(/(:\d+: [`~]{3,}\S*) is never closed$/, '$1 nunca é fechado')
    .replace(/(:\d+: )expected (.+) but found /, (_, start, expected) =>
      `${start}esperado ${jsonParts[expected] ?? expected.replace(' or ', ' ou ')}, mas foi encontrado `)
    .replace(/(mas foi encontrado )the end of the block$/, '$1o fim do bloco');
}
export function localizeReport(report, locale) {
  const translate = value => translateReportText(value, locale);
  return { ...report, findings: report.findings.map(f => ({ ...f, title: translate(f.title), action: translate(f.action), evidence: f.evidence.map(translate) })), changePlan: { ...report.changePlan, checklist: report.changePlan.checklist.map(translate) }, limitations: report.limitations.map(translate) };
}
export function exportMarkdown(report, locale) {
  const translated = localizeReport(report, locale);
  const oneLine = value => String(value).replace(/[\r\n]/g, ' ');
  return [t(locale, 'planTitle'), '', t(locale, 'planSummary', report.summary), '',
    ...translated.findings.flatMap(f => [`## [${t(locale, f.priority)}] ${f.title}`, '', ...f.evidence.map(e => `- ${oneLine(e)}`), '', f.action, '']),
    `## ${t(locale, 'changeReview')}`, '', ...translated.changePlan.checklist.map(e => `- [ ] ${oneLine(e)}`), '', t(locale, 'relatedTests'), '',
    ...(translated.changePlan.relatedTests.length ? translated.changePlan.relatedTests.map(e => `- ${oneLine(e)}`) : [`- ${t(locale, 'noRelatedTests')}`]), '',
    `## ${t(locale, 'limits')}`, '', ...translated.limitations.map(e => `- ${oneLine(e)}`), ''
  ].join('\n');
}
