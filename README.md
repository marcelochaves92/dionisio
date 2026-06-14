# Agente Assistente Dionísio

Copilot interno em TypeScript que executa operações do CRM Dionísio via linguagem natural, integrando com a [Case Mock API](https://app.odionisio.com/api/case-mock/docs) e OpenRouter como LLM.

## Requisitos

- Node.js 20+
- Chave Bearer da Case Mock API (`DIONISIO_API_KEY`, enviada por e-mail no case)
- Chave OpenRouter (`OPENROUTER_API_KEY`)

## Setup

```bash
npm install
cp .env.example .env
npm run dev
```

Abra [http://localhost:3000](http://localhost:3000).

## Variáveis de ambiente

| Variável               | Obrigatória | Descrição                                                                  |
| ---------------------- | ----------- | -------------------------------------------------------------------------- |
| `DIONISIO_API_KEY`     | Sim         | Bearer token da Case Mock API                                              |
| `OPENROUTER_API_KEY`   | Sim         | Chave OpenRouter                                                           |
| `OPENROUTER_MODEL`     | Não         | Modelo com tool calling (padrão: `openai/gpt-4o-mini`)                     |
| `DIONISIO_BASE_URL`    | Não         | Base URL (padrão: `https://dionisio-crm.web.app/api/case-mock`)            |
| `DIONISIO_OPENAPI_URL` | Não         | Spec OpenAPI (padrão: `https://app.odionisio.com/api/case-mock/docs.json`) |

## Comandos

```bash
npm run dev
npm run build
npm run start
npm run demo
npm run lint
```

## Arquitetura

```
Usuário → Chat UI → POST /api/chat → Agent Loop → OpenRouter (LLM)
                                          ↓
                                   Tool Registry (OpenAPI)
                                          ↓
                                   Dionisio API Client
```

- **Tools** geradas dinamicamente a partir do OpenAPI (`docs.json`)
- **Agent loop** customizado (sem LangChain/CrewAI/LlamaIndex)
- **Operações destrutivas** (`x-destructive: true`) exigem confirmação na UI

Veja [DESIGN.md](./DESIGN.md) para decisões arquiteturais detalhadas.

## Tarefas de exemplo

O agente foi projetado para resolver pedidos como:

1. "Quantas reservas temos pra hoje à noite e quantos lugares ainda sobram?"
2. "Remarca a reserva do João de quinta pra sábado no mesmo horário e confirma se tem mesa."
3. "Lista os clientes que gastaram mais de R$500 no último mês e nunca usaram cupom."
4. "Cria uma campanha de reativação para clientes inativos há 60 dias, com um cupom de 15%."

## Restrições do case

- Sem frameworks de agente prontos (LangChain, LlamaIndex, CrewAI, etc.)
- TypeScript
- README com instruções claras de execução
