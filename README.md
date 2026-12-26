# Fluydra

App web (PWA), no estilo dos painéis de desempenho, que transforma os dados do Apple Watch em **Sono, Recuperação e Esforço**, com Monitor de Saúde, Monitor de Estresse, Idade Fluydra, Diário de hábitos e um Coach com dicas. Tudo é calculado no próprio aparelho: nenhum dado de saúde sai do iPhone.

## Telas

- **Início:** três mostradores (Sono %, Recuperação %, Esforço 0–21), esforço sugerido para o dia, plano de sono para a noite (Pico 100%, Desempenho 85% e Mínimo 70%, com horário de deitar), monitor de estresse 0–3, atividade e Coach. Tocar num mostrador abre o detalhe com gráficos de 7, 30 e 90 dias.
- **Saúde:** Idade Fluydra e ritmo de envelhecimento, com o peso de cada hábito em anos; Monitor de Saúde (FC de repouso, HRV, respiração, oxigênio e temperatura do pulso dentro ou fora da *sua* faixa); VO₂ máx.
- **Diário:** perguntas de sim/não sobre o dia (álcool, café tarde, tela na cama, treino…) e o efeito de cada hábito na sua recuperação.
- **Treinos:** anéis de atividade, carga de treino (última semana × últimas 4 semanas), minutos por semana e por tipo, lista de treinos com duração, calorias, distância e FC.
- **Saúde (ampliada):** descobertas automáticas, coração (FC caminhando, recuperação cardíaca, pressão, glicemia, alertas do relógio, ECG), mobilidade (estabilidade, velocidade, passo, assimetria, apoio duplo), corpo, rotina e ambiente (luz do dia, em pé, ruído, água, cafeína), mente, Helyx (consultas e efeito dos medicamentos) e tendências de 12 meses.
- **Metas e sequências** na tela Início (sono, horário de deitar, passos, exercício, luz do dia).
- **Relatório para o médico** (30 ou 90 dias), para imprimir ou salvar em PDF.
- **Mais:** ajustes (meta de sono, nascimento, horário de acordar, FC máxima), guia do Atalho, respiração guiada, exportar para o Helyx e CSV, backup e restauração, dados de exemplo.

## Como os dados chegam

Um **Atalho** do iPhone lê o app Saúde, monta linhas `TIPO|início|fim|valor`, copia tudo e abre o Fluydra em `.../#importar`; no Fluydra, um toque em **Colar e importar**. Tipos aceitos: `HRV`, `FCR`, `SONO`, `FC`, `RESP`, `SPO2`, `TEMP`, `VO2`, `PASSOS`, `ENERGIA`, `EXERCICIO`, `FCCAM`, `FCREC`, `ESTAB`, `VELCAM`, `PASSO`, `ASSIM`, `APOIO`, `LUZ`, `EMPE`, `RUIDO`, `DISTURB`, `PESO`, `IMC`, `GORDURA`, `PAS`, `PAD`, `GLICOSE`, `AGUA`, `CAFEINA`, `MENTE`.

A **exportação completa do app Saúde** (.zip) traz também treinos, anéis de atividade, alertas do coração e ECGs. O **backup do Helyx** (.helyx) traz consultas, medicamentos e medições (pressão, peso, glicemia). O passo a passo está em **Mais → Configurar o Atalho**.

## Cálculos

| Medida | Como |
|---|---|
| **Sono %** | horas dormidas ÷ necessidade da noite (meta + metade da dívida dos últimos 3 dias + ajuste pelo esforço do dia anterior) |
| **Recuperação %** | HRV durante o sono (50%), FC de repouso (25%) e sono (25%), contra a sua média de 30 dias |
| **Esforço 0–21** | carga cardíaca (TRIMP) a partir da FC e da FC máxima; sem FC, usa as calorias ativas |
| **Estresse 0–3** | HRV abaixo e FC de repouso acima do seu normal |
| **Idade Fluydra** | estimativa simplificada: horas e regularidade do sono, FC de repouso, passos, VO₂ máx., minutos de atividade moderada e intensa |
| **Monitor de Saúde** | cada vital comparado com a sua faixa (média ± 2 desvios, 30 dias) |

> O Fluydra não é um dispositivo médico.

## Publicar (GitHub Pages)

1. O código fica no repositório `almircs/fluydra`, branch `main`.
2. Em **Settings → Pages → Build and deployment**, escolha **GitHub Actions**.
3. A cada push, o workflow roda os testes e publica em `https://almircs.github.io/fluydra/`.

## Programa para computador (Windows e Mac)

A pasta `desktop/` tem a versão para computador (Electron), no mesmo modelo do Finora. A cada atualização do app, o workflow `.github/workflows/instaladores.yml` gera:

- **Instalar-Fluydra-Windows.exe**
- **Fluydra-Mac-chip-Apple-M1-a-M4.zip** e **Fluydra-Mac-Intel.zip**

e publica na página **Releases** (`https://github.com/almircs/fluydra/releases/latest`). No computador, os dados ficam num arquivo do programa, com uma cópia automática por dia, e o relatório para o médico é salvo direto em PDF.

## Rodar localmente

```bash
python3 -m http.server 8000   # abra http://localhost:8000
node tests/teste-core.js      # testes dos cálculos
```
