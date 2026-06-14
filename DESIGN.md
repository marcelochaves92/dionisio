# Design Document — Agente Assistente Dionísio

## 1. Visão geral

O objetivo é um copilot interno que traduz pedidos em linguagem natural em operações reais sobre a Case Mock API do CRM Dionísio (~61 endpoints, 9 domínios). A abordagem escolhida é um **loop React customizado** com **tools geradas dinamicamente** a partir do OpenAPI spec, sem frameworks de agente (LangChain, CrewAI, LlamaIndex).

```
Operador → Chat UI → POST /api/chat → Agent Loop → OpenRouter (LLM)
                                           ↓
                                    Tool Registry (OpenAPI)
                                           ↓
                                    Dionisio API Client
```

---

## 2. Decisões arquiteturais e trade-offs

### 2.1 Loop customizado vs framework de agente

**Decisão:** implementar o loop React manualmente (~200 linhas).

**Motivo:** o case exige solução própria. Frameworks adicionam abstrações opacas, dificultam o controle de confirmação destrutiva e escondem o raciocínio de design que os avaliadores querem ver.

**Trade-off:** mais código boilerplate, mas controle total sobre fluxo de confirmação, formato de mensagens e limites de iteração.

### 2.2 Tools geradas do OpenAPI vs hardcode

**Decisão:** baixar `/openapi.json` em runtime e converter cada operação em uma tool OpenAI-compatible.

**Motivo:** com dezenas de operações (e potencialmente centenas em produção), hardcodar funções gera drift com a documentação e exige manutenção manual a cada novo endpoint.

**Trade-off:** dependência do spec estar correto; startup ligeiramente mais lento (cache em memória mitiga). Ganho: zero manutenção quando a API evolui.

### 2.3 Todas as tools expostas vs roteamento por domínio

**Decisão:** expor todas as ~61 tools de uma vez ao LLM.

**Motivo:** com 61 operações, o context window de modelos como `gpt-4o-mini` comporta todas as definições (~15–20k tokens de tools). Simplifica o loop — uma única chamada LLM com acesso total.

**Alternativa descartada:** roteamento em dois passos (classificar domínio → filtrar tools por `tags`). Adiciona latência e ponto de falha (classificação errada = tool ausente). Seria necessária com 200+ operações.

**Evolução futura:** filtro por tags com classificação LLM barata, ou retrieval semântico sobre descrições de tools.

### 2.4 Next.js vs CLI puro

**Decisão:** Next.js App Router com UI de chat + script CLI de demo.

**Motivo:** UI demonstra confirmação destrutiva visualmente (requisito do case). O core (`runAgent`) é agnóstico de framework e reutilizado no CLI.

---

## 3. Confiabilidade

| Mecanismo            | Implementação                                                               |
| -------------------- | --------------------------------------------------------------------------- |
| Anti-alucinação      | System prompt proíbe inventar IDs/dados; respostas baseadas em tool results |
| Buscar antes de agir | Prompt instrui: listar → identificar → modificar                            |
| Ambiguidade          | Prompt: perguntar se múltiplos matches ou info insuficiente                 |
| Recusa explícita     | Prompt: recusar pedidos impossíveis com explicação                          |
| Erros HTTP           | Executor retorna `{ success: false, error }` — LLM vê o erro, não crash     |
| Limite de iterações  | MAX_ITERATIONS = 10, retorna erro explícito                                 |

---

## 4. Operações destrutivas

7 operações marcadas com `x-destructive: true` no OpenAPI (cancelar/remarcar reserva, cancelar pedido, etc.).

**Gate em duas camadas:**

1. **Agent loop:** detecta `tool.destructive` e retorna `pending_confirmation` sem executar.
2. **UI:** modal bloqueante (`ConfirmDialog`) exibe operação e argumentos; operador confirma ou cancela.

Se cancelado, o loop injeta `{ cancelled: true }` como tool result e o LLM responde adequadamente. A API audita todas as chamadas, incluindo destrutivas.

---

## 5. Escalabilidade

| Escala          | Abordagem                                                                |
| --------------- | ------------------------------------------------------------------------ |
| ~61 ops (atual) | Todas as tools expostas, cache em memória                                |
| 100–200 ops     | Roteamento por domínio: passo LLM classifica tags → filtra tools         |
| 200+ ops        | Retrieval semântico (embeddings) sobre descrições; top-k tools por query |
| Múltiplas lojas | `storeId` resolvido pela API key — sem mudança no agente                 |

O registry já expõe `filterToolsByDomains()` como ponto de extensão para roteamento futuro.

---

## 6. O que faria com mais tempo

- **Testes e2e** automatizados contra a mock API para as 6 tarefas de exemplo
- **Logging estruturado** de cada tool call (audit trail local)
- **Retry com backoff** para erros transitórios da API
- **Tool GitBook** (`consultar_documentacao`) para contexto de produto via `?ask=`
- **Modelo mais capaz** para roteamento quando escalar além de 100 ops
- **Streaming** de respostas na UI para melhor UX em chains longas
